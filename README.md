# 智驾辅助 Agent (Zhijia Agent)

面向智能驾驶（智驾）领域的 AI 辅助工具：Web 聊天界面 + 可配置的 OpenAI 兼容大模型接口。

## 功能

- 智驾领域专家级系统提示词：11 种角色模式（感知融合、规控、测试数据、功能安全、仿真、标定、域控硬件、数据标注、信息安全、E/E 架构等）
- 内置知识库：随项目发布的 8 篇智驾参考文档（感知、融合定位、规控、ISO 26262、SOTIF/ODD、测试数据、通信架构、法规安全），一键导入即可检索增强
- 丰富的提示词模板库：日志分析、代码评审、ODD 设计、SOTIF 危害分析、测试用例、故障定位、场景库设计、传感器选型、标定流程、需求分析、数据闭环、中英技术翻译、周报撰写等
- 简洁 Web 聊天界面，流式输出（SSE），Markdown / LaTeX / 代码高亮渲染，常用话题一键提问
- 接口配置灵活：服务端 `.env` 或浏览器端设置，兼容任意 OpenAI 兼容接口（DeepSeek、Qwen、vLLM、Ollama 等）
- 前端基于开源组件库 [animal-island-ui-tailwind](https://github.com/lifeodyssey/animal-island-ui-tailwind)（动物森友会风格）重构为 React 应用

## 快速开始

```bash
git clone <repo-url>
cd zhijia-agent

# 1. 安装后端依赖
pip install -r requirements.txt

# 2. 构建前端（如需二次开发；仓库已附带构建产物 dist/，可直接跳过）
cd frontend
npm install
npm run build
cd ..

# 3. 配置接口（可跳过，也可在浏览器端配置）
cp .env.example .env
# 编辑 .env 填入 LLM_BASE_URL / LLM_API_KEY / LLM_MODEL

# 4. 启动
python backend/run.py
```

Windows 用户也可直接双击 `run.bat` 一键启动。

打开浏览器访问 <http://127.0.0.1:8000> 即可使用。

若不想改 `.env`，可直接在页面左侧「⚙️ 接口与参数设置」里填入 Base URL / API Key / 模型，配置保存在浏览器本地。

### Docker 部署

```bash
docker build -t zhijia-agent .
docker run -p 8000:8000 --env-file .env zhijia-agent
```

## 项目结构

```
zhijia-agent/
├── backend/
│   ├── run.py            # 启动入口
│   └── app/
│       ├── main.py       # FastAPI 应用与路由
│       ├── config.py     # 环境变量配置
│       ├── llm.py        # OpenAI 兼容流式调用
│       ├── prompt.py     # 智驾系统提示词、角色模式与预设话题
│       └── kb.py         # 内置知识库加载
├── knowledge_base/       # 内置知识库文档（.md，可一键导入）
├── frontend/
│   ├── index.html        # Vite 入口
│   ├── src/              # React + TypeScript 源码（组件库 animal-island-ui-tailwind）
│   ├── package.json      # 前端依赖与构建脚本
│   └── dist/             # 构建产物（后端直接服务此目录）
├── requirements.txt
├── Dockerfile            # 容器化部署
└── .env.example
```

## 接口说明

### POST /api/chat

请求体：

```json
{
  "messages": [{ "role": "user", "content": "AEB 标定要点有哪些？" }],
  "base_url": "https://api.deepseek.com/v1",
  "api_key": "sk-xxx",
  "model": "deepseek-chat"
}
```

返回 `text/event-stream` 流式响应，每行 `data: {"delta": "..."}`，结束为 `data: [DONE]`。

### GET /api/settings

返回服务端默认配置（Base URL、模型、预设话题）与是否已配置 API Key。

### GET /api/health

健康检查，返回 `{"status": "ok"}`。

### GET /api/kb

返回内置知识库文档列表（名称 + 内容），供前端「导入内置知识库」使用。

## 安全提示

- API Key 支持在浏览器端配置并仅存于浏览器 `localStorage`，服务端 `.env` 中的 Key 不会返回给前端。
- 生产环境如需公网部署，建议自行加反向代理鉴权，当前默认仅监听本机。
