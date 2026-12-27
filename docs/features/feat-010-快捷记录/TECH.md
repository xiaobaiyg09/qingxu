---
type: technical-contract
feature: feat-010-快捷记录
status: confirmed
---

# feat-010 快捷记录技术方案（草案）

## 1. 方案与取舍

### 推荐方案

- 桌面能力放在 Electron 主进程：负责全局快捷键监听、窗口显示/隐藏、焦点恢复和系统级按键边界。
- 渲染进程继续使用 React 界面；通过 `contextBridge` 暴露窄接口，再由 IPC 传递“打开快速记录”和快捷键设置/状态事件。不开启 `nodeIntegration`，不向页面暴露通用 `ipcRenderer`。
- 待办复用现有 `/api/tasks` 和 GTD `inbox` 默认去向。
- “时间段做了什么”采用独立活动记录实体，不复用任务排期或项目进展记录。建议 `activity_entries(id, content, start_at, end_at, project_id NULL, created_at, updated_at)`，时间存本地 ISO 日期时间并统一校验 `end_at > start_at`。列表和编辑 API 由 Fastify 提供。
- 快捷键偏好保存在桌面应用 userData 的小型 JSON 设置文件中，独立于任务 SQLite 数据库；启动读取配置后注册，修改时先尝试注册新配置，成功后再持久化。

### 取舍依据

- `electron/main.ts` 当前是单一桌面主进程入口；`electron/preload.ts` 已使用 `contextBridge` 和受限 updater IPC，适合沿用该安全边界。
- 主窗口退出时 macOS 会保持应用进程（`window-all-closed` 对 macOS 不 quit），因此进程级快捷键可继续运行；需定义用户退出应用后的自然失效。
- 任务已有 `schedule_type/start_date/end_date/start_time/end_time`，表达的是计划排期，不是实际活动日志。
- `progress_logs` 必须关联项目，字段只有 `content/date/created_at`，不能表达任意时间段，也不能覆盖未归属项目的个人活动。

## 2. 数据字段与状态

### 新增活动记录（建议）

| 字段 | 类型 | 规则 |
|---|---|---|
| `id` | integer | 主键 |
| `content` | text | 必填，去除首尾空白后非空 |
| `start_at` | text | 必填，本地 ISO 日期时间；不附加 UTC 偏移 |
| `end_at` | text | 必填，可跨午夜；本地日期时间晚于 `start_at` |
| `project_id` | integer/null | 可选项目关联；允许无项目的个人记录；删除项目时设 null |
| `created_at` / `updated_at` | text | 创建和修改时间 |

推荐活动记录和已有任务为不同资源。时间区间按 `[start_at, end_at)` 解释；允许跨午夜。沿用项目时间约定，保存本机本地日期与钟点，不随系统时区变化换算，不表达跨时区绝对时刻。夏令时切换日不做自动修正；UI 选择的本地墙上时间原样保存。查询边界也按本地日期/钟点比较。

### 快捷键设置状态

- `disabled`：未启用。
- `registered`：系统已成功注册。
- `recording`：设置页正在录制输入。
- `conflict`：与当前应用已注册配置重复。
- `unavailable`：系统注册失败或按键监听不可用。

## 3. API 与 IPC

### Fastify API（草案）

- `POST /api/activity-entries`：创建活动记录。
- `GET /api/activity-entries?from=&to=`：按起止时间范围查询并按 `start_at` 倒序/正序提供明确排序。
- `PATCH /api/activity-entries/:id`：编辑内容、时间范围和项目关联（如 V1 需要编辑）。
- `DELETE /api/activity-entries/:id`：删除（是否纳入 V1 待产品确认）。
- `POST /api/tasks`：快速待办继续使用现有 API，默认 `gtd_state: "inbox"`。

### 桌面 IPC（草案）

- `desktopQuickCapture.open`：主进程向已存在窗口发出打开事件；若主窗口隐藏则显示并聚焦。
- `desktopQuickCapture.getShortcutState`：返回当前请求配置和实际注册状态。
- `desktopQuickCapture.setShortcut`：接收严格校验后的快捷键描述，主进程负责注册和返回结果。
- 只在 Electron 环境暴露该接口；Web 运行时通过能力检测隐藏桌面快捷键设置，或显示不可用说明（产品范围已限定桌面端）。

## 4. 架构模块与数据流

```text
全局按键事件
    ↓
Electron 主进程快捷键服务
    ├─ 显示/聚焦快速记录 BrowserWindow
    ├─ 读取/保存快捷键偏好
    └─ IPC 通知 React 打开入口

React 快速记录界面
    ├─ 待办 → Fastify /api/tasks → SQLite tasks
    └─ 活动 → Fastify /api/activity-entries → SQLite activity_entries
```

优先复用主窗口并打开独立路由/浮层。若产品明确要求主窗口隐藏时仍有独立小窗，技术设计阶段再比较第二 BrowserWindow 的 preload、窗口生命周期和数据刷新复杂度；不先假定要增加第二窗口。

## 5. 部署、运行与设置

- 快捷键注册在 Electron 主进程启动时完成；用户关闭主窗口但应用仍在托盘/菜单栏存活时保持注册（当前是否有托盘功能需确认；现有源码未找到托盘实现）。
- 应用退出时注销所有快捷键和键盘监听器。
- macOS 首期需验证全局修饰键监听是否依赖辅助功能/输入监控授权，以及拒绝授权后的退化体验。
- 设置文件建议位于 `app.getPath("userData")`，不写入项目目录或浏览器 localStorage。
- 数据库迁移必须向前兼容现有 SQLite 用户数据；初始化、备份和完整性检查遵循当前 Electron 数据库流程。

## 6. 安全与权限

- 不记录任意键盘输入；只识别用户配置的修饰键按下/抬起事件及时间戳。
- 双击监听在主进程只保留短时状态：候选键、首次按下时间和按键来源；不持久化原始键盘事件。
- 仅在用户选择双击修饰键模式时启动监听。若平台要求系统权限，明确展示用途和未授权状态。
- IPC 参数执行 allowlist 校验，防止任意快捷键字符串进入 OS 注册 API。
- 对应用自身焦点和输入焦点做抑制，避免用户在快捷键设置录制或快速记录输入时误触发双击快捷键。

## 7. 外部依赖与方案验证

已确认首期决策：

- 活动记录的 `project_id` 可为空；删除项目时将关联活动记录的 `project_id` 置空，保留个人工作记录。
- 首期接受 macOS 可能要求辅助功能或输入监控授权。用户拒绝授权后，仍提供传统组合快捷键，双击修饰键状态显示不可用及授权说明。

候选实现：

1. Electron `globalShortcut`：适用于传统组合快捷键；API 不能原生表达“同一修饰键连续双击”，也不能仅凭它判断全局双击，因此不足以单独满足需求。
2. 原生键盘监听依赖：可检测按下/抬起时间并识别双击，但会增加 native module、签名/公证、Electron ABI 和辅助功能授权风险。需制作最小桌面实验验证 macOS、打包产物、权限拒绝及退出清理。
3. 仅渲染进程 DOM `keydown`：窗口失焦时收不到按键，不满足全局唤出目标，排除。

已完成只读依赖元数据核查：仓库当前没有 `uiohook-napi` 或 `@nut-tree-fork/nut-js`；npm registry 可查询到 `uiohook-napi` 1.5.5（声明 Node >=16）和 `@nut-tree-fork/nut-js` 4.2.6（声明 Node >=16，darwin 支持 x64/arm64）。这些元数据没有证明其 macOS 授权路径、Electron 45 ABI 预构建覆盖、arm64/x64 签名公证或打包后全局修饰键事件可用性，因此不能据此锁库或声称已完成端到端验证。

尚需最小桌面实验验证：Mac 当前发行目标的全局修饰键监听、双击间隔、左右 Shift/Ctrl 归一化、Fn/系统保留键、授权拒绝降级、Electron 45 打包/签名公证和退出清理。候选库尚未锁定。

## 8. 风险与替代方案

| 风险 | 应对/替代 |
|---|---|
| 修饰键全局监听需要额外 macOS 权限 | 设置页先检查授权并给清楚指引；授权被拒时保留传统组合键作为可用方案 |
| native module 增加打包与升级维护成本 | 优先评估纯 JS/系统 API 能否满足；若不能，做最小包实测后再锁定依赖 |
| 单实例或已有窗口焦点行为不一致 | 建立单一主窗口的 show/restore/focus 路径，处理最小化、隐藏和多屏坐标 |
| 活动实体扩大范围 | V1 仅支持创建与查看所需最小字段，项目关联、编辑、删除按产品确认收敛 |
| 双击误触发或系统快捷键冲突 | 可调时间窗、同一实体键判定和短时抑制；默认时间与左右键规则由产品决策确认 |
