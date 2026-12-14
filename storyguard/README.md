# StoryGuard 兼容入口

阅读器、依赖和自动化测试统一在[仓库根目录](../README.md)维护。本目录的 `npm start` 与 `node server.js` 仍然可用，都会启动同一个阅读器。安装前端依赖请在仓库根目录运行 `npm ci --omit=optional`。

FastAPI 保留在 [backend](backend/README.md)，可以独立运行。
