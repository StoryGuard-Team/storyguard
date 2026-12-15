# StoryGuard

StoryGuard 是按阅读进度检索小说原文的防剧透阅读器。读者可导入 TXT 或 PDF、切换章节、提问，并点击证据返回原文。当前仓库的主页面以本地 Node 服务运行；华为 AgentArts 中另有同名智能体，已配置并发布 DeepSeekChat 模型服务。

## 快速运行

需要 Node.js 18 或更新版本。

```bash
npm start
```

打开 <http://localhost:3000>。默认运行**证据检索模式**，不需要密钥。它返回匹配的已读原文与位置，不自动判断人物动机或剧情结论。

如需本地 DeepSeek 回答，在终端设置 `MODEL_PROVIDER=deepseek` 和 `DEEPSEEK_API_KEY` 后启动。DeepSeek 只会收到检索出的已读片段；模型调用可能产生费用。不要把密钥写入仓库或网页。

## 已实现

- TXT/PDF 导入与章节切分。PDF 解析依赖浏览器从 CDN 加载 pdf.js。
- 阅读章节进度按书籍内容分别保存在浏览器本地。导入的全文不会持久保存，重新打开页面需再次导入。
- `/api/analyze` 在检索前按章节和可选段落上限过滤；没有匹配证据时明确说明无法确认。
- 问答结果展示原文证据，并可点击跳回章节段落。
- 演示书籍的人物列表只展示已读正文中出现的人名；导入书籍暂不做通用人物关系抽取。
- AgentArts 的 StoryGuard 智能体已使用 `DeepSeekChat`，版本 `v20261204102342` 已部署并发布 API。

## 接入 AgentArts

本地服务可用 `MODEL_PROVIDER=agentarts` 调用已部署的智能体。服务会先按阅读进度筛选原文，再将最多三处匹配片段和问题送给 AgentArts；证据不足时不会调用模型。此功能需要华为云官方 API 网关 Python 签名 SDK（`apig_sdk`）、Python，以及仅保存在本机环境变量中的 IAM AK/SK。请按[华为云 IAM 调用文档](https://support.huaweicloud.com/api-agentarts/agentarts_07_0052.html)安装 SDK 并配置凭据，不要将 AK/SK 写进仓库或发到聊天中。

Windows 上可在仓库目录运行 `powershell -ExecutionPolicy Bypass -File .\start-agentarts.ps1`。脚本已填入当前发布的 AgentArts API 地址；若本机 `Downloads/credentials (1).csv` 存在，会读取其中的 IAM AK/SK，否则在终端隐蔽输入。密钥不会写进仓库。当前实例采用 IAM 入站认证，不能直接使用 DeepSeek API Key 作为调用凭据。首次运行前须确保 Python 可用，并将官方签名 SDK 放在 `.vendor/python/ApiGateway-python-sdk-2.0.7/`；模型调用可能产生费用。

当前尚未提供可由 AgentArts 访问且具备身份验证的阅读检索服务，因此 AgentArts 内的插件/工作流还不能反向调用本地电脑；现阶段是阅读器调用 AgentArts。成员 A 的配置记录、提示词、工具契约和验证清单见 [AGENTARTS.md](AGENTARTS.md)。模型输出仍需进一步做逐条事实核验，不能把提示词约束视为防剧透的绝对保证。

## Current reader API

The browser first opens `/` to receive a local session cookie, then registers a book with `POST /api/book` using `{ "chapters": [{ "title": "Chapter 1", "text": "..." }] }`. The response contains `bookId` and the server-side reading limit. `POST /api/progress` accepts `{ "bookId": "...", "chapter": 2 }` and advances at most one chapter at a time. `POST /api/analyze` accepts only `{ "bookId": "...", "message": "..." }`; supplied chapters or reading limits are ignored. Session and book state live in server memory and disappear when the server restarts.

The service binds to localhost only. Its session cookie is not a multi-user identity system; a reader can still advance their own progress by calling the progress endpoint. Do not expose this prototype directly to the public internet. The retrieval filter is conservative and can reject valid questions. Model output is displayed only as an exact quote from a selected read passage with a valid citation; other model output falls back to an insufficient-evidence message. This checks the quote, not whether the passage semantically answers the question.

## 结构与协作

- 根目录 `app.js`、`analysis.js`、`server.js` 是当前可运行的阅读器主线。
- `storyguard/backend/` 是成员 B 的独立 FastAPI 原型，已有段落权限过滤与测试，尚未接入主页。
- `docs/` 与根目录原有文档记录团队分工和早期方案。

运行 `npm test` 检查阅读进度与证据边界。当前本地 Node 服务已在进程内保存阅读进度，重启后会丢失；后续任务包括：AgentArts 工具调用具备身份验证的已读检索服务、持久化阅读进度、真实人物关系、完整实验数据和部署联调。
