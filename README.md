# StoryGuard

StoryGuard 是一个面向小说阅读的防剧透助手原型。读者可以导入 TXT 或 PDF 小说，在章节阅读界面中管理进度，并基于已读内容提问。

当前版本是本地网页原型，模型接口暂时预留为 DeepSeek；后续可以接入成员 B 的 FastAPI/RAG 服务，以及成员 A 的 AgentArts 工作流。

## 当前功能

- 导入 TXT 与 PDF 小说
- 自动生成章节目录
- 章节切换与本地阅读进度保存
- 字号调节、夜间模式与阅读界面布局
- 仅基于当前已读内容的提问演示
- DeepSeek、FastAPI、AgentArts 接口预留

## 项目结构

```text
storyguard/
├─ index.html       # 阅读界面
├─ styles.css       # 页面样式与主题
├─ app.js           # 文件导入、章节、进度和交互逻辑
├─ server.js        # 本地静态服务器与 /api/analyze 演示接口
├─ package.json     # 启动脚本
├─ .env.example     # 环境变量模板，不含真实密钥
├─ .gitignore       # 本地配置和依赖忽略规则
├─ docs/
│  ├─ ARCHITECTURE.md   # 模块边界与后续接入方案
│  └─ CONTRIBUTING.md   # 团队协作约定
└─ README.md
```

## 本地运行

需要 Node.js 18 或更高版本。

```bash
npm start
```

然后打开 <http://localhost:3000>。

## 环境变量

如果需要接入 DeepSeek，请复制 `.env.example` 为本地 `.env`，或在系统环境变量中配置：

```text
DEEPSEEK_API_KEY=你的本地密钥
PORT=3000
```

当前原型不会把密钥发送到前端。真实密钥只能保存在本机环境或 GitHub Actions Secrets 中，禁止提交到仓库、截图或粘贴到聊天中。

## 接口约定

前端通过以下接口向本地服务提问：

```http
POST /api/analyze
Content-Type: application/json
```

请求体：

```json
{ "message": "用户问题" }
```

目前 `server.js` 提供演示回答。后续可以将其替换为成员 B 的 FastAPI 地址，或改为调用 AgentArts 工作流。

## 团队分工

- 成员 A：AgentArts 智能体、工作流、提示词、工具与接口联调
- 成员 B：小说解析、章节切分、RAG、阅读进度约束、防剧透算法、FastAPI
- 成员 C：阅读界面、进度管理、人物关系展示、测试数据与实验报告

详细协作流程和架构边界见 [`docs/CONTRIBUTING.md`](docs/CONTRIBUTING.md) 与 [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)。

## 安全提醒

本仓库是公开仓库。不要提交真实 API 密钥、个人隐私、未授权的小说全文或其他敏感资料。发现密钥泄露时，应立即在服务商后台撤销并重新生成。
