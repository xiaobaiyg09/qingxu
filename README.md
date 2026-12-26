# 轻序

![轻序 Logo](web/public/brand/logo-horizontal.svg)

**轻松理清，从容推进。**

qīng xù · 轻盈、现代，有秩序但不制造压迫感。

品牌源文件与图标见 [轻序品牌说明](docs/brand/qingxu/README.md)。

轻序是一款融合 GTD 理念与现代清单、日历体验的个人任务与时间管理工具。它源于一个真实的需要：随手记下工作与生活中的大小事，也能看清每个项目的进展、下一步行动，以及需要跟进的人和事，让零散待办与长期目标有一个共同的归处。

在轻序，你可以先把脑中的想法放进收集箱，再逐步理清：希望达成什么结果，下一步可以做什么，哪些需要等待，哪些留待将来。从项目到行动，从本周的关键结果到每天的时间安排，让想做的事逐渐成为做得动的计划。

我们相信，可靠的系统能让人放下反复记挂的负担。轻序希望帮助你看清自己的承诺，为重要的事留出时间，也为生活保留余地。当事情得到妥善安放，头脑便有空间产生想法，行动也能更加专注、从容。

**收集箱 · 下一步行动 · 项目 · 周规划 · 日历 · 进展记录**

## 桌面版下载

源码、版本说明和桌面安装包统一位于本仓库的 [Releases](https://github.com/xiaobaiyg09/ai-native-task-manager/releases)。v0.2.1 汇总 GTD、周规划、轻序品牌与 macOS 临时签名修复；公开前先准备发布草稿。当前提供 macOS Apple Silicon（arm64），其他平台尚未提供安装包。

## 最新功能

| 能力 | 使用方式 |
|---|---|
| GTD 工作流 | 先收集，再逐条理清为项目、下一步行动、等待、参考或将来也许 |
| 项目推进 | 将目标、任务、下一步行动、干系人和进展记录放在一起 |
| 周关键结果 | 每周记录希望拿到的结果，支持 Markdown、自动保存、失败重试和冲突处理 |
| 时间安排 | 在今天、本周、日历和时间线中安排同一份行动，保留分钟精度 |
| 设置与品牌 | 分类管理清单和标签，采用轻序双卡片 Logo 与应用图标 |
| macOS 打包 | 完整 ad-hoc 临时签名，生成安装包前和最终 ZIP 解压后严格校验 |

## 快速启动

需要 Node.js `22.12` 或更新版本。

```bash
git clone https://github.com/xiaobaiyg09/ai-native-task-manager.git
cd ai-native-task-manager
npm install
npm run dev:all
```

浏览器打开 <http://localhost:5173>。如果这个端口已被占用，Vite 会提示改用的地址。开发模式启动前端热更新服务和本地 API 服务。

构建后以单个本地服务运行：

```bash
npm run build
npm start
```

然后打开 <http://127.0.0.1:3000>。桌面版通过上方 Releases 安装；源码运行不需要安装桌面包。

### macOS 提示“应用已损坏”

v0.2.1 构建已加入完整应用的 ad-hoc 临时签名及严格校验，并在 CI 中解压 ZIP 再校验。该改动不需要 Apple 会员，但没有 Developer ID 签名及公证，下载隔离提示仍可能出现。

先退出旧应用，将从本项目官方 Release 下载的「轻序.app」拖入“应用程序”文件夹。若打开时提示“已损坏”，在终端运行：

```bash
xattr -dr com.apple.quarantine "/Applications/轻序.app"
```

然后重新双击打开。这条短命令仅移除轻序的下载隔离标记，不会修改系统全局安全设置或删除任务数据。

如果仍提示已损坏，可修复本地临时签名后再次清除隔离标记：

```bash
codesign --force --deep --sign - --preserve-metadata=entitlements "/Applications/轻序.app" && xattr -dr com.apple.quarantine "/Applications/轻序.app"
```

这是本机临时修复，不等于 Apple Developer ID 签名或公证。只对确认来自本项目官方 Release 的应用使用；若安装位置不同，请替换命令中的路径。

## 应用结构

```mermaid
flowchart LR
  subgraph DEV[开发模式]
    Browser1[浏览器] --> Vite[React + Vite]
    Vite -->|本机 REST API| API1[Fastify]
    API1 --> DB1[(data/dev.sqlite)]
  end
  subgraph PROD[npm 正式运行]
    Browser2[浏览器] --> API2[Fastify + 前端构建文件]
    API2 --> DB2[(data/prod.sqlite)]
  end
```

开发模式使用 `data/dev.sqlite`，正式运行使用独立的 `data/prod.sqlite`。两份数据库都只保存在本机，不进入 Git。测试使用内存库或临时库。

## 能做什么

- 按项目组织目标、背景、关键举措和干系人信息。
- 在列表、看板和日历中管理待办。
- 为项目标记一个真实待办作为下一步行动。
- 手工记录项目进展；完成项目任务时自动留痕。
- 用 Markdown 编写项目说明和进展记录。

## 数据与升级

项目数据保存在本机 SQLite 文件中。应用会按数据库结构版本执行迁移；升级已有数据库前会创建并校验备份。不要把 `data/` 或数据库备份提交到仓库。

npm 正式运行数据库位于项目目录的 `data/prod.sqlite`。桌面应用沿用系统应用数据目录中的 `ai-native-task-manager/task-manager.sqlite`，独立于安装包，升级前自动备份。旧版数据迁移后统一进入收集箱等待理清，项目归属、排期与标签保留。
