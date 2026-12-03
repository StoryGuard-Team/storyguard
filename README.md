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
- AgentArts 的 StoryGuard 智能体已切换到已发布的 `DeepSeekChat`，并通过预览测试；新版本尚未部署到实例。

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
- `storyguard/backend/` 是成员 B 的独立 FastAPI 原型，已有段落权限过滤与测试，尚未接入主页。
- `docs/` 与根目录原有文档记录团队分工和早期方案。

运行 `npm test` 检查阅读进度与证据边界。后续任务包括：AgentArts 工具调用已读检索服务、服务端保存阅读进度、真实人物关系、完整实验数据和部署联调。
