# StoryGuard

小说阅读与章级防剧透问答原型。阅读器在浏览器中保存书籍和阅读进度。读者按章节顺序主动标记已读，提问范围取当前章节和已确认读完章节中的较小值。切换书籍或章节会清除之前的答案。

## 本次改动

- 支持导入与切换书籍，分别保存每本书的阅读位置和已读章节。目录跳转与翻页都会保存位置，已读章节需要按顺序确认。
- 展示当前允许回答的章节范围。切书、切章或更新进度时清除旧结果，并取消过期请求，避免旧答案出现在新阅读状态中。
- 提问连接服务端 `/api/analyze`，展示等待、证据不足和服务错误。服务只向模型发送允许范围内的正文，并校验返回的引用与人物原文。
- 展示有原文依据的人物，点击引用可跳转并高亮对应正文。调整字号、夜间模式和小屏导入入口。
- 新增 API 和浏览器回归测试、示例小说、测试与联调记录以及演示脚本。

## 团队分工

- 成员 A 负责 AgentArts 智能体、工作流、提示词和工具联调。
- 成员 B 负责小说解析、章节切分、RAG、防剧透算法和 FastAPI。
- 成员 C 负责阅读界面、进度管理、人物关系和测试报告。

## 启动

需要 Node.js 18 或更高版本。在 PowerShell 中进入项目目录，先配置当前终端的环境变量，再启动服务：

```powershell
$env:DEEPSEEK_API_KEY = '你的密钥'
node server.js
```

打开 http://localhost:3000 。密钥只放在服务端环境变量中，不要提交到 Git 或输入网页。配置密钥后，问题和允许引用的小说原文会发送给 DeepSeek。未配置密钥时，问答会明确提示服务不可用。`.env.example` 是变量名称示例，本程序不会自动读取 `.env` 文件。

导入 TXT 或含文本层的 PDF 后，可在书籍下拉框中切换。书籍内容存储在当前浏览器，存储空间因浏览器而异。PDF 解析组件从 CDN 加载，需要联网。扫描件暂不支持 OCR。人物列表在提问后从服务响应中展示可核对的原句。

## 问答接口

`POST /api/analyze` 的当前约定：

```json
{"bookId":"book-id","throughChapter":1,"message":"用户问题","chapters":[{"title":"第一章","text":"已允许引用的正文"}]}
```

`chapters` 只包含第 1 章到 `throughChapter` 的正文，章节编号从 1 开始。`throughChapter` 为 0 时传入空数组。成功响应包含 `status`（`answered` 或 `insufficient`）、`answer`、`citations` 和 `people`。引用项含 `chapter` 与 `quote`，人物项另含 `name` 和 `description`。服务端校验引用是否逐字存在于允许的章节。模型回答仍需要人工检查是否确实由原文支持。

该接口是当前工作副本的联调提案，尚待 A、B 确认并与 AgentArts、FastAPI 联调。当前使用 DeepSeek 服务端直连，阅读器不会自行连接 A、B 的服务。

## 验证

`node --test tests/api.test.js` 运行 API 回归。`tests/browser.test.js` 需要 Playwright 和 Chromium 浏览器，并通过 `STORYGUARD_BROWSER` 指定浏览器可执行文件。测试替身模拟模型输出，不代表真实模型联调通过。详细记录见 `测试与联调记录.md`。
