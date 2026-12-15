"""Agent 引擎：计划-执行 → 多专家协同（带工具调用）→ 反思 → 综合。

一次 run_agent_stream 会产出如下事件（dict），由 main.py 包成 SSE：
  {'type': 'plan', 'steps': [{id, role, name, icon, task}]}
  {'type': 'step_start', 'step': {...}}
  {'type': 'tool_call', 'stepId', 'name', 'args'}
  {'type': 'tool_result', 'stepId', 'name', 'ok', 'result'}
  {'type': 'step_end', 'stepId', 'stepRole', 'content'}
  {'type': 'reflection', 'content'}
  {'type': 'delta', 'delta'}          # 最终综合答案，流式
  {'type': 'done'}
  {'type': 'error', 'error'}
"""

import json
from typing import AsyncIterator

from openai import AsyncOpenAI

from .config import settings
from .prompt import ROLES, build_system_prompt
from .tools import TOOLS_SCHEMA, run_tool

MAX_STEPS = 4
MAX_TOOL_ROUNDS = 4


async def stream_agent(
    question: str,
    history: list[dict],
    base_url: str | None = None,
    api_key: str | None = None,
    model: str | None = None,
    role: str = "general",
    system_prompt: str | None = None,
    kb_context: str | None = None,
    search_context: str | None = None,
    summary_context: str | None = None,
    temperature: float = 0.5,
    max_tokens: int | None = None,
) -> AsyncIterator[dict]:
    client = AsyncOpenAI(
        base_url=base_url or settings.llm_base_url,
        api_key=api_key or settings.llm_api_key,
        timeout=settings.llm_timeout,
        max_retries=2,
    )
    mdl = model or settings.llm_model

    extra_ctx = "\n\n".join(x for x in [kb_context, search_context, summary_context] if x)

    try:
        # ---------- 1. 规划 ----------
        yield {"type": "phase", "phase": "plan"}
        steps = await _make_plan(client, mdl, question, role, extra_ctx)
        yield {"type": "plan", "steps": steps}
        if not steps:
            steps = [{
                "id": 0, "role": role, "name": ROLES.get(role, {}).get("name", "通用专家"),
                "icon": ROLES.get(role, {}).get("icon", "🧭"), "task": question,
            }]
            yield {"type": "plan", "steps": steps}

        # ---------- 2. 多专家执行（带工具） ----------
        yield {"type": "phase", "phase": "execute"}
        results: list[dict] = []
        for step in steps:
            yield {"type": "step_start", "step": step}
            content = ""
            async for ev in _run_specialist(
                client, mdl, step, question, extra_ctx, history,
                temperature, system_prompt,
            ):
                if ev.get("type") == "_final":
                    content = ev["content"]
                else:
                    yield ev
            results.append({**step, "content": content})
            yield {"type": "step_end", "stepId": step["id"], "stepRole": step["role"], "content": content}

        # ---------- 3. 反思 / 评审 ----------
        yield {"type": "phase", "phase": "reflect"}
        critique = await _reflect(client, mdl, question, results)
        yield {"type": "reflection", "content": critique}

        # ---------- 4. 综合（流式输出） ----------
        yield {"type": "phase", "phase": "synthesize"}
        async for delta in _synthesize(
            client, mdl, question, results, critique, role,
            system_prompt, max_tokens, temperature,
        ):
            yield {"type": "delta", "delta": delta}

        yield {"type": "done"}
    except Exception as e:  # noqa: BLE001
        yield {"type": "error", "error": str(e)}


async def _chat(client: AsyncOpenAI, model: str, messages: list[dict], **kw) -> str:
    resp = await client.chat.completions.create(model=model, messages=messages, **kw)
    return (resp.choices[0].message.content or "").strip()


def _extract_json(text: str) -> dict | list | None:
    start = min([i for i in (text.find("{"), text.find("[")) if i != -1], default=-1)
    if start == -1:
        return None
    end = max(text.rfind("}"), text.rfind("]"))
    if end == -1 or end < start:
        return None
    try:
        return json.loads(text[start:end + 1])
    except json.JSONDecodeError:
        return None


async def _make_plan(client, model, question, role, extra_ctx) -> list[dict]:
    role_names = "\n".join(f"- {k}: {v['name']}" for k, v in ROLES.items())
    prompt = (
        "你是一个多智能体编排器。根据用户问题，规划需要几位专家协同、各自负责什么。\n"
        "可选专家（role 键: 名称）：\n" + role_names + "\n\n"
        "要求：\n"
        "1. 简单问题只派 1 位；跨领域/复杂问题派 2-4 位不同专家。\n"
        "2. 每位专家分到一个聚焦且不重叠的子任务（task）。\n"
        "3. 只输出 JSON 数组，不要任何解释，格式：\n"
        '[{"role":"engineer","task":"负责分析传感器标定问题..."}, ...]\n'
        f"4. role 必须来自上面的键。最多 {MAX_STEPS} 位。\n"
    )
    user = question
    if extra_ctx:
        user += "\n\n[已检索到的参考上下文]\n" + extra_ctx[:3000]
    try:
        raw = await _chat(
            client, model,
            [{"role": "system", "content": prompt}, {"role": "user", "content": user}],
            temperature=0.2,
            max_tokens=600,
        )
    except Exception:
        return []
    data = _extract_json(raw)
    steps: list[dict] = []
    if isinstance(data, list):
        for i, item in enumerate(data[:MAX_STEPS]):
            if not isinstance(item, dict):
                continue
            r = str(item.get("role", "")).strip()
            if r not in ROLES:
                continue
            task = str(item.get("task", "")).strip() or question
            steps.append({
                "id": i, "role": r,
                "name": ROLES[r]["name"], "icon": ROLES[r]["icon"],
                "task": task,
            })
    return steps


async def _run_specialist(client, model, step, question, extra_ctx, history,
                          temperature, custom_system) -> AsyncIterator[dict]:
    """单个专家执行：带工具调用循环，产出事件，最后 yield {'type':'_final','content'}。"""
    system = build_system_prompt(step["role"], custom_system)
    if extra_ctx:
        system += "\n\n[参考上下文]\n" + extra_ctx
    user_content = (
        f"【总体问题】{question}\n\n"
        f"【你负责的子任务】{step['task']}\n\n"
        "请完成你负责的部分，给出专业、可落地的分析。"
        "如需最新外部信息可调用 web_search，如需计算可调用 calculator，需要时间可调用 current_time。"
    )
    messages = [{"role": "system", "content": system}, {"role": "user", "content": user_content}]

    supports_tools = True
    for _round in range(MAX_TOOL_ROUNDS):
        try:
            if supports_tools:
                resp = await client.chat.completions.create(
                    model=model, messages=messages, tools=TOOLS_SCHEMA,
                    temperature=temperature,
                )
            else:
                resp = await client.chat.completions.create(
                    model=model, messages=messages, temperature=temperature,
                )
        except Exception as e:  # 模型不支持 tools 时降级
            if supports_tools:
                supports_tools = False
                continue
            yield {"type": "_final", "content": f"（该步骤执行失败：{e}）"}
            return

        msg = resp.choices[0].message
        tool_calls = getattr(msg, "tool_calls", None)
        if not tool_calls:
            yield {"type": "_final", "content": (msg.content or "").strip()}
            return

        messages.append({
            "role": "assistant",
            "content": msg.content or "",
            "tool_calls": [tc.model_dump() for tc in tool_calls],
        })
        for tc in tool_calls:
            try:
                args = json.loads(tc.function.arguments or "{}")
            except json.JSONDecodeError:
                args = {}
            yield {"type": "tool_call", "stepId": step["id"], "name": tc.function.name, "args": args}
            result = await run_tool(tc.function.name, args)
            ok = not result["result"].startswith(("错误", "工具执行失败", "未检索"))
            yield {"type": "tool_result", "stepId": step["id"], "name": tc.function.name, "ok": ok, "result": result["result"]}
            messages.append({
                "role": "tool",
                "tool_call_id": tc.id,
                "content": result["result"],
            })

    # 超过轮数，做一次不带工具的收尾
    try:
        final = await _chat(client, model, messages, temperature=temperature)
    except Exception:
        final = ""
    yield {"type": "_final", "content": final}


async def _reflect(client, model, question, results) -> str:
    if not results:
        return "（无专家产出可供评审）"
    body = "\n\n".join(
        f"### 专家：{r['name']}（负责：{r['task']}）\n{r['content']}" for r in results
    )
    prompt = (
        "你是评审专家。下面是多位专家针对同一问题的分析。请从以下角度给出简明评审：\n"
        "1. 是否有结论冲突或事实错误；2. 是否有遗漏的关键点；3. 给综合阶段的整合建议。\n"
        "用中文、条目化，控制在 200 字内。"
    )
    try:
        return await _chat(
            client, model,
            [
                {"role": "system", "content": prompt},
                {"role": "user", "content": f"【问题】{question}\n\n{body[:12000]}"},
            ],
            temperature=0.2,
            max_tokens=500,
        )
    except Exception:
        return "（评审步骤跳过）"


async def _synthesize(client, model, question, results, critique, role, custom_system,
                      max_tokens, temperature) -> AsyncIterator[str]:
    body = "\n\n".join(
        f"### {r['name']}（{r['task']}）\n{r['content']}" for r in results
    )
    system = build_system_prompt(role, custom_system)
    system += (
        "\n\n你现在是多专家团队的「首席综合」。你需要把各位专家的分析整合成一份"
        "完整、连贯、无重复冲突的最终答案，直接回答用户的总体问题。"
        "不要罗列“专家A说…专家B说…”，要融会贯通成你自己的表述。"
    )
    user = (
        f"【用户问题】{question}\n\n"
        f"【各位专家的分析】\n{body[:16000]}\n\n"
        f"【评审意见】\n{critique}\n\n"
        "请输出最终整合答案（Markdown）。"
    )
    kwargs = dict(model=model, messages=[{"role": "system", "content": system}, {"role": "user", "content": user}],
                  stream=True, temperature=temperature)
    if max_tokens:
        kwargs["max_tokens"] = max_tokens
    stream = await client.chat.completions.create(**kwargs)
    async for chunk in stream:
        if chunk.choices and chunk.choices[0].delta.content:
            yield chunk.choices[0].delta.content