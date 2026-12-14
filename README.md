<div align="center">

<img src="assets/icon.png" alt="TermKeep Logo" width="84" height="84" />

# TermKeep · 专有名词友好翻译器

**开源免费的 Windows 桌面中英互译工具：保留专有名词不乱翻，悬停即可查看词条释义。**

[简体中文](README.md) · [English](README_EN.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-3b82f6.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/Platform-Windows%2010%2F11-0ea5e9.svg)](#快速开始)
[![Python](https://img.shields.io/badge/Python-3.11%2B-6366f1.svg)](#源码运行与打包)
[![Engine](https://img.shields.io/badge/Engine-Free%20%2B%20LLM%20Hybrid-10b981.svg)](#翻译引擎与免费方案)

</div>

---

## 为什么做 TermKeep？

日常阅读英文文档、技术博客、GitHub 仓库或新闻时，普通网页翻译经常把专有名词翻得面目全非；而很多带术语表或 AI 翻译的插件又需要付费订阅。**TermKeep** 致力于提供一款**完全开源、免费、开箱即用**的桌面划词中英翻译器：

| 英文原词 | 常见机翻车祸 | TermKeep 处理效果 |
| :--- | :--- | :--- |
| `Copilot` | 副驾驶 | 保留 **`Copilot`** 并高亮，悬停弹出释义卡片（微软/GitHub AI 智能助手） |
| `Transformer` | 变压器 | 保留 **`Transformer`** 并高亮，悬停查看深度学习架构说明 |
| `Cursor` | 光标 | 保留 **`Cursor`** 并高亮，悬停查看 AI 代码编辑器说明 |
| `Rust` | 生锈 | 保留 **`Rust`** 并高亮，悬停查看系统级编程语言说明 |
| `Obsidian` | 黑曜石 | 保留 **`Obsidian`** 并高亮，悬停查看本地双链笔记软件说明 |
| `DeepSeek-R1` | 深度求索-R1 / 拆词误译 | 自动识别版本号并整体保留 **`DeepSeek-R1`**，复用主词条释义 |

---

## 实机演示

<div align="center">
  <img src="assets/demo.gif" alt="TermKeep 实时演示" width="520" />
</div>

> 演示内容：英译中自动保留 `GitHub Copilot`、`Cursor`、`Transformer`、`RAG`、`Docker`、`Rust` → 点击/悬停弹出中英双语释义卡片 → 浏览 130+ 内置词库与大模型预设 → 中译英保留 `Ollama`、`DeepSeek-R1`、`Cursor`。

---

## 核心特性

- **专有名词原词保留 + 悬停释义卡片**
  - 内置 **130+ 高频 AI / 开发工具 / 框架 / 云服务 / 协议专有名词词库**，附带简洁的中英文释义。
  - 译文中所有受保护的专有名词按来源以不同色标高亮（内置词库 / 自定义词库 / AI 上下文释义 / 智能规则识别），**鼠标悬停或点击**即可弹出释义卡片。
  - 在释义卡片中支持**一键收藏/编辑到自定义词库**，或**一键取消保护**并立即重译。
- **混合翻译引擎（零成本免费）**
  - **零配置免费模式**：默认采用多路免费接口自动优选与故障冷却（Google → MyMemory → Edge），配合占位符保护机制，无需任何 API Key 开箱即用。
  - **可选接入大模型（OpenAI 兼容接口）**：内置一键预设，支持本地完全免费的 **Ollama / LM Studio**，以及 **Google Gemini / DeepSeek / 硅基流动 SiliconFlow / Groq** 等云端接口；大模型模式下还能自动发现词库外的新专有名词并动态生成上下文释义。
  - **混合自动模式（推荐）**：检测到本地 Ollama 正在运行或已填云端 API Key 时自动走大模型；未配置或不可达时毫秒级自动回退免费引擎。
- **全系统全局快捷键划词翻译**
  - 在浏览器、PDF 阅读器、VS Code、微信等任意 Windows 应用中选中文字，按 **`Alt + Q`** 即可在光标附近弹出悬浮翻译窗，且默认**翻译后自动恢复原剪贴板内容**。
  - 支持窗口置顶、深色/浅色双主题切换、关闭按钮最小化到系统托盘常驻后台。
- **自定义词库与 JSON 导入导出**
  - 支持随时新增、编辑、启用/停用任意中英文专有名词（如团队内部项目名、小众开源库、学术名词），并支持 JSON 一键导出/导入分享。

---

## 快捷键说明

| 快捷键 | 功能 |
| :--- | :--- |
| `Alt + Q` | 在任意软件中划词翻译（可在设置页自定义） |
| `Alt + Shift + Q` | 显示 / 隐藏 TermKeep 悬浮窗 |
| `Ctrl + Enter` | 在输入框内立即执行翻译 |
| `Esc` | 关闭释义卡片/弹窗，或隐藏窗口到系统托盘 |

---

## 翻译引擎与免费方案

| 方案 | 费用 | 配置成本 | 专有名词处理能力 |
| :--- | :--- | :--- | :--- |
| **默认免费引擎**（Google / MyMemory） | 免费 | 零配置，开箱即用 | 内置 130+ 词库 + 自定义词库 + 驼峰/版本号/缩写智能保护 |
| **Ollama / LM Studio**（本地模型） | 完全免费 | 本机启动即可，免 API Key | 结合上下文自动发现新专有名词并生成释义，隐私不出本机 |
| **Gemini / DeepSeek / 硅基流动 / Groq** | 免费层级 / 极低成本 | 填入 API Key 即可 | 翻译更自然地道，动态生成任意领域专有名词释义 |

---

## 快速开始

### 方式一：直接运行 `TermKeep.exe`

前往 [Releases](https://github.com/Xiayuxuann/TermKeep/releases) 下载（或通过下方命令自行构建）`TermKeep.exe`，双击即可运行（基于 Windows 10/11 系统自带的 Edge WebView2，无需安装额外运行环境）。

### 方式二：源码运行与打包

```powershell
git clone https://github.com/Xiayuxuann/TermKeep.git
cd TermKeep

# 创建虚拟环境并安装依赖
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt

# 生成图标并启动开发版
.\.venv\Scripts\python.exe scripts\generate_icon.py
.\.venv\Scripts\python.exe run.py
```

一键运行测试并打包为单文件 Windows `.exe`（约 21 MB）：

```powershell
powershell -ExecutionPolicy Bypass -File .\build_exe.ps1
```

打包产物输出至 `dist\TermKeep.exe`。

---

## 项目结构

```text
TermKeep/
├── core/
│   ├── config.py              # 持久化配置与大模型预设
│   ├── glossary.py            # 内置/自定义专有名词词库与版本号/驼峰智能识别
│   ├── protector.py           # 专有名词占位符保护与译文分段高亮标注
│   ├── translator.py          # 混合翻译引擎（免费多路回退 + OpenAI 兼容 LLM）
│   └── win_hotkey.py          # Win32 原生全局快捷键、划词捕获与窗口定位
├── data/
│   └── builtin_glossary.json  # 内置 130+ 科技/AI/开发专有名词词库
├── web/
│   ├── index.html             # 桌面悬浮窗主界面
│   ├── styles.css             # 深浅双主题样式与悬停卡片动效
│   └── app.js                 # 前端交互、词库管理与配置页逻辑
├── scripts/
│   ├── generate_icon.py       # 多分辨率应用图标生成脚本
│   └── record_demo.py         # 自动录制演示动画脚本
├── tests/
│   └── test_core.py           # 单元测试与实网翻译烟雾测试
├── run.py                     # Windows 桌面端入口（WebView2 + 系统托盘）
├── termkeep.spec              # PyInstaller 打包配置
└── build_exe.ps1              # 一键测试并构建 TermKeep.exe
```

## 路线图

- [x] Windows 桌面端单文件 `.exe`（全局快捷键划词 + 系统托盘 + WebView2 悬浮窗）
- [x] 混合翻译引擎（零配置免费多路接口 + Ollama / Gemini / DeepSeek 等 OpenAI 兼容接口）
- [x] 专有名词保留高亮 + 悬停释义卡片 + 自定义词库 JSON 导入导出
- [ ] 复用 `core/` 术语保护引擎推出 Chrome / Edge 浏览器整页双语翻译扩展
- [ ] 支持社区分领域词库包订阅（AI / 医学 / 金融 / 游戏 / 学术等）

## 开源协议

本项目基于 [MIT License](LICENSE) 开源，欢迎提 Issue、PR 或补充更多专有名词词条！
