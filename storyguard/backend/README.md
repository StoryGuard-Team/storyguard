# StoryGuard V0.1

StoryGuard 根据读者提供的章节和段落筛选小说正文。这个 FastAPI 原型内置 5 条示例段落，按原顺序返回之前章节的全部内容，以及当前章截至指定段落的内容。

## 本地启动

在仓库的 `storyguard/backend` 目录打开 PowerShell。验证环境使用 Python 3.14.7。

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
.\.venv\Scripts\python -m uvicorn main:app
```

在 macOS 或 Linux 上可用 `python3 -m venv .venv` 创建环境，后续命令中的解释器路径换成 `.venv/bin/python`。启动后打开 [交互式接口文档](http://127.0.0.1:8000/docs) 即可试用。

## 接口

| GET 路径 | 用途 |
| --- | --- |
| `/` | 返回服务启动消息 |
| `/health` | 服务可响应时返回 HTTP 200 和 `{"status":"ok"}` |
| `/allowed-content` | 接收必填整数参数 `chapter`（1 至 6）和 `paragraph`（至少 1），返回阅读进度、段落数和正文列表 |

打开 [第 4 章第 1 段的查询示例](http://127.0.0.1:8000/allowed-content?chapter=4&paragraph=1)。响应中 `current_chapter` 为 4，`current_paragraph` 为 1，`count` 为 3。`content` 依次包含第 1、2、4 章的第 1 段。缺少必填参数或参数超出范围时，接口返回 HTTP 422。

## 运行测试

```powershell
.\.venv\Scripts\python -m unittest discover -s tests -v
```

测试覆盖进度边界、筛选顺序、返回字段和健康检查。打包验证记录见[开发日志](docs/dev-log/2026-12-02.md)。

## 已读原文检索

`POST /api/reader-evidence` 只检索请求中的正文。章号、段号从 1 开始，上限包含当前段。示例接口的六章限制不适用于这里。

```json
{
  "message": "钥匙在哪里",
  "chapter": 1, "paragraph": 1,
  "passages": [{"chapter": 1, "paragraph": 1, "text": "钥匙在窗台。"}]
}
```

返回 `status`、`label`、`excerpts`。匹配时状态为 `evidence_found`，最多返回三段，分值相同按章节和段落顺序排列。没有匹配时返回 `insufficient` 和空数组，避免把无关原文当作证据。
