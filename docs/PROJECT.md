# 轻序（AI 原生任务管理工具）项目入口

## 项目定位与运行方式

- 产品：轻序，面向个人知识工作者的本地任务与时间管理工具。
- 技术栈：React、Vite、Fastify、SQLite（better-sqlite3）；桌面版使用 Electron。
- Web 开发：`npm run dev:all`；桌面开发：`npm run desktop:dev`。
- 项目原则与产品背景：`docs/features/feat-001-AI原生任务管理工具/feat-001-AI原生任务管理工具-PRD.md`。

## 功能目录

| ID | 功能 | 状态 | 规格 |
|---|---|---|---|
| feat-001 | AI 原生任务管理工具 | 已上线，持续维护 | [产品规格](features/feat-001-AI原生任务管理工具/feat-001-AI原生任务管理工具-PRD.md) |
| feat-002 | 时间段与全局日历 | 已上线，持续维护 | [产品规格](features/feat-002-时间段与全局日历/feat-002-时间段与全局日历-PRD.md) |
| feat-003 | 项目管理增强 | 已上线，持续维护 | [产品规格](features/feat-003-项目管理增强/feat-003-项目管理增强-PRD.md) |
| feat-004 | 项目即空间 | 已上线，持续维护 | [产品规格](features/feat-004-项目即空间/feat-004-项目即空间-PRD.md) |
| feat-005 | 项目推进 | 已上线，持续维护 | [产品规格](features/feat-005-项目推进/feat-005-项目推进-PRD.md) |
| feat-006 | 清单与项目分组 | 已上线，持续维护 | 以功能目录内现有产物为准 |
| feat-007 | 本周时间线 | 已上线，持续维护 | [产品规格](features/feat-007-本周时间线/feat-007-本周时间线-PRD.md) |
| feat-008 | GTD 工作流 | 开发中 | [产品规格](features/feat-008-GTD工作流/feat-008-GTD工作流-PRD.md) |
| feat-009 | 周规划 | 开发准备 | [产品规格](features/feat-009-周规划/feat-009-周规划-PRD.md) |
| feat-010 | 快捷记录 | 开发中 | [产品规格](features/feat-010-快捷记录/SPEC.md) |

## 共享实体与能力入口

- 任务及 GTD 去向：`docs/features/feat-008-GTD工作流/feat-008-GTD工作流-PRD.md`。
- 时间段排期与全局日历：`docs/features/feat-002-时间段与全局日历/feat-002-时间段与全局日历-PRD.md`。
- 项目产品约定：`docs/features/feat-001-AI原生任务管理工具/feat-001-AI原生任务管理工具-PRD.md`。

## 项目约定

- 新功能依照研发天团 `modes/full-feature.md` 推进；已上线功能的小幅变更依照 `modes/maintenance.md`。
- 每个功能的当前阶段以其 `STATUS.md` 为准；产品规则以对应 SPEC/PRD 为准。
- Electron 是当前桌面端方案。新桌面能力需在技术方案中评估主进程、渲染进程和系统级行为的边界。
