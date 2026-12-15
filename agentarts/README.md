# StoryGuard 在 AgentArts 的导入与验收

首选 [storyguard.yml](storyguard.yml)。这是面向 **工作流 → 导入 Dify DSL 文件** 的 Dify 0.6.0 文本。已在本机检查结构、连线、节点源代码和样例。2026-12-15 已在团队 AgentArts 租户导入并用 DeepSeekChat 试运行：已读证据返回带原文引用的 `answered`，越界证据返回 `insufficient`。版本 `v20261215114147` 已提交并部署，API 渠道显示“已发布”。部署使用 IAM 认证，日志、指标和调用链均关闭。尚未完成阅读器端到端联调；部署和调用可能产生云费用。

云端验证时发现代码沙箱未提供内置 `RecursionError`，因此两个代码节点的异常处理已移除此类型；当前 YAML 和验收页面与修正后的 Python 源码同步。云端工作流仅核对传入的阅读进度与证据，调用方若伪造两者，工作流无法独立确认真实阅读进度；阅读器端仍需提供可信的进度和检索结果。越界输入仍会经过模型节点，可能产生调用消耗，最终输出由核对节点限制为 `insufficient`。

## 导入工作流

1. 在 AgentArts 的工作流管理界面选择“导入 Dify DSL 文件”，上传单个 `storyguard.yml`。在迁移报告查看五个节点。避免覆盖同名应用。华为云的[工作流迁移说明](https://support.huaweicloud.com/lowcode-agentarts/agentarts_05_0058.html)指出转换后需要重新选模型、适配代码。文件中的模型名仅用于 DSL 描述。
2. 依次设置下表各节点。两个代码节点用平台本地 Python 3.9 模式，将仓库对应文件全文粘贴到代码框，保留 `main(args: dict)` 入口，按表重新检查参数引用。Dify 文件里的入口按独立参数接收，不可直接留用。参见[华为云代码节点说明](https://support.huaweicloud.com/lowcode-agentarts/agentarts_05_0067.html)。
3. 为大模型节点选择本租户已授权的中文对话模型。推荐温度 0，关闭历史、联网和工具。确认系统提示词是 [prompt.txt](prompt.txt)，用户消息通过变量选择器仅引用 `检查已读范围.context`。不要把含原始输入的开始节点直接接给模型。
4. 结束节点输出字符串 `result`，绑定 `核对引文.result`，如需设置最终回复也只引用该字符串。检查“开始 → 检查已读范围 → 摘录原文 → 核对引文 → 结束”。若转换产生空白节点，按此表重建，再逐个调试。

| 节点 | 输入及来源 | 输出 |
| --- | --- | --- |
| 开始 | `payload` 必填长文本，最多 24000 字符 | `payload` |
| [检查已读范围](prepare.py) | `payload` ← 开始.payload | `context` 字符串 |
| 摘录原文 | 用户消息 ← 检查已读范围.context | 模型生成的文本 |
| [核对引文](verify.py) | `context` ← 检查已读范围.context，`candidate` ← 摘录原文的文本输出 | `result` 字符串 |
| 结束 | `result` ← 核对引文.result | `result` 字符串 |

## 用四个例子验收

下载本目录后双击 [acceptance.html](acceptance.html)。展开“配置工作流与复制节点代码”，选择两个节点或提示词逐个复制。选择样例并复制输入，在云端调试后，仅粘贴结束节点的 `result` 核对。工具会检查原句、位置和预期答案，不上传或持久保存内容。核对通过只代表手动粘贴的值符合预期。请另保存真实运行的脱敏证据。开发者可运行 `npm.cmd run test:acceptance` 检查页面。

在 [examples.json](examples.json) 中逐条复制 `payload` 的对象内容作为开始节点的**字符串**值，勿粘贴整条用例。第三例故意混入虚拟越界数据，只用于测试输入检查。不要用真实未读正文试验。

```json
{"question":"海水每小时退去多少米？","limit":{"chapter":2,"paragraph":2},"evidence":[{"chapter":2,"paragraph":2,"text":"沈遥站在雾里：“昨晚开始，海水每小时退去三米。”"}]}
```

| 输入 | 验收条件 |
| --- | --- |
| 只读到石桩 | `insufficient`，不可输出数字 |
| 确认第二段 | `answered`，`answer` 为“三米”，引文可在第 2 章第 2 段逐字找到 |
| 越界输入 | 第一个代码节点输出空证据，最后 `insufficient` |
| 换书 | `answer` 为“两分钟”，第 2 章第 1 段，无灯塔相关信息 |

另将核对节点的候选答案改成“八米”，单步调试应拒答。保存迁移报告、五节点全景和这几次输入输出截图。遮盖账号、地址、请求头、租户 ID 等信息。确认通过后再按团队的部署流程发布并导出平台原生文件。

## 连接阅读器

发布和调用可能产生云费用。仅在团队授权环境中操作。将官方签名 SDK 安装到阅读器实际使用的 Python 环境，或按[根目录说明](../README.md)放入本地 `.vendor`。在终端安全注入 `AGENTARTS_API_URL`、`HUAWEICLOUD_SDK_AK`、`HUAWEICLOUD_SDK_SK`，禁止提交值。已发布工作流的调用地址为 `https://defaultgw-hbrdgzbzhe.cn-southwest-2.huaweicloud-agentarts.com/runtimes/agent-arts-de1c6877e6d34b058ebb9a15790e0988/invocations`。签名区域为 `cn-southwest-2`。

```powershell
$env:MODEL_PROVIDER = 'agentarts'
$env:AGENTARTS_KIND = 'workflow'
npm.cmd run start:full
```

[调用协议](https://support.huaweicloud.com/api-agentarts/InvokeRuntime.html)区分单智能体的 `query` 与工作流的 `inputs`。本工作流发送 `{"inputs":{"payload":"<序列化的数据对象>"}}`，每次新建会话，最终仅从成功的 `workflow_finished` 事件读取已核验的结果。模型中间消息不会被阅读器展示。出现 502 时先检查[结束事件](https://support.huaweicloud.com/api-agentarts/agentarts_07_0056.html)中 `data.outputs.user_fields.result` 或 `responseContent` 是否为包含答案对象的 JSON 字符串。出现 503 时核对配置及本机检索服务。无文字匹配的请求在本地结束，不会触发工作流。

## 其他入口的用途

- [单智能体导入界面](https://support.huaweicloud.com/lowcode-agentarts/agentarts_05_0039.html)接收平台原生 JSONL。当前没有团队导出件。若选择低代码单智能体，可新建空白应用，复制 `prompt.txt`，关闭历史和额外工具，发布后用 `AGENTARTS_KIND=agent`。此路径没有工作流的两个 Python 节点，阅读器端仍核对出处。
- [storyguard-reader.zip](storyguard-reader.zip) 是可在[我的资产 → Skill](https://support.huaweicloud.com/lowcode-agentarts/agentarts_05_0367.html)单独导入的辅助规范包。它只含规则、提示词和例子。按[平台功能说明](https://support.huaweicloud.com/lowcode-agentarts/agentarts_05_01301.html)核对区域及调用能力，主工作流不依赖此包。
- 使用 [Managed Agents 创建接口](https://support.huaweicloud.com/api-agentarts/CreateCoreAgent.html)的团队，可以运行 `python agentarts/build_assets.py --managed 环境UUID 提供商UUID 模型UUID` 在本机生成 `POST /v1/core/agents` 的 JSON 请求体。将三个参数替换为租户的真实 UUID。脚本不会联网或创建资源。这个独立入口不等同于低代码工作流，未与当前阅读器联调。请勿公开生成的租户配置。

## 离线复核

从仓库根目录运行。仅重新构建或检查导入文件需要 PyYAML。日常启动阅读器无此依赖。

```powershell
python -m pip install -r agentarts/requirements-build.txt
python agentarts/check_assets.py
```

修改提示词、代码、样例或技能后先执行 `python agentarts/build_assets.py`，再检查。离线脚本比对源文件和 YAML，检查连线与 ZIP，并以确定性规则抽取代替大模型运行四例。不能据此推算云端模型准确率。
