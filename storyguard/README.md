# StoryGuard

小说阅读与防剧透智能体的本地网页原型。

## 当前功能

- TXT / PDF 小说导入
- 章节目录与阅读进度
- 本地阅读进度保存
- 阅读字号与夜间模式
- 基于当前书籍和段落进度的已读原文检索
- DeepSeek 接口预留
- FastAPI 阅读服务，AgentArts 工作流预留

## 本地启动

需要 Node.js 18 或更高版本，以及 Python（联调使用 3.14）。在仓库根目录打开两个终端。

第一个终端启动阅读服务。Windows PowerShell 命令如下。

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
.\.venv\Scripts\python -m uvicorn main:app --host 127.0.0.1 --port 8000
```

第二个终端在仓库根目录启动网页。

```bash
npm start
```

然后打开 http://localhost:3000 。

## 团队分工

- 成员 A：AgentArts 智能体、工作流、提示词、工具联调
- 成员 B：小说解析、章节切分、RAG、防剧透算法、FastAPI
- 成员 C：阅读界面、进度管理、人物关系、测试报告

## 接口约定

页面通过 Node 同源转发到 FastAPI 的 `POST /api/reader-evidence`。在“本章已读至”中选择段落；切章时从第 1 段开始。只发送之前各章以及当前章截至所选段落的正文。后端复核章、段位置，在可见原文中按提问用词匹配度选取至多三段，缺少匹配时展示最近读到的段落。每条都标明出处。

```json
{"message":"钥匙在哪里","chapter":1,"paragraph":1,"passages":[{"chapter":1,"paragraph":1,"text":"钥匙在窗台。"}]}
```

阅读请求只访问本机服务。原有 `POST /api/analyze` 仍供独立的场景演示调用。Python V0.1 示例保留 `GET /allowed-content` 和 `GET /health`，示例接口的 1 至 6 章限制仅用于内置的五条测试数据。

在 `backend` 目录运行 `.\.venv\Scripts\python -m unittest discover -s tests -v` 可复查进度规则。

## 密钥安全

不要把 DeepSeek API 密钥写入前端、提交到 GitHub 或粘贴到聊天中。真实密钥应只配置在本机环境变量中。
