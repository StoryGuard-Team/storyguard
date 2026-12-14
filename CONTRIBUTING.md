# 团队协作约定

## 开发流程

1. 从最新的 `main` 创建个人分支，例如 `feature/reader-ui` 或 `feature/rag-api`。
2. 每次提交只完成一个清晰主题，并使用简短的中文或英文提交说明。
3. 推送分支后创建 Pull Request，在说明中写清楚改动、测试方式和待办事项。
4. 合并前至少由另一位成员检查；涉及接口变更时，需要同步更新 README 或架构文档。

## 分支建议

- `main`：可运行、可展示的稳定版本。
- `feature/*`：新功能开发。
- `fix/*`：问题修复。
- `docs/*`：文档和实验报告。

## 安全要求

- 不提交 `.env`、真实 API 密钥、账号密码或私人数据。
- 小说样本应使用自有、已授权或版权允许的内容。
- 不要在 Issue、Pull Request 或提交信息中粘贴密钥。
- 如果发现密钥曾经进入 Git 历史，立即撤销密钥并通知负责人。

## 提交前检查

```bash
npm ci --omit=optional
npm test
npm start
```

浏览器打开 `http://localhost:3000` 后，至少检查文件导入、章节切换、进度保存和提问演示。涉及检索、进度或模型时，按 [README](README.md) 准备 Python 和 Chrome，运行 `npm run check`。使用模拟模型或真实模型请分别标明。
