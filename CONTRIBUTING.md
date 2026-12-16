# Contributing to TermKeep · 参与贡献指南

感谢你对 **TermKeep** 的兴趣！无论是补充新的专有名词词条、优化网页 DOM 适配、修复 Bug 还是新增特性，我们都非常欢迎 Pull Request 与 Issue。

Thank you for your interest in **TermKeep**! Contributions of proper-noun glossary entries, website DOM compatibility fixes, bug reports, and new features are always welcome.

---

## 1. 贡献专有名词词条（最简单、最有价值）

所有内置词条的唯一数据源位于 [`data/builtin_glossary.json`](data/builtin_glossary.json)。

每条记录格式如下：

```json
{
  "term": "Copilot",
  "category": "AI 工具",
  "explanation_zh": "微软/GitHub 推出的 AI 智能助手品牌（常被机翻为“副驾驶”），广泛用于代码编写与日常办公辅助。",
  "explanation_en": "An AI assistant brand by Microsoft and GitHub for coding and productivity tasks."
}
```

编辑 `data/builtin_glossary.json` 后，请运行同步脚本自动去重并同步到浏览器扩展目录：

```powershell
.\.venv\Scripts\python.exe scripts\sync_glossary.py
```

## 2. 本地开发与测试

### 环境准备

- Python 3.11+（用于 Windows 桌面端开发与打包）
- Node.js 20+（用于运行浏览器扩展核心单元测试）

### 运行全部自动化测试

提交 PR 前，请确保桌面端和浏览器扩展测试全部通过：

```powershell
# 1. 浏览器扩展核心单元测试与语法检查（Node.js）
node --test tests/test_extension_core.mjs

# 2. Windows 桌面端核心与实网烟雾测试（Python）
.\.venv\Scripts\python.exe tests\test_core.py
```

### 在浏览器中调试扩展

1. 打开 `chrome://extensions` 或 `edge://extensions`，开启「开发者模式」。
2. 加载已解压的扩展程序，选择仓库内的 `extension/` 目录。
3. 修改 `extension/` 内任意代码后，在扩展卡片上点击刷新图标并刷新目标网页即可生效。

## 3. 提交规范建议

推荐使用简洁的 Conventional Commits 前缀：

- `feat:` 新增功能（例如 `feat: add per-site auto-translate rule`）
- `fix:` 修复问题（例如 `fix: handle mixed Chinese-English detection`）
- `glossary:` 扩充或修订专有名词词库（例如 `glossary: add 20 cloud-native terms`）
- `docs:` 文档与示例更新
- `chore:` 构建、测试与工程杂项
