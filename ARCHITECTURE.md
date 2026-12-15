# StoryGuard 阅读进度与问答接口

## 单文件入口

`scripts/build-portable.js` 将阅读器界面、`reader.js`、`library.js`、`reader-tools.js` 和 `offline-answer.js` 与锁定的 PDF.js 及许可证打入 `StoryGuard.html`。PDF 模块只在导入 PDF 时在本机解压。单文件页面不请求 `/api/config` 或 `/api/analyze`，其内容安全策略禁止网络连接。`OfflineAnswer.analyze` 对已裁剪的输入复查范围、匹配原句、检查不确定或相互冲突的数量，再由页面复查引文。规则摘录不代替真实语义模型。

“搜已读”在浏览器内遍历已确认的原文，每次显示至多 20 段。翻页、换书、撤回和恢复会清除旧的搜索结果及待执行的检索。补记前文需要单独确认，仅扩展到前一章末尾。进度备份用内容摘要核对书籍，只保存章段坐标、阅读位置与线索位置，恢复前要求用户确认。

## 一次提问经过哪些模块

```text
浏览器
  library.js   导入 TXT、PDF，按内容摘要识别书籍，保存书架和偏好
  reader.js    分章、分段、计算连续已读位置、裁剪待发送正文
  app.js       展示阅读器、取消旧请求、复核引用、定位段落
      │
      │ POST /api/analyze
      ▼
Node（server.js）
  analysis.js  独立校验输入和进度，只生成允许的段落
  providers.js
      ├─ local     本机词项匹配
      ├─ fastapi   POST /api/reader-evidence → 核对返回的段落
      └─ 有匹配后可选用本机规则、DeepSeek 或 AgentArts 摘录答案
      │
      ▼
原文引用、已核验人物或证据不足
```

成员 A 维护模型与 AgentArts 接入，成员 B 维护检索、FastAPI 和阅读边界，成员 C 维护阅读界面、书架和浏览器回归。跨模块改动需同步验证接口。

## 已读边界

- `current` 是从 0 开始的本地章节下标，`readThrough` 是从第一章起连续读完的章数，`partial` 是紧接着一章已确认的段数。翻页只改变浏览位置。
- 对外章号与段号从 1 开始。单个换行或空行均分隔段落，忽略空段。允许范围是连续已读终点和当前章末尾中较早的位置，终点段可引用。
- 例如读完第一章并确认第二章前两段，打开第三章仍只能问到第二章第二段。回看第一章时只能引用第一章。回到第二章时仍保留前两段进度。
- 浏览器不提交未读正文或章节标题。服务端按请求上限再裁剪。切书、切章或调整进度时取消旧请求，丢弃过期响应。
- 进度存储在浏览器。手工构造请求可以自报其他进度，本机原型不提供多用户权限隔离。

## POST /api/analyze

请求使用 `application/json`。例如书中第二章有三段，读者只确认了第一段，浏览器发送下列内容。

```json
{
  "bookId": "sample-lighthouse",
  "message": "顾舟发现了什么？",
  "max_read_chapter": 2,
  "max_read_paragraph": 1,
  "chapters": [
    { "text": "顾舟在记录里发现一行陌生的字。" },
    { "text": "顾舟看见一排黑色石桩。" }
  ]
}
```

`max_read_chapter: 0` 表示没有可见正文。省略段号表示该章全部已读。兼容原 `throughChapter` 请求，它必须等于所传章节数。两种章号同时存在时必须一致。只提交问题时返回证据不足。

| 响应字段 | 约定 |
| --- | --- |
| `mode` | `evidence`、`extractive`、`deepseek` 或 `agentarts`。无匹配时直接返回 `evidence` |
| `status` | `insufficient` 没有可用证据、`evidence_found` 有相关段落、`answered` 已核对摘录 |
| `answer` | 本机检索说明或模型选择的连续原文 |
| `evidence` | 最多三条检索结果，含 `chapter`、`paragraph`、`text` |
| `citations` | 引用按钮，含 `chapter`、`paragraph`、`quote` |
| `people` | 模型提取的人名、对应章段和原句。示例书另有依照可见正文展示的人物 |

输入无效返回 400，超出处理上限返回 413，无法核对回答返回 502，服务未配置或 FastAPI 不可用返回 503。服务端不会把模型的原始错误或未核验内容发送给网页。

## 检索和模型

`STORYGUARD_RETRIEVER` 决定使用 Node 还是 [FastAPI](storyguard/backend/README.md)。两边按中文双字和英文单词匹配，排除常用问句词，按命中词的长度累计分数，同分时按阅读顺序排序。属于词项检索，可能遗漏同义表达。

Node 还兼容 `POST /api/reader-evidence`。该接口接受章、段、问题和带位置的段落数组，只返回引用，不调用模型。直接部署 Python 服务时需同步升级，旧版“最近读到的原文”不能当成命中证据。

`MODEL_PROVIDER=extractive` 在本机用 Python 规则做逐字摘录。`start-demo.cmd` 采用 Node 检索，`npm.cmd run start:agent` 采用 FastAPI 检索。两种入口都固定使用本机抽取。浏览器的“隐藏未读”支持临时展开单段，下次确认才更新上限。

只有命中原文且显式启用云服务时才调用模型。`AGENTARTS_KIND=workflow` 使用 `inputs.payload` 字符串，字段为 `question`、已读上限 `limit` 和 `evidence`。归一化后交给模型，逐字核验后只接收成功结束的结果。`AGENTARTS_KIND=agent` 沿用单智能体的 `query`。接线与示例见 [AgentArts 说明](agentarts/README.md)。模型需返回 `{"status":"insufficient"}`，或以下形式的 JSON。

```json
{
  "status": "answered",
  "answer": "黑色石桩",
  "citations": [{"chapter": 2, "paragraph": 1, "quote": "顾舟看见一排黑色石桩。"}],
  "people": [{"name": "顾舟", "chapter": 2, "paragraph": 1, "quote": "顾舟看见一排黑色石桩。"}]
}
```

答案必须出现在引用中，引用必须出现在同一章段的检索结果里。核验检查文字和位置，无法判断摘录在语义上是否答对。AgentArts 当前由阅读器主动调用，未配置从云端回调本机的工具。
