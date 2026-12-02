# StoryGuard

小说阅读与防剧透智能体的本地网页原型。

## 当前功能

- TXT / PDF 小说导入
- 章节目录与阅读进度
- 本地阅读进度保存
- 阅读字号与夜间模式
- 基于已读内容的提问演示
- DeepSeek 接口预留
- 后续可接入成员 B 的 FastAPI 和成员 A 的 AgentArts 工作流

## 本地启动

需要 Node.js 18 或更高版本。

```bash
npm start
```

然后打开 http://localhost:3000 。

## 团队分工

- 成员 A：AgentArts 智能体、工作流、提示词、工具联调
- 成员 B：小说解析、章节切分、RAG、防剧透算法、FastAPI
- 成员 C：阅读界面、进度管理、人物关系、测试报告

## 接口约定

当前页面通过 `POST /api/analyze` 发送：

```json
{ "message": "用户问题" }
```

后续可以把 `server.js` 中的演示逻辑替换为成员 B 的 FastAPI 地址，或替换为 AgentArts 工作流调用。

## 密钥安全

不要把 DeepSeek API 密钥写入前端、提交到 GitHub 或粘贴到聊天中。真实密钥应只配置在本机环境变量中。
