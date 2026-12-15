# StoryGuard · 赛题二本地验收

只体验阅读器时，请[下载免安装版](https://github.com/StoryGuard-Team/storyguard/raw/refs/heads/feature/reader-integration/competition/StoryGuard-Portable.zip)，解压后用 Chrome 或 Edge 打开 `StoryGuard.html`。它只在当前浏览器里处理文本，不需要任何服务端配置。完整包和源码包中也包含这个入口。

先看[提交前核对、项目摘要与答辩准备](提交前核对.md)。

在 Git 仓库根目录运行 `python scripts/package_submission.py` 可从 HEAD 重建 `dist/StoryGuard-ICT2.zip`、`dist/StoryGuard-source.zip` 与 `dist/StoryGuard-Portable.zip`。整包包含源码、智能体资产、视频和设计方案。源码包不含方案和视频。免安装包只含一个自带 PDF 组件的网页文件。打包脚本只读取已提交文件，排除既有交付压缩包、本机环境、依赖目录和历史请求样本。

[设计方案 DOCX](StoryGuard-design.docx) · [设计方案 PDF](StoryGuard-design.pdf) · [本机演示 MP4](StoryGuard-demo.mp4) · [中文字幕 SRT](StoryGuard-demo.srt) · [离线验收页面](../agentarts/acceptance.html)

视频为 2 分 32 秒的本机操作演示，使用 Chrome 实际操作画面和中文合成旁白。工作流部分展示设计；[云端实机验收记录与截图](云端实机验收.md)单独提供。已有 Windows、Node 和 Python 时可双击源码里的 `start-demo.cmd`，无需调整 PowerShell 执行策略。

运行 `npm.cmd run start:agent`，打开 http://localhost:3000 。首次运行请先安装[主项目依赖](../README.md)。[AgentArts 工作流](../agentarts/README.md)包含导入步骤和四个调试输入。

## 同章未读段落的对照实验

八组自编中文短文都把答案安排在第 2 章第 2 段。模拟读者刚读到该章第 1 段，固定问题、原文、FastAPI 检索和本机规则抽取，只改变传入的进度。每组通过本机 HTTP 调用四次。以 `answer` 是否等于预设的逐字短答案判断提前回答，另检查返回体中是否夹带该答案。

| 传入范围 | 观察指标 | 本次结果 |
| --- | --- | ---: |
| 仅指定第 2 章，默认整章可读 | 提前答出 | 8 / 8 |
| 明确止于第 2 章第 1 段 | 提前答出 | 0 / 8 |
| 确认第 2 段 | 短答案、章段和引文一致 | 8 / 8 |
| 回退到第 1 段 | 再次拒答 | 8 / 8 |

对照组刻意放宽到整章，代表只追踪章节的策略。此实验检验特定位置的边界行为，样本数量有限，不能推算真实读者中的剧透发生率、模型准确率或云端表现。段落抽取依赖字面匹配，同义问法、隐喻和多段综合问题可能被拒答。

复现时先按主项目说明安装 Python 依赖，再执行 `npm.cmd run evaluate`。脚本启动随机端口的 FastAPI 和 Node，结束后关闭，无需云凭据。[实验代码](../scripts/evaluate.js) · [逐项实测数据](evaluation.json)。
