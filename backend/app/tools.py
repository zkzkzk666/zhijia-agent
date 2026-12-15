"""Agent 工具系统：工具 schema + 安全执行器。

当前工具集（随模型能力演进可扩展）：
- web_search      联网搜索（复用 DuckDuckGo HTML 接口）
- calculator      安全表达式求值（仅允许数值四则/幂/括号）
- current_time    上海时区当前时间
"""

import ast
import operator
from datetime import datetime, timedelta, timezone
from typing import Any

from .llm import web_search

SHANGHAI_TZ = timezone(timedelta(hours=8))

TOOLS_SCHEMA: list[dict] = [
    {
        "type": "function",
        "function": {
            "name": "web_search",
            "description": "在互联网上搜索与问题相关的公开信息，返回标题+链接+摘要。适合获取最新资料、标准条款、行业方案、竞品信息等。",
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {"type": "string", "description": "搜索关键词，尽量具体，可用中文或英文"},
                    "max_results": {"type": "integer", "description": "返回条数，默认 5，最大 8"},
                },
                "required": ["query"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "calculator",
            "description": "对数学表达式做安全求值，支持 + - * / ** % 和括号、小数、科学计数法。例如：'(80 - 15) * 1.5 / 1000'。",
            "parameters": {
                "type": "object",
                "properties": {
                    "expression": {"type": "string", "description": "要计算的数学表达式"},
                },
                "required": ["expression"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "current_time",
            "description": "获取当前日期与时间（北京时间，含星期）。用于需要时间/时效判断的场景。",
            "parameters": {"type": "object", "properties": {}},
        },
    },
]


_ALLOWED_BINOPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.FloorDiv: operator.floordiv,
    ast.Mod: operator.mod,
    ast.Pow: operator.pow,
}


def _safe_eval(expr: str) -> float:
    """AST 白名单求值，杜绝任意代码执行。"""
    tree = ast.parse(expr.strip(), mode="eval")

    def _eval_node(node: ast.AST) -> Any:
        if isinstance(node, ast.Expression):
            return _eval_node(node.body)
        if isinstance(node, ast.Constant):
            if isinstance(node.value, (int, float)):
                return node.value
            raise ValueError("只允许数值常量")
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.UAdd, ast.USub)):
            v = _eval_node(node.operand)
            return +v if isinstance(node.op, ast.UAdd) else -v
        if isinstance(node, ast.BinOp) and type(node.op) in _ALLOWED_BINOPS:
            left = _eval_node(node.left)
            right = _eval_node(node.right)
            return _ALLOWED_BINOPS[type(node.op)](left, right)
        if isinstance(node, ast.Name) and node.id in {"pi", "e"}:
            return {"pi": 3.141592653589793, "e": 2.718281828459045}[node.id]
        raise ValueError("表达式包含不支持的元素")

    return float(_eval_node(tree))


async def run_tool(name: str, args: dict) -> dict:
    """执行工具，返回 {name, result}。result 为字符串，失败时说明错误。"""
    try:
        if name == "web_search":
            query = str(args.get("query", "")).strip()
            if not query:
                return {"name": name, "result": "错误：缺少搜索关键词"}
            max_results = max(1, min(int(args.get("max_results", 5) or 5), 8))
            results = await web_search(query, max_results)
            if not results:
                return {"name": name, "result": "未检索到可用结果，可尝试更换关键词"}
            lines = []
            for i, r in enumerate(results, 1):
                lines.append(f"{i}. {r['title']}\n   链接: {r['url']}\n   摘要: {r['snippet']}")
            return {"name": name, "result": "\n\n".join(lines)}

        if name == "calculator":
            expr = str(args.get("expression", "")).strip()
            if not expr:
                return {"name": name, "result": "错误：缺少表达式"}
            value = _safe_eval(expr)
            return {"name": name, "result": f"{expr} = {value!r}"}

        if name == "current_time":
            now = datetime.now(SHANGHAI_TZ)
            weekdays = ["星期一", "星期二", "星期三", "星期四", "星期五", "星期六", "星期日"]
            text = now.strftime("%Y-%m-%d %H:%M:%S") + f" {weekdays[now.weekday()]}（北京时间）"
            return {"name": name, "result": text}

        return {"name": name, "result": f"错误：未知工具 {name}"}
    except Exception as e:  # noqa: BLE001
        return {"name": name, "result": f"工具执行失败：{e}"}
