# StoryGuard

StoryGuard 是按阅读进度检索小说原文的防剧透阅读器。读者可导入 TXT 或 PDF、切换章节、提问，并点击证据返回原文。当前仓库的主页面以本地 Node 服务运行；华为 AgentArts 中另有同名智能体，已配置并发布 DeepSeekChat 模型服务。

## 快速运行

推荐 Node.js 22.13+。依赖安装后可以离线解析带文本层的 PDF。

```bash
npm ci --omit=optional
npm start
```

打开 <http://localhost:3000>。默认运行**证据检索模式**，不需要密钥。它返回匹配的已读原文与位置，不自动判断人物动机或剧情结论。

如需本地 DeepSeek 回答，在终端设置 `MODEL_PROVIDER=deepseek` 和 `DEEPSEEK_API_KEY` 后启动。DeepSeek 只会收到检索出的已读片段；模型调用可能产生费用。不要把密钥写入仓库或网页。

## 已实现

- TXT/PDF 导入与章节切分。PDF.js 从本机加载。
- 阅读章节进度按书籍内容分别保存在浏览器本地。导入的全文不会持久保存，重新打开页面需再次导入。
- `/api/analyze` 在检索前按章节和可选段落上限过滤；没有匹配证据时明确说明无法确认。
- 问答结果展示原文证据，并可点击跳回章节段落。
- 演示书籍的人物列表只展示已读正文中出现的人名；导入书籍暂不做通用人物关系抽取。
- AgentArts 的 StoryGuard 智能体已使用 `DeepSeekChat`，版本 `v20261204102342` 已部署并发布 API。

## 使用 FastAPI 检索

默认由 Node 本机检索。也可以按 [FastAPI 说明](storyguard/backend/README.md) 在端口 8000 启动 Python 服务，然后在根目录用 PowerShell 启动网页。

```powershell
$env:STORYGUARD_RETRIEVER = "fastapi"
npm start
```

Node 先裁剪已读段落，再向 FastAPI 的 `/api/reader-evidence` 发送问题和允许的原文。返回片段必须与章、段、正文逐一相符。服务不可用时返回 503。两种检索方式都支持本机原文模式和可选模型。模型只能摘录已核对的原句，无法核实时返回错误。

`npm test` 运行 Node 测试。`npm run test:integration` 启动临时 FastAPI 并通过 HTTP 测试，使用已安装依赖的 Python，或设置 `STORYGUARD_PYTHON`。

## 接入 AgentArts

本地服务可用 `MODEL_PROVIDER=agentarts` 调用已部署的智能体。服务会先按阅读进度筛选原文，再将最多三处匹配片段和问题送给 AgentArts；证据不足时不会调用模型。此功能需要华为云官方 API 网关 Python 签名 SDK（`apig_sdk`）、Python，以及仅保存在本机环境变量中的 IAM AK/SK。请按[华为云 IAM 调用文档](https://support.huaweicloud.com/api-agentarts/agentarts_07_0052.html)安装 SDK 并配置凭据，不要将 AK/SK 写进仓库或发到聊天中。

在启动本地服务的终端设置 `MODEL_PROVIDER=agentarts`、`AGENTARTS_API_URL`、`HUAWEICLOUD_SDK_AK`、`HUAWEICLOUD_SDK_SK`，并确保 Python 能导入 `apig_sdk`。签名 SDK 可以放在 `.vendor/python/ApiGateway-python-sdk-2.0.7/`。`AGENTARTS_API_URL` 填 AgentArts「渠道管理 → 查看API」中的调用路径。该实例采用 IAM 入站认证，不能直接使用 DeepSeek API Key 作为调用凭据。模型调用可能产生费用。

当前尚未提供可公开访问的阅读检索服务，因此 AgentArts 内的插件/工作流还不能反向调用本地电脑；现阶段是阅读器调用 AgentArts。模型输出仍需进一步做逐条事实核验，不能把提示词约束视为防剧透的绝对保证。

## 接口

`POST /api/analyze`

```json
{
  "message": "林舟见过钥匙吗？",
  "max_read_chapter": 1,
  "max_read_paragraph": 2,
  "chapters": [
    { "title": "第一章", "text": "林舟看见姐姐把钥匙放进抽屉。" },
    { "title": "第二章", "text": "陈雨拿走了钥匙。" }
  ]
}
```

接口返回 `answer`、`evidence`、`status` 和 `mode`。`evidence` 中包含 `chapter`、`paragraph`、`title` 和 `text`。服务端始终先过滤阅读进度，再把片段交给模型。浏览器提交的进度仍由用户控制，因此此版本适合个人阅读与演示；多人账户的进度校验需要服务端持久化。

## 结构与协作

- 根目录 `app.js`、`analysis.js`、`server.js` 是当前可运行的阅读器主线。
- `storyguard/backend/` 是成员 B 的 FastAPI 检索服务。
- `docs/` 与根目录原有文档记录团队分工和早期方案。

运行 `npm test` 检查阅读进度与证据边界。后续任务包括：AgentArts 工具调用已读检索服务、服务端保存阅读进度、真实人物关系、完整实验数据和部署联调。
