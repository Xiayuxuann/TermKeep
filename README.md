<div align="center">

<img src="assets/icon.png" alt="TermKeep Logo" width="84" height="84" />

# TermKeep · 专有名词友好翻译器

**开源免费的中英互译工具（Chrome/Edge 浏览器整页双语扩展 + Windows 桌面划词 `.exe`）：保留专有名词不乱翻，悬停即可查看词条释义。**

[简体中文](README.md) · [English](README_EN.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-3b82f6.svg)](LICENSE)
[![Browser Extension](https://img.shields.io/badge/Chrome%20%2F%20Edge-MV3%20Extension-0ea5e9.svg)](#方式一chrome--edge-浏览器扩展直接翻译渲染网页推荐)
[![Desktop](https://img.shields.io/badge/Windows-Desktop%20.exe-6366f1.svg)](#方式二windows-桌面端-termkeepexe全系统划词)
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
- **直接翻译渲染网页（Chrome / Edge Manifest V3 扩展）**
  - **视口优先懒加载**：基于 `IntersectionObserver` + `MutationObserver`，自动适配 GitHub、Reddit、X、文档站等动态 SPA 网页，自动跳过 `<pre>` / `<code>` 代码块。
  - **双语对照 & 译文替换一键切换**：按 **`Alt + A`** 一键整页翻译/还原，按 **`Alt + S`** 切换双语对照或纯译文替换；译文中的专有名词原位高亮，悬停弹出 **Shadow DOM 隔离的释义卡片**（支持在网页内直接收藏/编辑词条）。
  - **网页划词浮泡 + 右键菜单**：选中网页任意句子即可弹出 `TK` 图标快速翻译。
- **全系统全局快捷键划词翻译（Windows 桌面端 `.exe`）**
  - 在浏览器、PDF 阅读器、VS Code、微信等任意 Windows 应用中选中文字，按 **`Alt + Q`** 即可在光标附近弹出悬浮翻译窗，且默认**翻译后自动恢复原剪贴板内容**。
  - 支持窗口置顶、深色/浅色双主题切换、关闭按钮最小化到系统托盘常驻后台。
- **自定义词库与 JSON 导入导出**
  - 支持随时新增、编辑、启用/停用任意中英文专有名词（如团队内部项目名、小众开源库、学术名词），并支持 JSON 一键导出/导入分享。

---

## 快捷键说明

| 形态 | 快捷键 | 功能 |
| :--- | :--- | :--- |
| 浏览器扩展 | `Alt + A` | 翻译 / 还原当前网页（双语对照） |
| 浏览器扩展 | `Alt + S` | 切换网页「双语对照 / 译文替换」模式 |
| Windows 桌面端 | `Alt + Q` | 在任意软件中划词翻译（可在设置页自定义） |
| Windows 桌面端 | `Alt + Shift + Q` | 显示 / 隐藏 TermKeep 悬浮窗 |
| Windows 桌面端 | `Ctrl + Enter` | 在输入框内立即执行翻译 |
| 通用 | `Esc` | 关闭释义卡片/弹窗或隐藏窗口 |

---

## 翻译引擎与免费方案

| 方案 | 费用 | 配置成本 | 专有名词处理能力 |
| :--- | :--- | :--- | :--- |
| **默认免费引擎**（Google / MyMemory） | 免费 | 零配置，开箱即用 | 内置 130+ 词库 + 自定义词库 + 驼峰/版本号/缩写智能保护 |
| **Ollama / LM Studio**（本地模型） | 完全免费 | 本机启动即可，免 API Key | 结合上下文自动发现新专有名词并生成释义，隐私不出本机 |
| **Gemini / DeepSeek / 硅基流动 / Groq** | 免费层级 / 极低成本 | 填入 API Key 即可 | 翻译更自然地道，动态生成任意领域专有名词释义 |

---

## 快速开始

### 方式一：Chrome / Edge 浏览器扩展（直接翻译渲染网页，推荐）

无需任何构建步骤，10 秒即可加载到浏览器：

1. 克隆或下载本仓库后，打开浏览器扩展管理页：
   - **Edge**：地址栏输入 `edge://extensions`
   - **Chrome**：地址栏输入 `chrome://extensions`
2. 打开右上角 **「开发人员模式 / 开发者模式」** 开关。
3. 点击 **「加载解压缩的扩展 / 加载已解压的扩展程序」**，选择仓库内的 **`extension`** 文件夹即可完成安装！
4. 打开任意英文网页（如 GitHub、技术博客、文档），点击工具栏 TermKeep 图标或直接按 **`Alt + A`** 即可双语翻译整页，鼠标悬停高亮的 `Copilot`、`Transformer` 等专有名词即可查看中英文释义卡片。

### 方式二：Windows 桌面端 `TermKeep.exe`（全系统划词）

前往 [Releases](https://github.com/Xiayuxuann/TermKeep/releases) 下载（或通过下方命令自行构建）`TermKeep.exe`，双击即可运行（基于 Windows 10/11 系统自带的 Edge WebView2，无需安装额外运行环境）。

### 方式三：源码运行与打包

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
├── extension/                 # Chrome / Edge Manifest V3 浏览器扩展（直接翻译渲染网页）
│   ├── manifest.json          # MV3 扩展清单（右键菜单、快捷键 Alt+A / Alt+S）
│   ├── core/                  # 纯 ES 模块：词库匹配、占位符保护、语言检测
│   ├── background/            # MV3 Service Worker：无跨域混合翻译引擎、缓存与配置管理
│   ├── content/               # 视口懒加载 DOM 翻译器 + Shadow DOM 悬停释义卡片 + 划词浮泡
│   ├── popup/                 # 工具栏快捷弹窗（整页翻译/还原、双语/替换切换）
│   └── options/               # 扩展词库 CRUD、JSON 导入导出与大模型预设配置页
├── core/                      # Windows 桌面端 Python 核心引擎
│   ├── config.py              # 持久化配置与大模型预设
│   ├── glossary.py            # 内置/自定义专有名词词库与版本号/驼峰智能识别
│   ├── protector.py           # 专有名词占位符保护与译文分段高亮标注
│   ├── translator.py          # 混合翻译引擎（免费多路回退 + OpenAI 兼容 LLM）
│   └── win_hotkey.py          # Win32 原生全局快捷键、划词捕获与窗口定位
├── data/
│   └── builtin_glossary.json  # 内置 130+ 科技/AI/开发专有名词词库
├── web/                       # 桌面端 WebView2 悬浮窗界面
├── tests/                     # Python 桌面端测试 + Node.js 扩展核心测试
├── run.py                     # Windows 桌面端入口（WebView2 + 系统托盘）
├── termkeep.spec              # PyInstaller 打包配置
└── build_exe.ps1              # 一键测试并构建 TermKeep.exe
```

## 路线图

- [x] Chrome / Edge 浏览器扩展（Manifest V3，直接翻译渲染网页、双语对照/译文替换、Shadow DOM 悬停释义卡片、划词浮泡）
- [x] Windows 桌面端单文件 `.exe`（全局快捷键划词 + 系统托盘 + WebView2 悬浮窗）
- [x] 混合翻译引擎（零配置免费多路接口 + Ollama / Gemini / DeepSeek 等 OpenAI 兼容接口）
- [x] 专有名词保留高亮 + 悬停释义卡片 + 自定义词库 JSON 导入导出
- [ ] 支持社区分领域词库包订阅（AI / 医学 / 金融 / 游戏 / 学术等）

## 开源协议

本项目基于 [MIT License](LICENSE) 开源，欢迎提 Issue、PR 或补充更多专有名词词条！
