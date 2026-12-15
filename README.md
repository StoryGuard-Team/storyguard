# StoryGuard · 防剧透阅读器

**[下载 StoryGuard 免安装版 ZIP](https://github.com/StoryGuard-Team/storyguard/raw/refs/heads/feature/reader-integration/competition/StoryGuard-Portable.zip)**　解压后双击唯一的 `StoryGuard.html`，用新版 Edge 或 Chrome 打开。无需 Node、Python、密钥或本地服务器。拿到整个项目的用户直接打开根目录的同名文件即可。

1. 先试读内置的《雾中灯塔》，或把 TXT、带文本层的 PDF 拖入窗口。点击左上角书名切换书籍。
2. 点击段落旁的数字，或点“标记本章已读”。在其他地方读过前文时，可从目录跳章并明确确认“补记前几章已读”。只翻页不会自动确认。
3. 点击示例问题，或在“搜已读”查找关键词。点击引用定位原句，退回前文时，后面的答案和线索会隐藏。
4. 桌面上用 ← → 翻章，Ctrl + K 搜索，Esc 退出专注。点右上角问号可查看帮助。

免安装版使用浏览器本地规则摘录原文，适合字面匹配的问题，无法做通用推理。它和本机服务版、不同浏览器之间不会自动同步。更换设备、移动 HTML 文件或清理浏览器数据前，请在“我的书架 → 管理”中**导出进度**。在新位置导入同一份书籍，再恢复 JSON。备份不含书籍正文，请保留原文件。

![免安装版按段检索并定位已读原文](测试资料/2026-12-15/portable.png)

## 本地服务与参赛演示

**参赛演示**　[作品说明与实测](competition/README.md) · [AgentArts 导入与验收](agentarts/README.md)。Windows 已安装 Node.js 和 Python 3.9+ 时，解压后双击 `start-demo.cmd` 即可启动本机摘录版，随后打开 http://localhost:3000 。这个入口使用 Node 检索和 Python 规则，示例书与 TXT 无需下载依赖。完整演示视频使用下文的 FastAPI 版 `npm.cmd run start:agent`。

推荐 Node.js 22.13+。在仓库根目录运行以下命令，打开 [本地阅读器](http://localhost:3000)。

**Windows PowerShell** 请使用 `npm.cmd`。如果输入 `npm` 时提示“无法加载 npm.ps1”，使用下面的命令即可，无需修改执行策略。

```powershell
npm.cmd ci --omit=optional
npm.cmd start
```

**macOS / Linux** 使用以下命令。

```bash
npm ci --omit=optional
npm start
```

无需配置密钥。TXT、示例书和本地问答也可直接用 `npm start` 运行。PDF.js 从本机加载，扫描件需要先做文字识别。仅用于个人本机阅读。

### 一分钟验证

1. 打开《雾中灯塔》，标记第一章已读。提问“海水每小时退去多少米？”，此时没有对应证据。
2. 进入第二章，把“本章已读至”调到第 1 段，仍找不到答案。选到第 2 段再提问，可以看到“三米”的原文。点击引用定位句子。
3. 回看第一章，引用范围会自动缩回，上一条回答会清空。导入 [示例小说.txt](示例小说.txt)，新书从未读开始。用书名下拉框切回原书。
4. 目录默认隐藏未读章节的标题。调整已读位置会重设后续进度，单纯翻页不会。移动端可在目录、正文、阅读助手间切换。

浏览器用 IndexedDB 保存书籍，用 localStorage 保存进度和偏好。使用相同浏览器和网址才能恢复。清除站点数据会移除本地记录，请保留原始文件。单文件上限为 50 MB，每次提交已读原文上限为 12 MB、1 万章、10 万段，大部头请分卷导入。

## 使用 Python 检索

默认用 Node 检索，无须启动 Python。需要三方联调时，在仓库根目录使用以下 PowerShell 命令。前两行只需在首次安装或更新依赖时执行。

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r storyguard/backend/requirements.txt
npm.cmd run start:full
```

已装好依赖时，直接执行最后一行即可。联合启动会同时运行阅读器和 FastAPI，自动分配一个本机检索端口。看到 `StoryGuard · http://localhost:3000` 后，保留终端窗口，在浏览器打开该地址。按 Ctrl+C 一起停止。默认优先使用仓库根目录的 `.venv`，也可以用 `STORYGUARD_PYTHON` 指定解释器。

如果已有独立的 [FastAPI 服务](storyguard/backend/README.md)，可另开终端启动网页。

```powershell
$env:STORYGUARD_RETRIEVER = "fastapi"
npm.cmd start
```

独立服务的默认地址是 `127.0.0.1:8000`，通过 `FASTAPI_PORT` 可指定其他端口。Node 向 `/api/reader-evidence` 转交已读段落，逐条核实返回的章、段和原文。独立服务中断时返回 503。

## 参赛演示与智能体

云端准备见 [AgentArts 导入与验收](agentarts/README.md)，内含工作流 YML、两个 Python 节点、提示词、Skill 压缩包和四组样例。团队已于 2026-12-15 在 AgentArts 导入并部署工作流，使用 DeepSeekChat 试运行了已读证据和越界证据，并完成[阅读器到云端的实机端到端验证](competition/云端实机验收.md)。

安装上述 Python 和 Node 依赖后，运行 `npm.cmd run start:agent`。这个命令固定使用 FastAPI 检索和本机规则抽取，覆盖环境中的云模型选择。它会给出逐字答案或拒答，无需密钥。建议在新浏览器窗口使用全新站点数据演示。

1. 在第一章点击“隐藏未读”。点“只展开第 1 段”，再点“确认已读第 1 段”。前一个动作只改变屏幕，后一个动作才改变问答范围。
2. 读到第二章第 1 段，问“海水每小时退去多少米？”。展开第 2 段但暂不确认，再问也没有足够依据。
3. 确认第 2 段，重复提问，核对“三米”及出处。点“本次回答依据”检查提交段数，收藏线索并回看第一章。第二章的回答、收藏和人物应同时隐藏。

本机抽取适合文字吻合的数量和原句问题，不能处理通用推理。AgentArts 工作流中的模型步骤在团队云端配置。本机和工作流共用 `agentarts/prepare.py` 和 `agentarts/verify.py`。

## 可选模型

环境变量在启动 Node 的终端设置，服务不会自动读取 `.env`。示例见 [.env.example](.env.example)。密钥仅保存在服务端本机环境中。

| MODEL_PROVIDER | 前置条件 | 数据流 |
| --- | --- | --- |
| `evidence`（默认） | 无 | 只返回本机查到的原文 |
| `extractive` | Python 3.9+ | 从本机候选原文抽取答案，核对引用 |
| `deepseek` | `DEEPSEEK_API_KEY` | 将问题及最多三段匹配原文发给 DeepSeek |
| `agentarts` | `AGENTARTS_API_URL`、`HUAWEICLOUD_SDK_AK`、`HUAWEICLOUD_SDK_SK` | 通过 Python 签名调用部署好的 AgentArts 智能体 |

AgentArts 沿用队友的 IAM 调用方式。按[签名 SDK 说明](https://support.huaweicloud.com/api-agentarts/agentarts_07_0052.html)准备 `apig_sdk`，可放在 `.vendor/python/ApiGateway-python-sdk-2.0.7/`，通过 `STORYGUARD_PYTHON` 指定解释器。服务地址取自 AgentArts 调用页。`AGENTARTS_KIND` 默认为 `agent`，工作流请设为 `workflow`，`AGENTARTS_REGION` 默认为 `cn-southwest-2`。使用云配置时运行 `npm.cmd run start:full`。

启用云模型会把问题和命中的已读原文发往外部服务，可能产生费用。无匹配不调用模型。回答必须是引用中的连续原文，人物必须出现在对应句子里。无法核实的回答会被拒绝。引用可核对，仍需读者自行判断上下文。当前没有通用人物关系推断或跨设备同步。

## 验证与协作

安装 Node、Python 依赖后，运行 `npm run check`（Windows PowerShell 用 `npm.cmd run check`）可以一次检查 Python、Node、HTTP、离线验收页面、单文件版及三种服务端浏览器流程。单独运行 `npm.cmd run build:portable` 可从锁定版本的 PDF.js 和当前前端源码重新生成 `StoryGuard.html`。前端变更后应重建并运行 `npm.cmd run test:portable`。也可以逐项执行。

```powershell
npm.cmd test
npm.cmd run test:browser
$env:STORYGUARD_PYTHON = (Resolve-Path .\.venv\Scripts\python.exe).Path
npm.cmd run test:integration
& $env:STORYGUARD_PYTHON -m unittest discover -s test -v
Push-Location storyguard/backend
& $env:STORYGUARD_PYTHON -m unittest discover -s tests -v
Pop-Location
```

浏览器回归默认使用本机 Chrome，可通过 `STORYGUARD_BROWSER` 指定 Edge 或 Chrome 可执行文件。集成测试启动临时 FastAPI，使用随机端口，不需要启动开发服务器。自动测试不会访问真实云模型。

- [接口与架构](ARCHITECTURE.md) · [团队协作约定](CONTRIBUTING.md)
- [测试与联调记录](测试与联调记录.md) · [演示脚本](演示脚本.md)

公开仓库禁止提交真实密钥、个人信息、未授权小说或本机配置。
