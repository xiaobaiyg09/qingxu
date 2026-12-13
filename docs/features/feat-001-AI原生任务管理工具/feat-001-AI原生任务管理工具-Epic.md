# feat-001 AI原生任务管理工具 — 原子任务清单（Epic）

> 状态：developing。Epic 一句话：交付一个「项目 + 个人待办」双维度本地 Web 工具，含任务三态管理、智能清单、看板、日历，以及项目管理维度（生命周期、下一步行动+卡住检测、干系人+沟通记录、进展记录）。

## Story 依赖顺序

按开发依赖排序，前序 Story 完成后后续才能启动。

### S-01 项目骨架与数据层初始化

- **技术规格**：创建 `server/`、`web/`、`shared/types.ts` 目录骨架；`server/db.ts` 初始化 better-sqlite3 连接与 schema（按 PRD 第五部分 6 张表：projects/tasks/tags/task_tags/stakeholders/communication_logs/progress_logs）；`server/index.ts` Fastify 入口 + 健康检查路由；`web/` Vite+React+TS 初始化；`package.json` 脚本（dev/build/test）。
- **验收标准**：
  - AC-1：GIVEN 服务启动 WHEN 请求 `/api/health` THEN 返回 200 与状态 ok
  - AC-2：GIVEN 首次启动 WHEN 数据库初始化 THEN 创建全部 7 张表且无重复建表报错
- **依赖**：无

### S-02 项目 CRUD

- **技术规格**：`server/routes/projects.ts` 实现 GET/POST/PATCH/DELETE `/api/projects`；字段按 Project 数据契约；默认 status=active。
- **验收标准**：
  - AC-1：GIVEN 无项目 WHEN 创建项目（name 必填）THEN 返回 201，status 默认 active（来源：场景-新建项目默认活跃 / R3）
  - AC-2：GIVEN 存在项目 WHEN 编辑名称/颜色/分组/目标/备注/目标日期 THEN 字段更新且 updated_at 变化
  - AC-3：GIVEN 存在项目 WHEN 删除 THEN 项目及其下属任务/干系人/进展记录/沟通记录级联删除（来源：场景-删除项目前二次确认 / R17）
  - AC-4：GIVEN 项目无 name WHEN 创建 THEN 返回 400 校验错误

### S-03 任务 CRUD + 收件箱规则

- **技术规格**：`server/routes/tasks.ts` 实现 GET/POST/PATCH/DELETE `/api/tasks`；字段按 Task 数据契约；默认 status=todo；project_id 可空。
- **验收标准**：
  - AC-1：GIVEN 用户新建任务 WHEN 不填 project_id 保存 THEN 任务创建且 project_id 为空（进收件箱）（来源：场景-随手记零散待办 / R14）
  - AC-2：GIVEN 任务创建 WHEN 保存 THEN status 默认 todo（来源：场景-新建任务默认待办 / R1）
  - AC-3：GIVEN 收件箱任务 WHEN 编辑并指定 project_id THEN 任务移入该项目（来源：场景-把零散待办归入项目 / R15）
  - AC-4：GIVEN 父任务有子任务 WHEN 删除父任务 THEN 子任务级联删除（来源：场景-删除父任务连带子任务 / R18）

### S-04 任务状态流转

- **技术规格**：`server/routes/tasks.ts` PATCH 支持 status 三态切换；completed_at 在 status=done 时写入、撤销时清空。
- **验收标准**：
  - AC-1：GIVEN 任务 status=todo WHEN 标记为 doing THEN status 变 doing（来源：R2 三态自由切换）
  - AC-2：GIVEN 任务 status=done WHEN 取消完成 THEN status 回 todo 且 completed_at 清空（来源：场景-已完成任务可撤销 / R2）
  - AC-3：GIVEN 任务标记 done WHEN 完成 THEN completed_at 写入当前时间（来源：R2 边界）

### S-05 标签（多对多）

- **技术规格**：`server/routes/tags.ts` 实现标签 CRUD 与任务-标签关联（tags/task_tags 表）。
- **验收标准**：
  - AC-1：GIVEN 任务存在 WHEN 打多个标签 THEN 关联写入 task_tags
  - AC-2：GIVEN 标签 T 被 3 任务引用 WHEN 删除 T THEN 标签删除、任务保留、仅解除关联（来源：场景-删除标签不删任务 / R20）
  - AC-3：GIVEN 同名标签已存在 WHEN 再建同名 THEN 复用原标签（来源：数据契约 5.2 标签全局唯一）

### S-06 子任务 + 父任务进度

- **技术规格**：Task 表 parent_id 自引用；聚合子任务进度（已完成数/总数）。
- **验收标准**：
  - AC-1：GIVEN 父任务有 3 子任务 1 完成 WHEN 再完成 1 子任务 THEN 父任务子进度显示 2/3（来源：场景-父任务进度随子任务更新 / R16）
  - AC-2：GIVEN 子任务全完成 WHEN 查看父任务 THEN 父任务不自动完成（来源：R16 边界）

### S-07 项目进度（完成率）

- **技术规格**：聚合查询：项目已完成任务数/总任务数（R5）；无任务时进度为空/0 不报错。
- **验收标准**：
  - AC-1：GIVEN 项目下 4 任务 1 完成 WHEN 再完成 1 THEN 进度 25%→50%（来源：场景-项目进度随任务完成更新 / R5）
  - AC-2：GIVEN 项目无任务 WHEN 查询进度 THEN 返回 0 不报错（来源：R5 边界）

### S-08 下一步行动 + 卡住检测

- **技术规格**：Project 表 next_action_task_id / next_action_text 字段；卡住检测逻辑：status=active 且无 next_action → stuck。
- **验收标准**：
  - AC-1：GIVEN 活跃项目无下一步 WHEN 打开项目列表 THEN 显示「卡住」（来源：场景-活跃项目无下一步被标记卡住 / R7）
  - AC-2：GIVEN 活跃项目卡住 WHEN 设置下一步行动 THEN 卡住消失（来源：场景-设了下一步行动后解除卡住 / R7）
  - AC-3：GIVEN 暂停/Someday/已完成/归档项目 WHEN 检测卡住 THEN 不参与检测（来源：R7 边界）

### S-09 干系人 + 沟通记录

- **技术规格**：`server/routes/stakeholders.ts` 实现干系人 CRUD + 沟通记录 CRUD（stakeholders/communication_logs）。
- **验收标准**：
  - AC-1：GIVEN 项目存在 WHEN 新增干系人（姓名/角色/影响力/预期）THEN 干系人出现在项目干系人列表（来源：场景-在项目下新增干系人 / R11）
  - AC-2：GIVEN 干系人存在 WHEN 追加沟通记录 THEN 记录默认当前时间戳且可改日期（来源：场景-记录一次沟通 / R12）
  - AC-3：GIVEN 干系人有沟通记录 WHEN 删除干系人 THEN 沟通记录级联删除（来源：场景-删除干系人连带沟通记录 / R19）

### S-10 项目进展记录（活动日志）

- **技术规格**：`server/routes/logs.ts` 实现进展记录 CRUD（progress_logs），按 date 倒序。
- **验收标准**：
  - AC-1：GIVEN 项目存在 WHEN 录入「做了什么」THEN 记录默认当前时间追加（来源：场景-追加进展记录 / R13）
  - AC-2：GIVEN 录入进展 WHEN 改日期为昨天 THEN 记录按昨天日期落入时间线（来源：场景-补录历史 / R13）
  - AC-3：GIVEN 多条进展记录 WHEN 查询 THEN 按 date 倒序展示（来源：R13）

### S-11 智能清单（今天/本周/全部）

- **技术规格**：`server/routes/tasks.ts` 查询参数支持过滤：today（date=今天）、week（本周一至周日）、all；本地时区（宪章第二条）；逾期判定。
- **验收标准**：
  - AC-1：GIVEN 今天 D，任务 A(date=D) 与 B(date=D+1) WHEN 查今天 THEN 只返回 A（来源：场景-今天清单只含今天任务 / R8）
  - AC-2：GIVEN 本周 W，任务 A(本周) 与 B(下周) WHEN 查本周 THEN 只返回 A（来源：场景-本周清单按自然周划分 / R9）
  - AC-3：GIVEN 任务 date<今天 且未完成 WHEN 查清单 THEN 标记逾期（来源：场景-逾期任务高亮 / R10）
  - AC-4：GIVEN 今天/本周清单 WHEN 查 WHEN 含已完成任务 THEN 返回已完成（来源：场景-已完成任务在清单中可见 / R8b）

### S-12 前端框架与全局导航

- **技术规格**：`web/src/` 布局：Sidebar（收件箱/今天/本周/全部/项目列表/新建项目）+ 内容区；路由（react-router）：/inbox /today /week /all /projects /project/:id；API 客户端 `web/src/api/`；视觉方向落地（Tailwind 或 CSS 变量，主色 #3B82F6）。
- **验收标准**：
  - AC-1：GIVEN 打开应用 WHEN 加载 THEN 左侧导航展示全部清单与项目入口
  - AC-2：GIVEN 点击某清单 WHEN 切换 THEN 内容区更新且当前项高亮（来源：PAGES 全局框架）
- **依赖**：S-02, S-03（API 客户端依赖项目/任务端点）

### S-13 清单视图页（收件箱/今天/本周/全部）

- **技术规格**：`web/src/views/` 清单视图模板（TaskRow + TaskEditorModal + EmptyState）；复用组件 TaskRow/TaskEditorModal/PriorityBadge/StatusBadge/EmptyState。
- **验收标准**：
  - AC-1：GIVEN 清单有任务 WHEN 渲染 THEN 展示勾选框/标题/优先级/日期/标签/项目/子进度（来源：PAGES 页面1）
  - AC-2：GIVEN 清单无任务 WHEN 渲染 THEN 显示空状态引导（来源：PAGES 空状态）
  - AC-3：GIVEN 点击勾选框 WHEN 切换 THEN 任务完成态更新且已完成后划线置灰（来源：R2 + R8b）

### S-14 项目列表页

- **技术规格**：`web/src/views/projects` 项目卡片网格 + 筛选（状态/分组）+ ProjectCard 组件；卡住标记。
- **验收标准**：
  - AC-1：GIVEN 有项目 WHEN 渲染列表 THEN 展示名称/颜色/进度/下一步/卡住标记（来源：PAGES 页面2）
  - AC-2：GIVEN 归档项目 WHEN 主列表查看 THEN 不可见，归档筛选下可见（来源：场景-归档项目从主列表消失 / R4）
  - AC-3：GIVEN 活跃项目无下一步 WHEN 列表 THEN 显示卡住徽标（来源：场景-活跃项目无下一步被标记卡住 / R7）

> **维护变更 `20261213-002`**：新增关注标记（`Project.pinned`）与行内新建/编辑交互；侧栏只展示关注 + 卡住的项目。[查看记录](changes/chg-20261213-002-侧栏项目聚焦与行内新建.md)

- **补充验收标准（20261213-002）**：
  - AC-4：GIVEN 项目未关注且不卡住 WHEN 查看侧栏 THEN 不出现在侧栏「项目」区（来源：R7b）
  - AC-5：GIVEN 项目已标记关注 WHEN 查看侧栏 THEN 出现在侧栏「项目」区并带星标标识（来源：R7b）
  - AC-6：GIVEN 项目处于卡住状态 WHEN 查看侧栏 THEN 出现在侧栏「项目」区并带卡住标记（来源：R7b）
  - AC-7：GIVEN 在项目页点击新建项目 WHEN 输入名称并回车 THEN 项目创建并出现在列表中，全程无模态弹窗（来源：PAGES 页面2 新建项目区块）
  - AC-8：GIVEN 点击顶栏收起侧栏 WHEN 侧栏折叠 THEN 清单侧栏宽度归零、图标窄栏保留，按钮图标切换为展开形态（来源：PAGES 全局框架 侧栏折叠）

### S-15 项目详情页（头部 + 列表视图）

- **技术规格**：`web/src/views/project/` 项目头部（名称/状态/进度/下一步/干系人数/进展数）+ 视图切换 Tab（先做列表）+ 列表视图。
- **验收标准**：
  - AC-1：GIVEN 进入项目详情 WHEN 渲染 THEN 头部展示项目信息与下一步行动（来源：PAGES 页面3）
  - AC-2：GIVEN 切换状态 WHEN 选择新状态 THEN 项目状态更新（来源：R3 生命周期）
  - AC-3：GIVEN 项目任务 WHEN 列表视图 THEN 只显示该项目任务（来源：R14/R15）

> **维护变更 `20261213-003`**：项目管理维度（干系人/进展记录/备注）上移至项目头部下方，用标签页一次只展开一个，整体可折叠。[查看记录](changes/chg-20261213-003-项目详情页信息架构重排.md)

- **补充验收标准（20261213-003）**：
  - AC-4：GIVEN 进入项目详情 WHEN 渲染 THEN 干系人/进展记录/备注位于项目头部下方，不出现在任务列表下方（来源：PAGES 页面3 项目信息区）
  - AC-5：GIVEN 项目信息区有多个维度 WHEN 查看 THEN 任一时刻只展开一个维度，标签上带计数徽标（来源：PAGES 页面3 项目信息区）
  - AC-6：GIVEN 信息区已展开 WHEN 点折叠按钮 THEN 信息区收起为单条标签栏，任务列表占据首屏（来源：PAGES 页面3 项目信息区）

### S-16 看板视图（三列拖拽）

- **技术规格**：`web/src/views/project/kanban` KanbanBoard 组件 + @dnd-kit 拖拽；拖拽 = PATCH status。
- **验收标准**：
  - AC-1：GIVEN 项目任务 WHEN 看板视图 THEN 三列（待办/进行中/已完成）展示任务（来源：PAGES 页面3 + 规则 R2）
  - AC-2：GIVEN 拖拽任务到「已完成」列 WHEN 释放 THEN 任务状态变 done（来源：场景-在看板拖拽任务到已完成列，PRD 7.1 流程图）

### S-17 日历视图（月/周）

- **技术规格**：`web/src/views/project/calendar` CalendarView 组件，月/周切换，有日期任务按日期排布，点击查看/编辑。
- **验收标准**：
  - AC-1：GIVEN 有日期任务 WHEN 日历月视图 THEN 按日期排布（来源：PAGES 页面3）
  - AC-2：GIVEN 切换周/月 WHEN 切换 THEN 视图更新（来源：PAGES 页面3）
  - AC-3：GIVEN 无日期任务 WHEN 日历 THEN 不显示在日历（来源：PRD 6.日历-有日期的任务按日期排布）

### S-18 干系人面板 + 沟通记录时间线

- **技术规格**：`web/src/views/project/stakeholders` StakeholderPanel 组件；干系人列表 + 沟通记录时间线 + 新增/追加模态框。
- **验收标准**：
  - AC-1：GIVEN 项目 WHEN 干系人面板 THEN 展示干系人列表（来源：PAGES 页面3）
  - AC-2：GIVEN 点击干系人 WHEN 展开 THEN 展示沟通记录时间线（来源：R12）
  - AC-3：GIVEN 追加沟通记录 WHEN 保存 THEN 时间线更新且可改日期（来源：场景-记录一次沟通 / R12）

### S-19 进展记录时间线

- **技术规格**：`web/src/views/project/progress` ProgressTimeline 组件；录入框 + 倒序时间线 + 改日期。
- **验收标准**：
  - AC-1：GIVEN 项目 WHEN 进展面板 THEN 时间线倒序展示（来源：R13）
  - AC-2：GIVEN 录入「做了什么」WHEN 保存 THEN 时间线追加（来源：场景-追加进展记录 / R13）

### S-20 项目备注（Markdown）

- **技术规格**：`web/src/views/project/notes` 备注编辑区（Markdown 预览，轻量实现）。
- **验收标准**：
  - AC-1：GIVEN 项目 WHEN 编辑备注 THEN 保存后 Project.notes 更新（来源：PRD 10.备注 / 数据契约 Project.notes）

---

## 跨产物一致性自检（交付规划师初检）

- 需求覆盖：PRD 第二部分 10 项能力 + 第四部分 R1-R20 规则均被 Story 覆盖（S02-S20 对应）。
- 术语一致：状态枚举（todo/doing/done、active/paused/someday/completed/archived）与 PRD 第五部分一致。
- 依赖顺序：数据层 → CRUD → 状态/进度/卡住 → 前端框架 → 各视图，无循环依赖。
