const $ = (sel) => document.querySelector(sel);

const messagesEl = $("#messages");
const welcomeEl = $("#welcome");
let stickToBottom = true;
messagesEl.addEventListener("scroll", () => {
  stickToBottom = messagesEl.scrollHeight - messagesEl.scrollTop - messagesEl.clientHeight < 80;
});
const form = $("#chatForm");
const input = $("#input");
const sendBtn = $("#sendBtn");
const stopBtn = $("#stopBtn");
const statusDot = $("#statusDot");
const statusText = $("#statusText");
const statusRing = $("#statusRing");
const menuBtn = $("#menuBtn");
function closeMobileSidebar() {
  if (window.innerWidth <= 860) document.body.classList.remove("sidebar-open");
}
menuBtn.addEventListener("click", () => document.body.classList.toggle("sidebar-open"));
const modelSelect = $("#modelSelect");
const sessionTitleEl = $("#sessionTitle");
const themeToggle = $("#themeToggle");
const kbFileInput = $("#kbFileInput");
const sessionSearch = $("#sessionSearch");
const templateSelect = $("#templateSelect");
const attachBtn = $("#attachBtn");
const attachInput = $("#attachInput");
const attachChip = $("#attachChip");

const STORE_KEY = "zj.sessions.v2";
const SETTINGS_KEY = "zj.settings.v2";
const THEME_KEY = "zj.theme";
const KB_KEY = "zj.kb.v1";
const PROVIDERS_KEY = "zj.providers.v1";
const CUSTOM_TMPL_KEY = "zj.customTemplates.v1";

const state = {
  sessions: [],
  activeId: null,
  settings: {
    baseUrl: "",
    apiKey: "",
    model: "",
    temperature: 0.7,
    maxTokens: null,
    topP: 1,
    frequencyPenalty: 0,
    presencePenalty: 0,
    systemPrompt: "",
    role: "general",
    kbTopK: 3,
    templateId: "none",
    streamReasoning: false,
    style: "",
  },
  providers: [],
  activeProviderId: null,
  roles: {},
  presetTopics: [],
  templates: [],
  customTemplates: [],
  kb: [],
  searchFilter: "",
  pendingFiles: [],
  pendingImages: [],
  webSearchOn: false,
  streaming: false,
  abort: null,
};

const TEMPLATES = [
  {
    id: "none",
    name: "不使用模板",
    prompt: "",
    desc: "使用当前角色默认提示词",
  },
  {
    id: "log-analyze",
    name: "日志分析",
    prompt: "你是一名智驾系统日志分析专家。用户会粘贴日志片段或描述现象。你的职责：\n1. 先概括现象与时间线；\n2. 定位可能的根因（感知/规控/网络/传感器/代码）；\n3. 给出下一步排查步骤和验证方法。\n要求：引用日志中关键行作为证据，不要臆测无依据的结论，可用表格整理关键事件。",
    desc: "粘贴智驾日志，定位问题根因",
  },
  {
    id: "code-review",
    name: "代码评审",
    prompt: "你是一名资深智驾软件工程师，进行严格的代码评审。对用户给出的代码：\n1. 指出正确性问题、边界条件、线程安全与内存风险；\n2. 指出编码规范与可维护性问题；\n3. 给出改进后的代码片段。\n要求：优先关注安全相关缺陷（空指针、数组越界、竞态、未定义行为），逐条列出问题优先级。",
    desc: "评审智驾相关代码",
  },
  {
    id: "odd-design",
    name: "ODD 设计",
    prompt: "你是一名功能安全与产品架构专家。帮助用户设计自动驾驶的运行设计域（ODD）。\n输出应包含：\n1. ODD 范围矩阵（道路类型、速度区间、天气、光照、交通条件、地理围栏）；\n2. 每项条件的量化定义与数据来源；\n3. 超出 ODD 时的降级与退出策略；\n4. 验证与场景化测试建议。",
    desc: "设计运行设计域 ODD",
  },
  {
    id: "sotif",
    name: "SOTIF 危害分析",
    prompt: "你是一名 SOTIF（ISO 21448）专家。帮助用户进行预期功能安全分析。\n输出应包含：\n1. 危害场景识别（HARA 思路）；\n2. 功能不足与触发条件分析；\n3. 风险接受准则与安全措施；\n4. 可验证的测试用例建议。\n强调：区分 ISO 26262 功能安全与 SOTIF 预期功能安全的边界。",
    desc: "预期功能安全分析与验证",
  },
  {
    id: "test-case",
    name: "测试用例生成",
    prompt: "你是一名智驾测试工程师。根据用户描述的功能/场景生成测试用例集。\n每个用例包含：前置条件、操作步骤、期望结果、优先级、边界/异常变体。\n覆盖正常、边界、异常、降级四类情况，输出为 Markdown 表格。",
    desc: "按场景生成结构化测试用例",
  },
  {
    id: "fault-locate",
    name: "故障定位",
    prompt: "你是一名智驾故障排查专家。用户会描述故障现象、相关模块与已有排查结果。\n你的流程：\n1. 建立故障假设清单并排出可能性；\n2. 给出验证每个假设的具体方法（数据/日志/复现手段）；\n3. 缩小范围后给出根因推断；\n4. 输出修复建议与回归验证项。",
    desc: "系统化排查智驾故障",
  },
  {
    id: "scenario-design",
    name: "场景库设计",
    prompt: "你是一名智驾仿真与测试专家。根据用户描述的功能/ODD 设计场景库。\n输出应包含：\n1. 场景分类矩阵（正常/边界/失效/误用）；\n2. 关键场景参数（道路、交通流、天气、参与者行为、初末状态）；\n3. 参数化与覆盖度建议；\n4. 优先级与仿真/路测验证映射。",
    desc: "设计结构化场景库",
  },
  {
    id: "sensor-select",
    name: "传感器选型",
    prompt: "你是一名智驾感知硬件专家。帮助用户进行传感器选型与配置评估。\n输出应包含：\n1. 按功能/ODD 拆解传感器需求（视场、测距、测速、精度）；\n2. 候选方案对比表（性能、成本、功耗、接口、供应链）；\n3. 冗余与失效兜底分析；\n4. 推荐的传感器配置与理由。",
    desc: "评估摄像头/雷达/LiDAR 配置",
  },
  {
    id: "calibration-flow",
    name: "标定流程设计",
    prompt: "你是一名智驾标定专家。帮助用户设计传感器或功能标定流程。\n输出应包含：\n1. 标定目标与输入（工装、场地、设备）；\n2. 分步操作流程与注意事项；\n3. 验收指标与误差判定；\n4. 复标/失效风险与对策。",
    desc: "内外参标定与功能标定流程",
  },
  {
    id: "req-analysis",
    name: "需求/PRD 分析",
    prompt: "你是一名智驾产品需求与系统设计专家。对用户给出的功能描述或原始需求：\n1. 提炼功能场景、性能指标与非功能需求（安全/实时/成本）；\n2. 识别歧义、缺失与矛盾，输出澄清问题清单；\n3. 给出需求条目化建议（编号、可测性、优先级）；\n4. 关联 ODD 与安全约束。",
    desc: "把想法转化为可落地的需求",
  },
  {
    id: "data-closed-loop",
    name: "数据闭环方案",
    prompt: "你是一名智驾数据平台工程师。帮助设计数据采集到模型迭代的闭环方案。\n输出应包含：\n1. 数据采集与同步架构；\n2. 清洗/脱敏/回注/标注流水线；\n3. 场景挖掘与问题回灌机制；\n4. 指标监控与版本迭代流程。",
    desc: "设计数据采集-标注-迭代闭环",
  },
  {
    id: "tech-translate",
    name: "中英技术翻译",
    prompt: "你是一名智驾领域专业译员。将用户提供的技术内容在中文与英文间互译。\n要求：\n1. 术语准确且一致（给出术语对照）；\n2. 保留专业表达，避免逐字直译；\n3. 可附 3-5 行关键术语表；\n4. 若原文含代码/公式，原样保留并只翻译注释。",
    desc: "专业术语精准的中英互译",
  },
  {
    id: "weekly-report",
    name: "周报/汇报撰写",
    prompt: "你是一名智能驾驶团队的技术管理与汇报助手。根据用户提供的工作内容（任务、进展、问题、数据）撰写结构化汇报。\n输出应包含：\n1. 本周核心进展（含量化数据）；\n2. 遇到的问题与风险（附应对措施）；\n3. 下周计划与需要协调的事项；\n4. 关键结论用要点/表格呈现。",
    desc: "把工作内容整理成专业汇报",
  },
];

/* ---------- CDN loader (multi-mirror fallback) ---------- */
function loadScript(urls, check) {
  return new Promise((resolve) => {
    if (check()) return resolve(true);
    let i = 0;
    const tryNext = () => {
      if (i >= urls.length) return resolve(false);
      const s = document.createElement("script");
      s.src = urls[i++];
      s.onload = () => resolve(true);
      s.onerror = tryNext;
      document.head.appendChild(s);
    };
    tryNext();
  });
}

const CDN_MIRRORS = {
  marked: [
    "https://cdn.jsdelivr.net/npm/marked@15/marked.min.js",
    "https://unpkg.com/marked@15/marked.min.js",
    "https://fastly.jsdelivr.net/npm/marked@15/marked.min.js",
  ],
  hljs: [
    "https://cdn.jsdelivr.net/npm/highlight.js@11/highlight.min.js",
    "https://unpkg.com/highlight.js@11/highlight.min.js",
    "https://fastly.jsdelivr.net/npm/highlight.js@11/highlight.min.js",
  ],
  katex: [
    "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js",
    "https://unpkg.com/katex@0.16.11/dist/katex.min.js",
  ],
  katexCss: [
    "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css",
    "https://unpkg.com/katex@0.16.11/dist/katex.min.css",
  ],
  mermaid: [
    "https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.min.js",
    "https://unpkg.com/mermaid@11/dist/mermaid.min.js",
  ],
};

function loadCss(urls) {
  return new Promise((resolve) => {
    let i = 0;
    const tryNext = () => {
      if (i >= urls.length) return resolve(false);
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = urls[i++];
      link.onload = () => resolve(true);
      link.onerror = tryNext;
      document.head.appendChild(link);
    };
    tryNext();
  });
}

async function loadLibs() {
  const okMarked = await loadScript(CDN_MIRRORS.marked, () => !!window.marked);
  const okHljs = await loadScript(CDN_MIRRORS.hljs, () => !!window.hljs);
  const okKatex = await loadScript(CDN_MIRRORS.katex, () => !!window.katex);
  const okMermaid = await loadScript(CDN_MIRRORS.mermaid, () => !!window.mermaid);
  if (okMarked) marked.setOptions({ breaks: true, gfm: true });
  if (okHljs) hljs.configure({ languages: [] });
  if (okKatex) loadCss(CDN_MIRRORS.katexCss);
  if (okMermaid && window.mermaid) {
    mermaid.initialize({ startOnLoad: false, theme: document.documentElement.dataset.theme === "dark" ? "dark" : "default" });
  }
  return { okMarked, okHljs, okKatex, okMermaid };
}

/* ---------- theme ---------- */
function safeGet(key) {
  try { return localStorage.getItem(key); } catch (e) { return null; }
}
function safeSet(key, val) {
  try { localStorage.setItem(key, val); } catch (e) { /* ignore */ }
}
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  themeToggle.textContent = theme === "dark" ? "☀️" : "🌙";
  safeSet(THEME_KEY, theme);
  let css = document.getElementById("hljs-css");
  if (!css) {
    css = document.createElement("link");
    css.id = "hljs-css";
    css.rel = "stylesheet";
    document.head.appendChild(css);
  }
  css.href = theme === "dark"
    ? "https://cdn.jsdelivr.net/npm/highlight.js@11/styles/github-dark.min.css"
    : "https://cdn.jsdelivr.net/npm/highlight.js@11/styles/github.min.css";
}
function initTheme() {
  const saved = safeGet(THEME_KEY);
  let prefersDark = false;
  try { prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches; } catch (e) { /* ignore */ }
  applyTheme(saved || (prefersDark ? "dark" : "light"));
}

function themeWipe(x, y, color) {
  const w = document.createElement("div");
  w.className = "theme-wipe";
  w.style.setProperty("--wipe-x", `${x}px`);
  w.style.setProperty("--wipe-y", `${y}px`);
  w.style.setProperty("--wipe-color", color);
  document.body.appendChild(w);
  setTimeout(() => w.remove(), 520);
}

themeToggle.addEventListener("click", (e) => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  themeWipe(e.clientX, e.clientY, next === "dark" ? "#0f0f11" : "#ffffff");
  applyTheme(next);
});

/* ---------- web search toggle ---------- */
const searchToggle = $("#searchToggle");
searchToggle.addEventListener("click", () => {
  state.webSearchOn = !state.webSearchOn;
  searchToggle.classList.toggle("active", state.webSearchOn);
  searchToggle.title = state.webSearchOn ? "关闭联网搜索" : "开启联网搜索";
  toast(state.webSearchOn ? "已开启联网搜索 🌐" : "已关闭联网搜索");
  updateSearchStyle();
});
function updateSearchStyle() {
  const on = state.webSearchOn;
  searchToggle.style.setProperty("--sx", on ? "0px" : "14px");
  searchToggle.style.setProperty("--dx", on ? "14px" : "0px");
  searchToggle.classList.remove("toggling");
  void searchToggle.offsetWidth;
  searchToggle.classList.add("toggling");
}

/* ---------- voice input ---------- */
let recognition = null;
let voiceListening = false;
const voiceBtn = $("#voiceBtn");
const formHint = $("#formHint");
if ("webkitSpeechRecognition" in window || "SpeechRecognition" in window) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  recognition = new SR();
  recognition.lang = "zh-CN";
  recognition.interimResults = true;
  recognition.continuous = false;
  recognition.onresult = (e) => {
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const t = e.results[i][0].transcript;
      if (e.results[i].isFinal) input.value += t;
      else interim += t;
    }
    formHint.textContent = interim ? `正在听：${interim}…` : "语音输入：点击 🎤 开始/停止";
    autoResize();
  };
  recognition.onend = () => {
    voiceListening = false;
    voiceBtn.classList.remove("listening");
    formHint.textContent = "Enter 发送 · Shift+Enter 换行 · 支持 Markdown / 文件 / 知识库";
  };
  recognition.onerror = () => {
    voiceListening = false;
    voiceBtn.classList.remove("listening");
    toast("语音识别出错");
  };
  voiceBtn.addEventListener("click", () => {
    if (voiceListening) { recognition.stop(); return; }
    try {
      recognition.start();
      voiceListening = true;
      voiceBtn.classList.add("listening");
      toast("请说话…");
    } catch (e) { toast("语音不可用（需 Chrome/Edge）"); }
  });
} else {
  voiceBtn.disabled = true;
  voiceBtn.title = "当前浏览器不支持语音输入";
}

/* ---------- persistence ---------- */
function loadSessions() {
  try {
    const raw = safeGet(STORE_KEY);
    if (raw) state.sessions = JSON.parse(raw);
  } catch (e) { state.sessions = []; }
  if (!state.sessions.length) createSession();
  state.activeId = state.sessions[0].id;
}
function saveSessions() { safeSet(STORE_KEY, JSON.stringify(state.sessions)); }

function loadSettings() {
  try {
    const raw = safeGet(SETTINGS_KEY);
    if (raw) state.settings = { ...state.settings, ...JSON.parse(raw) };
  } catch (e) { /* ignore */ }
}
function saveSettings() { safeSet(SETTINGS_KEY, JSON.stringify(state.settings)); }

function loadKb() {
  try {
    const raw = safeGet(KB_KEY);
    if (raw) state.kb = JSON.parse(raw);
  } catch (e) { state.kb = []; }
}
function saveKb() { safeSet(KB_KEY, JSON.stringify(state.kb)); }

/* ---------- providers ---------- */
function loadProviders() {
  try {
    const raw = safeGet(PROVIDERS_KEY);
    if (raw) state.providers = JSON.parse(raw);
  } catch (e) { state.providers = []; }
  state.activeProviderId = safeGet(PROVIDERS_KEY + ".active") || (state.providers[0]?.id ?? null);
  if (state.providers.length && state.activeProviderId) {
    const p = state.providers.find((x) => x.id === state.activeProviderId);
    if (p) {
      state.settings.baseUrl = p.baseUrl;
      state.settings.apiKey = p.apiKey;
      state.settings.model = p.model;
    }
  }
}
function saveProviders() { safeSet(PROVIDERS_KEY, JSON.stringify(state.providers)); }

function loadCustomTemplates() {
  try {
    const raw = safeGet(CUSTOM_TMPL_KEY);
    if (raw) state.customTemplates = JSON.parse(raw);
  } catch (e) { state.customTemplates = []; }
}
function saveCustomTemplates() { safeSet(CUSTOM_TMPL_KEY, JSON.stringify(state.customTemplates)); }

function renderProviders() {
  const sel = $("#providerSelect");
  sel.innerHTML = "";
  const opts = [{ id: "manual", label: "手动配置（临时）" }, ...state.providers.map((p) => ({ id: p.id, label: `${p.name} — ${p.model}` }))];
  opts.forEach((o) => {
    const opt = document.createElement("option");
    opt.value = o.id;
    opt.textContent = o.label;
    sel.appendChild(opt);
  });
  sel.value = state.activeProviderId || "manual";
}

function applyProvider(id) {
  const p = state.providers.find((x) => x.id === id);
  state.activeProviderId = id;
  safeSet(PROVIDERS_KEY + ".active", id);
  if (p) {
    state.settings.baseUrl = p.baseUrl;
    state.settings.apiKey = p.apiKey;
    state.settings.model = p.model;
    $("#setBaseUrl").value = p.baseUrl;
    $("#setApiKey").value = p.apiKey;
    $("#setModel").value = p.model;
    toast(`已切换配置「${p.name}」`);
  } else {
    toast("已切换为手动配置");
  }
}

/* ---------- knowledge base ---------- */
function chunkText(text) {
  const paras = text.split(/\r?\n+/).map((p) => p.trim()).filter(Boolean);
  const chunks = [];
  let cur = "";
  for (const p of paras) {
    if ((cur + p).length > 800 && cur) {
      chunks.push(cur);
      cur = p;
    } else {
      cur = cur ? cur + "\n" + p : p;
    }
  }
  if (cur) chunks.push(cur);
  return chunks;
}

function kbTokenize(s) {
  const words = String(s).toLowerCase().match(/[a-z0-9_]+/g) || [];
  const cjk = String(s).match(/[\u4e00-\u9fa5]/g) || [];
  return new Set([...words, ...cjk]);
}

const kbTokenCache = new Map();
const KB_CACHE_LIMIT = 2000;
function kbTokensFor(chunk) {
  let t = kbTokenCache.get(chunk);
  if (!t) {
    t = kbTokenize(chunk);
    kbTokenCache.set(chunk, t);
    if (kbTokenCache.size > KB_CACHE_LIMIT) {
      kbTokenCache.delete(kbTokenCache.keys().next().value);
    }
  }
  return t;
}

function kbSearch(query, topK) {
  const tokens = kbTokenize(query);
  if (!tokens.size) return [];
  const scored = [];
  state.kb.forEach((file) => {
    if (!file.enabled) return;
    (file.chunks || []).forEach((chunk) => {
      const ct = kbTokensFor(chunk);
      let score = 0;
      tokens.forEach((t) => { if (ct.has(t)) score++; });
      if (score > 0) scored.push({ file: file.name, score, chunk });
    });
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK);
}

function kbContextFor(query) {
  const topK = parseInt(state.settings.kbTopK) || 3;
  const hits = kbSearch(query, topK);
  if (!hits.length) return "";
  const lines = hits.map((h, i) => `【来源${i + 1}：${h.file}】\n${h.chunk}`);
  return "\n\n=== 以下为知识库检索到的相关片段，请优先依据它们回答 ===\n" + lines.join("\n\n---\n\n");
}

function renderKb() {
  const el = $("#kbList");
  const count = state.kb.length;
  $("#kbCount").textContent = count ? `(${count})` : "";
  el.innerHTML = "";
  if (!count) {
    el.innerHTML = '<p class="hint">暂无文件</p>';
    return;
  }
  state.kb.forEach((f) => {
    const item = document.createElement("div");
    item.className = "kb-item";
    item.innerHTML = `
      <input type="checkbox" data-act="toggle" ${f.enabled ? "checked" : ""} title="启用/停用" />
      <span class="kb-name" title="${escapeHtml(f.name)}">${escapeHtml(f.name)}</span>
      <span class="kb-size">${f.chunks ? f.chunks.length : 0}段</span>
      <button class="mini danger" data-act="del" title="删除">🗑</button>`;
    item.querySelector('[data-act="toggle"]').onchange = (e) => {
      f.enabled = e.target.checked;
      saveKb();
      toast(f.enabled ? `已启用「${f.name}」` : `已停用「${f.name}」`);
    };
    item.querySelector('[data-act="del"]').onclick = () => {
      if (!confirm(`删除知识库文件「${f.name}」？`)) return;
      state.kb = state.kb.filter((x) => x !== f);
      saveKb();
      renderKb();
      toast("已删除");
    };
    el.appendChild(item);
  });
}

kbFileInput.addEventListener("change", async () => {
  const files = [...kbFileInput.files];
  kbFileInput.value = "";
  for (const file of files) {
    try {
      const text = await file.text();
      const chunks = chunkText(text);
      if (!chunks.length) { toast(`「${file.name}」为空`); continue; }
      state.kb.push({ name: file.name, enabled: true, chunks, size: file.size });
      toast(`已导入「${file.name}」(${chunks.length}段)`);
    } catch (e) {
      toast(`读取「${file.name}」失败：${e.message}`);
    }
  }
  saveKb();
  renderKb();
});

const importKbBtn = $("#importKbBtn");
importKbBtn.addEventListener("click", async () => {
  importKbBtn.disabled = true;
  importKbBtn.textContent = "导入中…";
  try {
    const res = await fetch("/api/kb");
    const data = await res.json();
    if (!res.ok || !data.items || !data.items.length) {
      toast("暂无内置知识库");
      return;
    }
    const existing = new Set(state.kb.map((f) => f.name));
    let added = 0;
    data.items.forEach((doc) => {
      if (existing.has(doc.name)) return;
      const chunks = chunkText(doc.text);
      if (!chunks.length) return;
      state.kb.push({ name: doc.name, enabled: true, chunks, size: doc.text.length });
      existing.add(doc.name);
      added++;
    });
    saveKb();
    renderKb();
    toast(added ? `已导入 ${added} 篇内置知识库文档 📚` : "内置文档已全部导入，无需重复");
  } catch (e) {
    toast(`导入失败：${e.message}`);
  } finally {
    importKbBtn.disabled = false;
    importKbBtn.textContent = "📚 导入内置知识库";
  }
});

/* ---------- attach files to chat ---------- */
attachBtn.addEventListener("click", () => attachInput.click());
attachInput.addEventListener("change", async () => {
  const files = [...attachInput.files];
  attachInput.value = "";
  for (const file of files) {
    if (file.type.startsWith("image/")) {
      try {
        const b64 = await readFileAsBase64(file);
        state.pendingImages.push({ name: file.name, mime: file.type || "image/png", b64 });
        toast(`已加载图片「${file.name}」`);
      } catch (e) {
        toast(`「${file.name}」读取失败`);
      }
      continue;
    }
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/extract", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || `HTTP ${res.status}`);
      state.pendingFiles.push({ name: data.filename, text: data.text, chars: data.chars });
      toast(`已读取「${data.filename}」(${data.chars}字符)`);
    } catch (e) {
      toast(`「${file.name}」失败：${e.message}`);
    }
  }
  renderAttachChip();
});

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => {
      const s = String(fr.result);
      const b64 = s.split(",")[1] || "";
      resolve(b64);
    };
    fr.onerror = reject;
    fr.readAsDataURL(file);
  });
}

function renderAttachChip() {
  const items = [];
  state.pendingFiles.forEach((f, i) => {
    items.push(`
      <span class="attach-item">
        📎 ${escapeHtml(f.name)}
        <button class="mini" data-idx="${i}" data-act="tokb" title="加入知识库">＋KB</button>
        <button class="mini danger" data-idx="${i}" data-act="removefile" title="移除">✕</button>
      </span>`);
  });
  state.pendingImages.forEach((img, i) => {
    const idx = state.pendingFiles.length + i;
    items.push(`
      <span class="attach-item">
        🖼 ${escapeHtml(img.name)}
        <button class="mini danger" data-idx="${idx}" data-act="removeimg" title="移除">✕</button>
      </span>`);
  });
  if (!items.length) {
    attachChip.classList.add("hidden");
    attachChip.innerHTML = "";
    return;
  }
  attachChip.classList.remove("hidden");
  attachChip.innerHTML = items.join("");
  attachChip.querySelectorAll("button").forEach((btn) => {
    btn.onclick = () => {
      const i = parseInt(btn.dataset.idx);
      if (btn.dataset.act === "removefile") {
        state.pendingFiles.splice(i, 1);
      } else if (btn.dataset.act === "removeimg") {
        state.pendingImages.splice(i - state.pendingFiles.length, 1);
      } else if (btn.dataset.act === "tokb") {
        const f = state.pendingFiles[i];
        const chunks = chunkText(f.text);
        state.kb.push({ name: f.name, enabled: true, chunks, size: f.text.length });
        state.pendingFiles.splice(i, 1);
        saveKb();
        renderKb();
        toast(`已加入知识库「${f.name}」`);
      }
      renderAttachChip();
    };
  });
}

function pendingFilesContent() {
  return state.pendingFiles.map((f) => `\n\n===== 附件「${f.name}」的内容 =====\n${f.text}`).join("");
}

/* ---------- templates ---------- */
function renderTemplates() {
  templateSelect.innerHTML = "";
  const all = [
    { id: "none", name: "不使用模板" },
    ...TEMPLATES.map((t) => ({ id: "t:" + t.id, name: t.name })),
    ...state.customTemplates.map((t) => ({ id: "c:" + t.id, name: "⭐ " + t.name })),
  ];
  all.forEach((o) => {
    const opt = document.createElement("option");
    opt.value = o.id;
    opt.textContent = o.name;
    templateSelect.appendChild(opt);
  });
  templateSelect.value = state.settings.templateId || "none";
}

function renderCustomTmplList() {
  const el = $("#customTmplList");
  el.innerHTML = "";
  if (!state.customTemplates.length) {
    el.innerHTML = '<p class="hint">暂无自定义模板</p>';
    return;
  }
  state.customTemplates.forEach((t, i) => {
    const row = document.createElement("div");
    row.className = "kb-item";
    row.innerHTML = `
      <span class="kb-name">⭐ ${escapeHtml(t.name)}</span>
      <button class="mini danger" data-i="${i}" title="删除">🗑</button>`;
    row.querySelector(".mini").onclick = () => {
      if (!confirm(`删除模板「${t.name}」？`)) return;
      state.customTemplates.splice(i, 1);
      saveCustomTemplates();
      renderCustomTmplList();
      renderTemplates();
      toast("已删除");
    };
    el.appendChild(row);
  });
}

templateSelect.addEventListener("change", () => {
  state.settings.templateId = templateSelect.value;
  saveSettings();
  const t = findTemplate(state.settings.templateId);
  toast(t ? `已应用模板：${t.name}` : "已清除模板");
});

function findTemplate(id) {
  if (!id || id === "none") return TEMPLATES[0];
  if (id.startsWith("c:")) {
    const c = state.customTemplates.find((x) => "c:" + x.id === id);
    return c ? { name: c.name, prompt: c.prompt } : TEMPLATES[0];
  }
  return TEMPLATES.find((x) => "t:" + x.id === id) || TEMPLATES[0];
}

function activeTemplate() {
  return findTemplate(state.settings.templateId || "none");
}

/* ---------- custom template manager ---------- */
$("#customTemplateBtn").addEventListener("click", openTemplateModal);
$("#templateModalClose").addEventListener("click", closeTemplateModal);
$("#addCustomTmplBtn").addEventListener("click", () => {
  const name = $("#customTmplName").value.trim();
  const prompt = $("#customTmplPrompt").value.trim();
  if (!name || !prompt) return toast("名称和内容都不能为空");
  state.customTemplates.push({ id: "ct" + Date.now(), name, prompt });
  saveCustomTemplates();
  $("#customTmplName").value = "";
  $("#customTmplPrompt").value = "";
  renderCustomTmplList();
  renderTemplates();
  toast(`已保存模板「${name}」`);
});

/* ---------- sessions ---------- */
function createSession() {
  const s = {
    id: "s" + Date.now() + Math.random().toString(16).slice(2, 6),
    title: "新会话",
    role: state.settings.role,
    messages: [],
    createdAt: Date.now(),
    pinned: false,
  };
  state.sessions.unshift(s);
  state.activeId = s.id;
  saveSessions();
  renderSessions();
  renderMessages();
  return s;
}

function switchSession(id) {
  state.activeId = id;
  if (state.streaming) { state.abort?.abort(); state.streaming = false; }
  renderSessions();
  renderMessages();
  closeMobileSidebar();
}

function deleteSession(id) {
  if (state.sessions.length <= 1) {
    const s = getActive();
    s.title = "新会话";
    s.messages = [];
    s.role = state.settings.role;
    saveSessions();
    renderSessions();
    renderMessages();
    return;
  }
  const idx = state.sessions.findIndex((x) => x.id === id);
  state.sessions = state.sessions.filter((x) => x.id !== id);
  state.activeId = state.sessions[Math.max(0, idx - 1)].id;
  saveSessions();
  renderSessions();
  renderMessages();
}

function renameSession(id) {
  const s = state.sessions.find((x) => x.id === id);
  if (!s) return;
  const title = prompt("重命名会话", s.title);
  if (title) {
    s.title = title.trim() || "新会话";
    saveSessions();
    renderSessions();
  }
}

function clearSession() {
  const s = getActive();
  if (!s.messages.length) return;
  if (!confirm("确定清空当前会话的全部消息？")) return;
  s.messages = [];
  s.title = "新会话";
  saveSessions();
  renderSessions();
  renderMessages();
  toast("已清空当前会话");
}

function exportSession() {
  const s = getActive();
  if (!s.messages.length) return toast("当前会话没有消息");
  const lines = [`# ${s.title}`, "", `> 导出时间：${new Date().toLocaleString("zh-CN")}`, "> 角色：" + (state.roles[s.role]?.name || s.role), ""];
  s.messages.forEach((m) => {
    lines.push(m.role === "user" ? "## 👤 用户" : "## 🧭 智驾 Agent", "", m.content, "");
  });
  downloadText(`${s.title || "session"}.md`, lines.join("\n"), "text/markdown;charset=utf-8");
  toast("已导出 Markdown");
}

function backupAll() {
  const data = {
    app: "zhijia-agent",
    version: 2,
    time: new Date().toISOString(),
    sessions: state.sessions,
    settings: state.settings,
    kb: state.kb,
  };
  downloadText(`zhijia-backup-${Date.now()}.json`, JSON.stringify(data, null, 2), "application/json;charset=utf-8");
  toast("已备份全部数据");
}

function restoreAll(file) {
  file.text().then((text) => {
    try {
      const data = JSON.parse(text);
      if (!data || !Array.isArray(data.sessions)) throw new Error("格式不正确");
      state.sessions = data.sessions;
      state.activeId = state.sessions[0]?.id || (createSession(), getActive().id);
      if (data.settings) state.settings = { ...state.settings, ...data.settings };
      if (data.kb) state.kb = data.kb;
      saveSessions();
      saveSettings();
      saveKb();
      renderSessions();
      renderMessages();
      renderKb();
      populateModelSelect();
      toast("已恢复备份");
    } catch (e) {
      toast(`恢复失败：${e.message}`);
    }
  });
}

function downloadText(name, text, mime) {
  const blob = new Blob([text], { type: mime });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

function getActive() {
  return state.sessions.find((x) => x.id === state.activeId) || state.sessions[0];
}

/* ---------- stats ---------- */
function animateNumber(el, target, duration = 360, fmt) {
  const from = parseFloat(el.dataset.num || "0");
  const to = parseFloat(target);
  if (isNaN(to)) return;
  el.dataset.num = String(to);
  const start = performance.now();
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const step = (now) => {
    const p = Math.min(1, (now - start) / duration);
    const v = from + (to - from) * easeOut(p);
    el.textContent = fmt ? fmt(v) : String(Math.round(v));
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function renderStats() {
  const total = state.sessions.length;
  const msgs = state.sessions.reduce((n, s) => n + s.messages.length, 0);
  const el = $("#statsLine");
  if (!el.querySelector(".stats-num")) {
    el.innerHTML = `会话 <span class="stats-num" data-num="0">0</span> · 消息 <span class="stats-num" data-num="0">0</span>`;
  }
  const nums = el.querySelectorAll(".stats-num");
  animateNumber(nums[0], total, 380);
  animateNumber(nums[1], msgs, 380);
}

/* ---------- rendering ---------- */
function setStatus(online, text) {
  statusDot.classList.toggle("online", online);
  statusText.textContent = text;
}

function renderSessions() {
  document.querySelector(".sessions")?.remove();
  const container = document.createElement("div");
  container.className = "sessions";
  const kw = state.searchFilter.trim().toLowerCase();
  let list = kw
    ? state.sessions.filter((s) => (s.title || "").toLowerCase().includes(kw))
    : state.sessions;
  list = [...list].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));
  if (!list.length) {
    container.innerHTML = '<p class="hint">无匹配会话</p>';
  }
  list.forEach((s) => {
    const item = document.createElement("div");
    item.className = "session-item" + (s.id === state.activeId ? " active" : "");
    item.innerHTML = `
      <span class="session-title-text">${s.pinned ? "📌 " : ""}${escapeHtml(s.title || "新会话")}</span>
      <span class="session-actions">
        <button class="mini" data-act="pin" title="${s.pinned ? "取消置顶" : "置顶"}">${s.pinned ? "★" : "☆"}</button>
        <button class="mini" data-act="rename" title="重命名">✎</button>
        <button class="mini danger" data-act="delete" title="删除">🗑</button>
      </span>`;
    item.onclick = (e) => {
      const act = e.target.closest("button")?.dataset.act;
      if (act === "pin") { e.stopPropagation(); s.pinned = !s.pinned; saveSessions(); renderSessions(); return; }
      if (act === "rename") { e.stopPropagation(); renameSession(s.id); return; }
      if (act === "delete") { e.stopPropagation(); deleteSession(s.id); return; }
      switchSession(s.id);
    };
    container.appendChild(item);
  });
  $("#newChatBtn").after(container);
  renderStats();
}

sessionSearch.addEventListener("input", () => {
  state.searchFilter = sessionSearch.value;
  renderSessions();
});

function renderRoles(roles) {
  const el = $("#roleList");
  el.innerHTML = "";
  Object.entries(roles).forEach(([key, r]) => {
    const btn = document.createElement("button");
    btn.className = "role-chip" + (key === state.settings.role ? " active" : "");
    btn.innerHTML = `<span class="role-icon">${r.icon}</span><span>${r.name}</span>`;
    btn.onclick = () => {
      state.settings.role = key;
      state.settings.templateId = "none";
      templateSelect.value = "none";
      saveSettings();
      renderRoles(roles);
      const s = getActive();
      s.role = key;
      saveSessions();
      toast(`已切换为「${r.name}」`);
      closeMobileSidebar();
    };
    el.appendChild(btn);
  });
}

function renderPresetTopics(topics) {
  [$("#presetTopics"), $("#welcomeTopics")].forEach((el) => {
    if (!el) return;
    el.innerHTML = "";
    topics.forEach((t, i) => {
      const chip = document.createElement("button");
      chip.className = "topic-chip";
      chip.textContent = t;
      if (el.id === "welcomeTopics") chip.style.animationDelay = `${Math.min(i * 45, 360)}ms`;
      chip.onclick = () => { input.value = t; submit(); };
      el.appendChild(chip);
    });
  });
}

let lastRenderedSessionId = null;
function renderMessages() {
  const s = getActive();
  const msgs = s.messages;
  const isContextChange = lastRenderedSessionId !== s.id;
  lastRenderedSessionId = s.id;
  messagesEl.innerHTML = "";
  sessionTitleEl.textContent = s.title;
  if (!msgs.length) {
    welcomeEl.style.display = "flex";
    return;
  }
  welcomeEl.style.display = "none";
  msgs.forEach((m, i) => appendMessageDom(m.role, m.content, m.error, m.time, false, m.reasoning, isContextChange ? Math.min(i * 35, 480) : 0, isContextChange));
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

function fmtTime(ts) {
  if (!ts) return "";
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

function appendMessageDom(role, content, error, ts, streaming, reasoning, delay = 0, animate = true) {
  const row = document.createElement("div");
  row.className = `message ${role}`;
  if (!animate) {
    row.style.animation = "none";
  } else if (delay > 0) {
    row.style.animationDelay = `${delay}ms`;
  }
  const avatar = role === "user" ? "👤" : "🧭";
  row.innerHTML = `
    <div class="avatar">${avatar}</div>
    <div class="msg-body">
      <div class="bubble${error ? " error" : ""}"></div>
      <div class="msg-meta">
        <span class="msg-time">${streaming ? "" : fmtTime(ts || Date.now())}</span>
        <span class="msg-actions"></span>
      </div>
    </div>`;
  const bubble = row.querySelector(".bubble");
  const actions = row.querySelector(".msg-actions");

  if (reasoning) renderReasoning(row, reasoning);

  if (streaming) {
    renderBubble(bubble, content, true);
  } else {
    renderBubble(bubble, content, false);
    actions.innerHTML = `
      ${role === "assistant" ? '<button class="mini" data-act="regenerate" title="重新生成">↻</button>' : ""}
      <button class="mini" data-act="copy" title="复制">📋</button>
      <button class="mini" data-act="edit" title="编辑重发">✎</button>
      <button class="mini danger" data-act="delete" title="删除">🗑</button>`;

    if (role === "assistant") {
      actions.querySelector('[data-act="regenerate"]').onclick = () => regenerateLast();
    }
    actions.querySelector('[data-act="copy"]').onclick = () => {
      navigator.clipboard.writeText(bubble.textContent).then(() => toast("已复制"));
    };
    actions.querySelector('[data-act="edit"]').onclick = () => editMessage(row, role, content);
    actions.querySelector('[data-act="delete"]').onclick = () => deleteMessage(row, role, content);
  }

  messagesEl.appendChild(row);
  messagesEl.scrollTop = messagesEl.scrollHeight;
  return row;
}

function renderBubble(el, text, streaming) {
  if (window.marked) {
    const html = marked.parse(text || "");
    el.innerHTML = html + (streaming ? '<span class="cursor">▍</span>' : "");
    el.querySelectorAll("pre code").forEach((block) => {
      if (window.hljs) hljs.highlightElement(block);
      const pre = block.parentElement;
      if (!pre.querySelector(".code-copy")) {
        const copyBtn = document.createElement("button");
        copyBtn.className = "code-copy";
        copyBtn.textContent = "复制";
        copyBtn.onclick = () => {
          navigator.clipboard.writeText(block.textContent).then(() => {
            copyBtn.textContent = "✓ 已复制";
            copyBtn.classList.add("copied");
            setTimeout(() => {
              copyBtn.textContent = "复制";
              copyBtn.classList.remove("copied");
            }, 1200);
          });
        };
        pre.appendChild(copyBtn);
      }
    });
    renderMathIn(el);
    if (!streaming) renderMermaidIn(el);
  } else {
    el.textContent = text;
  }
}

function renderMathIn(el) {
  if (!window.katex) return;
  el.querySelectorAll("pre code.language-math, code.language-math").forEach((block) => {
    const container = document.createElement("div");
    container.className = "katex-block";
    try {
      window.katex.render(block.textContent, container, { displayMode: true, throwOnError: false });
      block.parentElement.replaceWith(container);
    } catch (e) { /* keep raw */ }
  });
  el.innerHTML = el.innerHTML.replace(/\$\$([\s\S]+?)\$\$/g, (m, expr) => {
    try {
      return window.katex.renderToString(expr, { displayMode: true, throwOnError: false });
    } catch (e) { return m; }
  });
  el.innerHTML = el.innerHTML.replace(/(?<!\$)\$([^$\n]{1,80})\$/g, (m, expr) => {
    try {
      return window.katex.renderToString(expr, { displayMode: false, throwOnError: false });
    } catch (e) { return m; }
  });
}

async function renderMermaidIn(el) {
  if (!window.mermaid) return;
  const blocks = [...el.querySelectorAll("pre code.language-mermaid")];
  if (!blocks.length) return;
  for (const block of blocks) {
    const pre = block.parentElement;
    const container = document.createElement("div");
    container.className = "mermaid";
    container.textContent = block.textContent;
    pre.replaceWith(container);
  }
  try {
    await window.mermaid.run({ nodes: [...el.querySelectorAll(".mermaid")] });
  } catch (e) {
    el.querySelectorAll(".mermaid").forEach((n) => {
      n.innerHTML = `<pre>${escapeHtml(n.textContent)}</pre>`;
    });
  }
}

function renderReasoning(row, text) {
  let box = row.querySelector(".reasoning-box");
  if (!box) {
    box = document.createElement("div");
    box.className = "reasoning-box";
    row.querySelector(".msg-body").insertBefore(box, row.querySelector(".bubble"));
    const head = document.createElement("div");
    head.className = "reasoning-head";
    head.textContent = "💭 思考过程";
    head.onclick = () => {
      const body = box.querySelector(".reasoning-body");
      body.style.display = body.style.display === "none" ? "block" : "none";
    };
    box.appendChild(head);
    const body = document.createElement("div");
    body.className = "reasoning-body";
    box.appendChild(body);
  }
  box.querySelector(".reasoning-body").textContent = text;
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/* ---------- message edit / delete ---------- */
function editMessage(row, role, content) {
  const s = getActive();
  const idx = s.messages.findIndex((m) => m.role === role && m.content === content);
  if (idx === -1) return;
  const newText = prompt("编辑这条消息", content);
  if (newText === null) return;
  s.messages[idx] = { role, content: newText, time: Date.now() };
  if (role === "user" && s.messages[idx + 1]?.role === "assistant") {
    s.messages.splice(idx + 1, 1);
  }
  saveSessions();
  renderMessages();
  if (role === "user") toast("已更新并重新发送");
}

function deleteMessage(row, role, content) {
  const s = getActive();
  const idx = s.messages.findIndex((m) => m.role === role && m.content === content);
  if (idx === -1) return;
  s.messages.splice(idx, 1);
  saveSessions();
  renderMessages();
}

/* ---------- slash commands ---------- */
function handleCommand(text) {
  const cmd = text.toLowerCase().trim();
  switch (cmd) {
    case "/help":
      appendCommandReply([
        "/help - 显示此帮助",
        "/new - 新建会话",
        "/clear - 清空当前会话",
        "/export - 导出当前会话为 Markdown",
        "/theme - 切换主题",
        "/role - 显示当前角色",
        "/kb - 显示知识库状态",
      ]);
      return true;
    case "/new":
      createSession();
      input.focus();
      return true;
    case "/clear":
      clearSession();
      return true;
    case "/export":
      exportSession();
      return true;
    case "/theme": {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      themeWipe(window.innerWidth / 2, window.innerHeight / 2, next === "dark" ? "#0f0f11" : "#ffffff");
      applyTheme(next);
      return true;
    }
    case "/role":
      appendCommandReply(`当前角色：${state.roles[getActive().role]?.name || getActive().role}`);
      return true;
    case "/kb":
      appendCommandReply(state.kb.length
        ? "知识库文件：\n" + state.kb.map((f) => `- ${f.name}（${f.chunks.length}段，${f.enabled ? "启用" : "停用"}）`).join("\n")
        : "知识库为空，点击左侧「上传文件」导入 .txt/.md。");
      return true;
    case "/compress":
      compressNow();
      return true;
    case "/websearch":
      state.webSearchOn = !state.webSearchOn;
      searchToggle.classList.toggle("active", state.webSearchOn);
      updateSearchStyle();
      appendCommandReply(state.webSearchOn ? "已开启联网搜索 🌐" : "已关闭联网搜索");
      return true;
    default:
      return false;
  }
}

function appendCommandReply(text) {
  const s = getActive();
  s.messages.push({ role: "assistant", content: text, time: Date.now(), meta: "command" });
  saveSessions();
  renderMessages();
}

/* ---------- chat ---------- */
async function submit() {
  const text = input.value.trim();
  if (!text && !state.pendingFiles.length && !state.pendingImages.length) return;
  if (state.streaming) return;

  const content = text + pendingFilesContent();
  const cleanText = text || "[附件]";

  if (text.startsWith("/") && handleCommand(text)) {
    input.value = "";
    autoResize();
    return;
  }

  const s = getActive();
  const images = [...state.pendingImages];
  s.messages.push({ role: "user", content, time: Date.now() });
  if (s.title === "新会话") s.title = cleanText.slice(0, 20);
  sessionTitleEl.textContent = s.title;
  saveSessions();
  renderSessions();
  stickToBottom = true;
  appendMessageDom("user", content, false, Date.now(), false);
  input.value = "";
  state.pendingFiles = [];
  state.pendingImages = [];
  renderAttachChip();
  autoResize();
  welcomeEl.style.display = "none";
  closeMobileSidebar();

  await sendToLLM(s, images);
}

async function regenerateLast() {
  const s = getActive();
  const msgs = s.messages;
  if (!msgs.length || msgs[msgs.length - 1].role !== "assistant") return;
  msgs.pop();
  saveSessions();
  renderMessages();
  await sendToLLM(s, []);
}

async function sendToLLM(s, images) {
  if (state.streaming) return;
  state.streaming = true;
  document.body.classList.add("streaming");
  sendBtn.disabled = true;
  sendBtn.classList.add("sending");
  stopBtn.classList.remove("hidden");
  form.classList.add("streaming");
  statusRing.classList.remove("done");
  statusRing.classList.add("drawing");

  const row = appendMessageDom("assistant", "", false, Date.now(), true);
  const bubble = row.querySelector(".bubble");
  let full = "";
  const controller = new AbortController();
  state.abort = controller;

  const lastUserMsg = [...s.messages].reverse().find((m) => m.role === "user");
  const kbCtx = lastUserMsg ? kbContextFor(lastUserMsg.content) : "";
  const template = activeTemplate();
  const styleText = state.settings.style || "";
  const customPrompt = (state.settings.systemPrompt || "").trim() || null;
  const templatePrompt = [template.prompt, styleText].filter(Boolean).join("\n\n") || null;

  // 联网搜索
  let searchContext = "";
  if (state.webSearchOn && lastUserMsg) {
    setStatus(true, "联网搜索中…");
    try {
      const q = (lastUserMsg.content || "").slice(0, 100);
      const r = await fetch(`/api/search?q=${encodeURIComponent(q)}&max_results=5`);
      const data = await r.json();
      if (data.results && data.results.length) {
        searchContext = "\n\n=== 以下是网络搜索结果（可能与问题相关），请参考它们并在引用时标注来源 ===\n" +
          data.results.map((x, i) => `${i + 1}. [${x.title}](${x.url})\n${x.snippet || ""}`).join("\n");
      } else {
        searchContext = "\n\n（已尝试联网搜索，但未获取到可用结果）";
      }
    } catch (e) {
      searchContext = "";
    }
  }

  // 记忆压缩
  let summaryContext = "";
  if (s.messages.length >= 24 && s.summary) {
    summaryContext = "\n\n=== 较早对话摘要（已压缩以节省上下文） ===\n" + s.summary;
  }

  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: s.messages,
        base_url: state.settings.baseUrl || null,
        api_key: state.settings.apiKey || null,
        model: state.settings.model || null,
        role: s.role || state.settings.role || "general",
        system_prompt: customPrompt,
        template_prompt: templatePrompt,
        kb_context: kbCtx,
        search_context: searchContext,
        summary_context: summaryContext,
        images: images || [],
        temperature: parseFloat(state.settings.temperature) || 0.7,
        max_tokens: state.settings.maxTokens ? parseInt(state.settings.maxTokens) : null,
        top_p: state.settings.topP != null ? parseFloat(state.settings.topP) : 1,
        frequency_penalty: state.settings.frequencyPenalty != null ? parseFloat(state.settings.frequencyPenalty) : 0,
        presence_penalty: state.settings.presencePenalty != null ? parseFloat(state.settings.presencePenalty) : 0,
        stream_reasoning: !!state.settings.streamReasoning,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `HTTP ${res.status}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";
    let reasoning = "";

    let lastRenderTs = 0;
    const RENDER_THROTTLE = 60;
    const renderStream = () => {
      const now = Date.now();
      if (now - lastRenderTs < RENDER_THROTTLE) return;
      lastRenderTs = now;
      renderBubble(bubble, full, true);
      if (stickToBottom) messagesEl.scrollTop = messagesEl.scrollHeight;
    };

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split("\n\n");
      buffer = parts.pop();
      for (const line of parts) {
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (payload === "[DONE]") continue;
        const data = JSON.parse(payload);
        if (data.error) throw new Error(data.error);
        if (data.reasoning) {
          reasoning += data.reasoning;
          renderReasoning(row, reasoning);
        }
        if (data.delta) {
          full += data.delta;
          renderStream();
        }
      }
    }
  } catch (e) {
    if (e.name !== "AbortError") {
      bubble.classList.add("error");
      renderBubble(bubble, `⚠️ 请求失败：${e.message}`);
    }
  } finally {
    state.streaming = false;
    document.body.classList.remove("streaming");
    state.abort = null;
    sendBtn.disabled = false;
    sendBtn.classList.remove("sending");
    stopBtn.classList.add("hidden");
    form.classList.remove("streaming");
    statusRing.classList.remove("drawing");
    statusRing.classList.add("done");
    setTimeout(() => statusRing.classList.remove("done"), 1800);
    setStatus(true, state.webSearchOn ? "已连接（联网开启）" : "");
    if (full) {
      const msg = { role: "assistant", content: full, time: Date.now() };
      if (reasoning) msg.reasoning = reasoning;
      s.messages.push(msg);
      maybeCompress(s);
      saveSessions();
      renderMessages();
    } else {
      row.remove();
    }
    input.focus();
  }
}

/* ---------- memory compression ---------- */
async function maybeCompress(s) {
  // 当消息超过阈值且没有摘要时，压缩中间的历史
  if (s.summary) return;
  if (s.messages.length < 16) return;
  const tailCount = 6;
  const toCompress = s.messages.slice(0, Math.max(0, s.messages.length - tailCount));
  if (toCompress.length < 8) return;
  try {
    const res = await fetch("/api/summarize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: toCompress.map(({ role, content }) => ({ role, content })),
        base_url: state.settings.baseUrl || null,
        api_key: state.settings.apiKey || null,
        model: state.settings.model || null,
      }),
    });
    const data = await res.json();
    if (data.summary) {
      s.summary = data.summary;
      const keep = s.messages.slice(Math.max(0, s.messages.length - tailCount));
      s.messages = [{ role: "system", content: "(早前对话已压缩)" }, ...keep];
      toast("对话过长，已自动压缩早期记忆 ✓");
    }
  } catch (e) { /* 压缩失败不阻塞 */ }
}

async function compressNow() {
  const s = getActive();
  if (s.messages.length < 6) return toast("对话太短，无需压缩");
  setStatus(true, "正在压缩历史…");
  try {
    const res = await fetch("/api/summarize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: s.messages.slice(0, -2).map(({ role, content }) => ({ role, content })),
        base_url: state.settings.baseUrl || null,
        api_key: state.settings.apiKey || null,
        model: state.settings.model || null,
      }),
    });
    const data = await res.json();
    if (!data.summary) throw new Error("无摘要返回");
    s.summary = data.summary;
    s.messages = [{ role: "system", content: "(早前对话已压缩)" }, ...s.messages.slice(-4)];
    saveSessions();
    renderMessages();
    setStatus(true, state.webSearchOn ? "已连接（联网开启）" : "已连接");
    toast("已压缩历史记忆 ✓");
  } catch (e) {
    setStatus(true, "已连接");
    toast(`压缩失败：${e.message}`);
  }
}

stopBtn.addEventListener("click", () => { state.abort?.abort(); });

/* ---------- events ---------- */
form.addEventListener("submit", (e) => { e.preventDefault(); submit(); });
input.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); }
  autoResize();
});
function autoResize() {
  input.style.height = "auto";
  input.style.height = Math.min(input.scrollHeight, 150) + "px";
}

$("#newChatBtn").addEventListener("click", () => { createSession(); input.focus(); });
$("#clearSessionBtn").addEventListener("click", clearSession);
$("#exportBtn").addEventListener("click", exportSession);
$("#backupBtn").addEventListener("click", backupAll);
$("#restoreBtn").addEventListener("click", () => {
  const inp = document.createElement("input");
  inp.type = "file";
  inp.accept = "application/json,.json";
  inp.onchange = () => inp.files[0] && restoreAll(inp.files[0]);
  inp.click();
});

/* ---------- export HTML ---------- */
function exportHtml() {
  const s = getActive();
  if (!s.messages.length) return toast("当前会话没有消息");
  const theme = document.documentElement.dataset.theme === "dark";
  const parts = [`<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>${s.title}</title>`,
    `<style>body{font-family:'Segoe UI','Microsoft YaHei',sans-serif;max-width:900px;margin:0 auto;padding:24px;background:${theme ? "#0f172a" : "#fff"};color:${theme ? "#e2e8f0" : "#1b2b3d"};line-height:1.7}.msg{margin:16px 0;padding:14px 18px;border-radius:12px}.user{background:${theme ? "#1e293b" : "#eef4ff"}}.assistant{background:${theme ? "#1e3a5f" : "#f8fafc"}}pre{background:${theme ? "#0b1220" : "#f7f9fc"};padding:12px;border-radius:8px;overflow:auto}code{font-family:Consolas,monospace}</style></head><body>`];
  parts.push(`<h1>${s.title}</h1>`);
  parts.push(`<p><small>导出时间：${new Date().toLocaleString("zh-CN")} · 角色：${state.roles[s.role]?.name || s.role}</small></p>`);
  s.messages.forEach((m) => {
    const cls = m.role === "user" ? "user" : "assistant";
    parts.push(`<div class="msg ${cls}">${marked.parse(m.content || "")}</div>`);
  });
  parts.push("</body></html>");
  downloadText(`${s.title || "session"}.html`, parts.join("\n"), "text/html;charset=utf-8");
  toast("已导出 HTML");
}

/* ---------- message search within session ---------- */
function toggleMsgSearch() {
  const bar = $("#msgSearchBar");
  const hidden = bar.classList.contains("hidden");
  if (hidden) {
    bar.classList.remove("hidden");
    $("#msgSearchInput").focus();
  } else {
    bar.classList.add("hidden");
    clearMsgHighlight();
  }
}
function clearMsgHighlight() {
  document.querySelectorAll(".msg-search-hl").forEach((el) => {
    const txt = document.createTextNode(el.textContent || "");
    el.parentNode.replaceChild(txt, el);
  });
}

function highlightMessages(kw) {
  clearMsgHighlight();
  const lower = kw.toLowerCase();
  const walker = document.createTreeWalker(document.getElementById("messages"), NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  nodes.forEach((node) => {
    const text = node.nodeValue || "";
    if (!text.toLowerCase().includes(lower)) return;
    const frag = document.createDocumentFragment();
    let rest = text;
    while (rest.length) {
      const idx = rest.toLowerCase().indexOf(lower);
      if (idx === -1) { frag.appendChild(document.createTextNode(rest)); break; }
      if (idx > 0) frag.appendChild(document.createTextNode(rest.slice(0, idx)));
      const mark = document.createElement("span");
      mark.className = "msg-search-hl";
      mark.textContent = rest.slice(idx, idx + kw.length);
      frag.appendChild(mark);
      rest = rest.slice(idx + kw.length);
    }
    node.parentNode.replaceChild(frag, node);
  });
}
$("#msgSearchClose").addEventListener("click", () => {
  $("#msgSearchBar").classList.add("hidden");
  $("#msgSearchInput").value = "";
  clearMsgHighlight();
});
let msgSearchTimer = null;
$("#msgSearchInput").addEventListener("input", () => {
  clearTimeout(msgSearchTimer);
  msgSearchTimer = setTimeout(() => {
    const kw = $("#msgSearchInput").value.trim().toLowerCase();
    if (!kw) {
      clearMsgHighlight();
      $("#msgSearchCount").textContent = "";
      return;
    }
    highlightMessages(kw);
    const s = getActive();
    let count = 0;
    s.messages.forEach((m) => {
      if ((m.content || "").toLowerCase().includes(kw)) count++;
    });
    const cEl = $("#msgSearchCount");
    if (!cEl.querySelector(".stats-num")) cEl.innerHTML = `<span class="stats-num" data-num="0">0</span> 条匹配`;
    animateNumber(cEl.querySelector(".stats-num"), count, 300);
  }, 250);
});

/* ---------- shortcuts ---------- */
document.addEventListener("keydown", (e) => {
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === "n") { e.preventDefault(); createSession(); input.focus(); }
  else if (mod && e.shiftKey && e.key.toLowerCase() === "e") { e.preventDefault(); exportHtml(); }
  else if (mod && e.shiftKey && e.key.toLowerCase() === "f") { e.preventDefault(); toggleMsgSearch(); }
});

$("#settingsBtn").addEventListener("click", () => {
  $("#setBaseUrl").value = state.settings.baseUrl;
  $("#setApiKey").value = state.settings.apiKey;
  $("#setModel").value = state.settings.model;
  $("#setTemperature").value = state.settings.temperature;
  $("#setTopP").value = state.settings.topP != null ? state.settings.topP : 1;
  $("#setMaxTokens").value = state.settings.maxTokens || "";
  $("#setFreqPenalty").value = state.settings.frequencyPenalty != null ? state.settings.frequencyPenalty : 0;
  $("#setPresencePenalty").value = state.settings.presencePenalty != null ? state.settings.presencePenalty : 0;
  $("#setKbTopK").value = state.settings.kbTopK || 3;
  $("#setStreamReasoning").checked = !!state.settings.streamReasoning;
  $("#setStyle").value = state.settings.style || "";
  $("#setSystemPrompt").value = state.settings.systemPrompt;
  syncSliders();
  renderProviders();
  $("#settingsModal").classList.remove("hidden");
});
$("#providerSelect").addEventListener("change", (e) => {
  applyProvider(e.target.value);
});
$("#saveProviderBtn").addEventListener("click", () => {
  const name = prompt("为此接口配置命名，例如：DeepSeek 官方 / 公司网关");
  if (!name) return;
  const id = "p" + Date.now() + Math.random().toString(16).slice(2, 4);
  const p = {
    id,
    name,
    baseUrl: $("#setBaseUrl").value.trim(),
    apiKey: $("#setApiKey").value.trim(),
    model: $("#setModel").value.trim(),
  };
  if (!p.baseUrl && !p.apiKey && !p.model) return toast("配置为空，无法保存");
  state.providers.push(p);
  state.activeProviderId = id;
  safeSet(PROVIDERS_KEY + ".active", id);
  saveProviders();
  renderProviders();
  toast(`已保存配置「${name}」`);
});
$("#delProviderBtn").addEventListener("click", () => {
  const id = $("#providerSelect").value;
  if (!id || id === "manual") return toast("请选择要删除的配置");
  const p = state.providers.find((x) => x.id === id);
  if (!confirm(`删除配置「${p.name}」？`)) return;
  state.providers = state.providers.filter((x) => x.id !== id);
  if (state.activeProviderId === id) { state.activeProviderId = null; safeSet(PROVIDERS_KEY + ".active", ""); }
  saveProviders();
  renderProviders();
  toast("已删除配置");
});
$("#modalClose").addEventListener("click", () => $("#settingsModal").classList.add("hidden"));
$("#modalCancel").addEventListener("click", () => $("#settingsModal").classList.add("hidden"));
$("#modalSave").addEventListener("click", () => {
  state.settings.baseUrl = $("#setBaseUrl").value.trim();
  state.settings.apiKey = $("#setApiKey").value.trim();
  state.settings.model = $("#setModel").value.trim();
  state.settings.temperature = $("#setTemperature").value || 0.7;
  state.settings.topP = $("#setTopP").value || 1;
  state.settings.maxTokens = $("#setMaxTokens").value || null;
  state.settings.frequencyPenalty = $("#setFreqPenalty").value || 0;
  state.settings.presencePenalty = $("#setPresencePenalty").value || 0;
  state.settings.kbTopK = $("#setKbTopK").value || 3;
  state.settings.streamReasoning = $("#setStreamReasoning").checked;
  state.settings.style = $("#setStyle").value || "";
  state.settings.systemPrompt = $("#setSystemPrompt").value.trim();
  saveSettings();
  $("#settingsModal").classList.add("hidden");
  const hasKey = !!state.settings.apiKey;
  setStatus(hasKey, hasKey ? "已连接（浏览器配置）" : "将使用服务端配置");
  populateModelSelect();
  toast("设置已保存");
});

/* ---------- toast ---------- */
let toastTimer = null;
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add("hidden"), 2000);
}

/* ---------- model select ---------- */
function populateModelSelect() {
  const model = state.settings.model;
  modelSelect.innerHTML = "";
  const options = ["gpt-4o-mini", "deepseek-chat", "qwen-plus", "gpt-4o"];
  const known = options.includes(model) ? [] : [model];
  [...known, ...options].forEach((m) => {
    const opt = document.createElement("option");
    opt.value = m;
    opt.textContent = m;
    opt.selected = m === model;
    modelSelect.appendChild(opt);
  });
  modelSelect.value = model;
}
modelSelect.addEventListener("change", () => {
  state.settings.model = modelSelect.value;
  saveSettings();
});

/* ---------- 同频滑块 ---------- */
const SLIDERS = [
  ["#setTemperature", "#setTemperatureVal", (v) => Number(v).toFixed(1)],
  ["#setTopP", "#setTopPVal", (v) => Number(v).toFixed(2)],
  ["#setFreqPenalty", "#setFreqPenaltyVal", (v) => Number(v).toFixed(1)],
  ["#setPresencePenalty", "#setPresencePenaltyVal", (v) => Number(v).toFixed(1)],
];
function sliderFill(el) {
  const min = parseFloat(el.min) || 0;
  const max = parseFloat(el.max) || 1;
  const pct = ((parseFloat(el.value) - min) / (max - min)) * 100;
  el.style.setProperty("--fill", pct + "%");
}
function syncSliders() {
  SLIDERS.forEach(([id, vid, fmt]) => {
    const el = $(id), v = $(vid);
    if (!el || !v) return;
    sliderFill(el);
    v.textContent = fmt(el.value);
  });
}
function bindSliders() {
  SLIDERS.forEach(([id, vid, fmt]) => {
    const el = $(id), v = $(vid);
    if (!el || !v) return;
    el.addEventListener("input", () => {
      sliderFill(el);
      v.textContent = fmt(el.value);
    });
    el.addEventListener("change", () => {
      sliderFill(el);
      animateNumber(v, el.value, 320, fmt);
    });
  });
  syncSliders();
}

/* ---------- 停顿抽屉（自定义模板库） ---------- */
function openTemplateModal() {
  const m = $("#templateModal");
  m.classList.remove("closing");
  m.classList.remove("hidden");
  renderCustomTmplList();
}
function closeTemplateModal() {
  const m = $("#templateModal");
  if (m.classList.contains("hidden") || m.classList.contains("closing")) return;
  m.classList.add("closing");
  setTimeout(() => {
    m.classList.add("hidden");
    m.classList.remove("closing");
  }, 330);
}

/* ---------- init ---------- */
async function fetchSettings() {
  try {
    const res = await fetch("/api/settings");
    const data = await res.json();
    state.roles = data.roles || {};
    state.presetTopics = data.preset_topics || [];
    if (!state.settings.baseUrl) state.settings.baseUrl = data.base_url;
    if (!state.settings.model) state.settings.model = data.model;
    if (data.has_api_key) {
      setStatus(true, "服务端已配置 API Key");
    } else if (!state.settings.apiKey) {
      setStatus(false, "请配置 API Key");
    } else {
      setStatus(true, "已连接（浏览器配置）");
    }
    renderRoles(state.roles);
    renderPresetTopics(state.presetTopics);
    populateModelSelect();
  } catch (e) {
    setStatus(false, "无法获取服务端配置");
  }
}

initTheme();
loadSessions();
loadSettings();
loadProviders();
loadKb();
loadCustomTemplates();
renderKb();
renderTemplates();
bindSliders();
fetchSettings();
renderMessages();
input.focus();
loadLibs().then(() => renderMessages());
