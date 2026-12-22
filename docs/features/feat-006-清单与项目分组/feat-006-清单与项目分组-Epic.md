# feat-006 清单与项目分组 — 原子任务清单（Epic）

> 功能 ID：feat-006
> 状态：待总编确认开始开发
> 依据：`docs/features/feat-006-清单与项目分组/feat-006-清单与项目分组-PRD.md`（已批准设计）、`docs/features/feat-006-清单与项目分组/prototypes/页面盘点.md` 与已确认原型（projects.html、list.html）。
> Epic：日常散装待办进入无终点语义的清单（工作事务/生活事务），项目按分组组织、目录页一屏可扫读 10+ 项目，收集箱回归中转站定位。

## 范围

- 覆盖 PRD 第二部分 C1–C7 全部功能点与第四部分 R1–R7 全部场景。
- 不覆盖：项目→清单转换、清单看板/折叠/分组管理实体（PRD「明确不做」）。
- 红线：TDD（宪章第二条 MUST）——每个 Story 先有失败测试；`user_version` 3 → 4 迁移前备份（宪章第四条 MUST）。

## Story 依赖顺序

```
S-01 数据契约（kind 列 + 迁移）
  ├─ S-02 服务端 kind 条件化（stuck/留痕/字段拒绝）
  │    └─ S-03 侧栏清单分区与创建/编辑/删除
  │         └─ S-04 清单页与快速添加归属
  │              └─ S-07 跨模块回归
  ├─ S-05 归属下拉与日历筛选分区
  └─ S-06 项目列表页行式化与分组
       └─ S-07
```

---

## S-01：数据契约——projects.kind 列与版本迁移（PRD 第五部分）

- **依赖**：无。
- **用户结果**：旧数据完整保留；容器获得 kind 判别字段，为服务端条件逻辑提供基础。
- **原型映射**：无直接页面；支撑全部后续 Story。
- **技术规格**：
  - `server/db.ts`：`SCHEMA` 的 `projects` 建表加 `kind TEXT NOT NULL DEFAULT 'project'`；`migrateToLatest` 内追加幂等迁移（`PRAGMA table_info(projects)` 检查列已存在则跳过）+ `user_version = 4`，与既有 3 个迁移同一事务。
  - `shared/types.ts`、`web/src/types.ts`：`Project` 加 `kind: "project" | "list"`；导出 `ContainerKind`。
  - `server/routes/projects.ts`：GET 列表/详情响应自然携带 `kind`（SELECT * 已覆盖，无需额外逻辑）。
  - `POST /api/projects`：接受 `kind`（白名单 `"project" | "list"`，缺省 `"project"`）与 `group_name`（trim、空归 null、≤30 字符，超出 400 `group_name too long`）；创建 `kind='list'` 时忽略且不写入任何项目语义字段。
- **验收标准**：
  - AC-1 GIVEN 版本 3 的磁盘数据库 WHEN 启动 THEN 备份并校验后，事务内新增 `kind` 列且 `user_version=4`，存量项目读出 `kind='project'`、`group_name` 原值保留；重复启动不重复迁移。（来源：PRD 第五部分「数据库生命周期与迁移」）
  - AC-2 GIVEN 备份或迁移失败 WHEN 启动 THEN 拒绝启动，原库可从备份恢复。（来源：PRD 第七部分约束）
  - AC-3 GIVEN POST `/api/projects` 带 `kind:'list'` WHEN 校验 THEN 仅写入 name/color/icon/kind/status('active')，goal/notes/initiatives/due_date/next_action_* 均 NULL、pinned=0。（来源：规则 R1 场景-创建清单）
  - AC-4 GIVEN `group_name` 为 31 个字符或纯空格 WHEN 提交 THEN 400 `group_name too long` / 空格 trim 后归 null。（来源：规则 R6 场景-分组名超长、边界-分组名仅空格）
  - AC-5 GIVEN `kind` 为 `'task'` 或非字符串 WHEN 提交 THEN 400 `invalid kind`。（来源：PRD 第五部分输入校验规则）

---

## S-02：服务端 kind 条件化——stuck、留痕与语义字段拒绝（PRD R2 + 第五部分）

- **依赖**：S-01。
- **用户结果**：清单不产生卡住徽标、完成清单任务不留痕、无法通过 API 给清单注入推进语义——健康度信号只属于项目。
- **原型映射**：原型侧栏中清单行无 ⚠ 图标（projects.html）。
- **技术规格**：
  - `server/routes/projects.ts`：GET 列表 `stuck` 计算加 `kind='project'` 条件；`/api/projects/:id/stuck` 对 `kind='list'` 恒返回 `{stuck:false}`；`/api/projects/:id/progress` 对 `kind='list'` 返回 409 或固定 `{done:0,total:0,percent:0}`（取 405 语义错误，实现按测试定稿）；PATCH 白名单 `allowed` 对 `kind='list'` 的行拒绝 `goal/initiatives/notes/due_date/next_action_task_id/next_action_text/pinned/status/group_name`，返回 400。
  - `server/routes/tasks.ts`：任务完成自动留痕分支加容器 kind 查询——`existing.project_id != null` 时读容器行，仅 `kind='project'` 写进展记录；`kind='list'` 只更新状态。删除任务的 `next_action_task_id` 清理逻辑不变（清单行恒 NULL 天然无引用）。
  - 测试：`tests/feat006-kind-semantics.test.ts`。
- **验收标准**：
  - AC-1 GIVEN 清单下有未完成任务且无下一步 WHEN GET `/api/projects` THEN 该清单 `stuck=false`，不进入任何「需要关注」筛选。（来源：规则 R2 场景-清单不产生卡住）
  - AC-2 GIVEN 清单任务勾选完成 WHEN PATCH `/api/tasks/:id {status:'done'}` THEN 任务状态更新且 `progress_logs` 无新记录；同一操作在项目容器下行为不变（自动留痕照常）。（来源：规则 R2 场景-完成清单任务不写进展记录）
  - AC-3 GIVEN PATCH 清单 id 带 `{goal:'x'}` 或 `{pinned:1}` 或 `{status:'paused'}` WHEN 提交 THEN 400，字段未写入。（来源：PRD 第五部分清单行约束、PRD 安全清单-越权防护）
  - AC-4 GIVEN 清单下 10 条任务 8 条完成 WHEN 调进度端点 THEN 不产生项目进度语义（按 S-02 技术规格定稿的行为返回）。（来源：规则 R2 场景-清单无进度）
  - AC-5 GIVEN 项目容器 WHEN 同批回归 THEN stuck 判定、自动留痕、下一步清理与改动前一致。（来源：回归约束）

---

## S-03：侧栏清单分区与创建/编辑/删除（PRD C1/C4/C5）

- **依赖**：S-01、S-02。
- **用户结果**：侧栏出现「清单」分区，可新建、编辑、删除清单；关注项目区不再出现清单。
- **原型映射**：`prototypes/projects.html` 侧栏（清单分区、行内表单、行操作）。
- **技术规格**：
  - `web/src/components/Sidebar.tsx`：智能清单组与项目组之间插入清单分区；清单行复用 `sidebar-item` NavLink 模式（`to=/list/:id`，aria/键盘可达性平移）；标题旁＋展开行内表单；行 hover 编辑/删除按钮（模式对齐标签行）；「关注项目」过滤加 `p.kind === 'project'`。
  - `web/src/components/ListCreateForm.tsx`（新增）或并入 Sidebar 行内状态：名称（≤80）+ `ProjectIconPicker` + `ProjectThemePicker` 复用组件；提交 `POST /api/projects {kind:'list'}`；空名称禁用；失败保留输入显示错误可重试；Esc 取消。编辑态 PATCH（`name/color/icon` 均在允许列表）。
  - `web/src/styles.css`：清单分区样式（沿用原型增量段）。
  - 测试：`tests/feat006-sidebar-lists.test.ts`（组件级渲染 + 交互）。
- **验收标准**：
  - AC-1 GIVEN 清单已存在 WHEN 渲染侧栏 THEN 分区顺序为智能清单→清单→项目→标签，清单行显示图标/名称/颜色点，无星标无 ⚠ 无计数。（来源：PRD C5、原型 sidebar.md）
  - AC-2 GIVEN 侧栏清单区点＋ 填「工作事务」选图标与色 WHEN 创建 THEN 清单出现在分区且刷新后仍在；创建请求 `kind='list'`。（来源：规则 R1 场景-创建清单）
  - AC-3 GIVEN 名称空或仅空格 WHEN 尝试提交 THEN 按钮禁用不发请求。（来源：规则 R1 场景-空名称禁止创建）
  - AC-4 GIVEN 提交失败 WHEN 查看表单 THEN 输入与选择保留、显示错误、可重试或取消；取消不产生数据。（来源：规则 R1 场景-创建失败）
  - AC-5 GIVEN 清单「测试清单」下有 3 条任务 WHEN 确认删除 THEN 清单与任务一并删除，侧栏即时刷新；取消则原样保留。（来源：规则 R4 两个场景）
  - AC-6 GIVEN kind='list' 容器 WHEN 关注项目过滤 THEN 清单不出现（即使 pinned 被伪造为 1）。（来源：PRD C5）
  - AC-7 GIVEN 无清单 WHEN 渲染 THEN 分区显示「暂无清单」。（来源：页面文件 sidebar.md 空态）

---

## S-04：清单页路由与快速添加归属（PRD C2/C3 + 页面文件 list.md）

- **依赖**：S-03。
- **用户结果**：点击清单进入 `/list/:id`，快速添加默认归属本清单，勾选完成不留痕；手输 `/project/:id`（kind=list）被重定向。
- **原型映射**：`prototypes/list.html`。
- **技术规格**：
  - `web/src/App.tsx`：新增路由 `/list/:id`（渲染清单页组件）。
  - `web/src/views/ListView.tsx`：加可选 `projectId` prop——load 走 `?project_id=` 查询；快速添加 `POST /api/tasks {title, project_id: projectId}`；标题/图标取容器对象（App 传入或组件自取 `/api/projects`）。
  - `web/src/views/ProjectDetailView.tsx`：加载项目后 `kind==='list'` 则 `navigate('/list/'+id, {replace:true})`。
  - 清单页不渲染进度/状态/看板/概览（ListView 本就不含，验证不回归）。
  - 测试：`tests/feat006-list-view.test.ts`（路由、快速添加归属、重定向）。
- **验收标准**：
  - AC-1 GIVEN 清单「工作事务」存在 WHEN 点击侧栏清单行 THEN 进入 `/list/:id`，页面标题为容器名+图标，面包屑「清单 › {名称}」。（来源：页面文件 list.md）
  - AC-2 GIVEN 位于清单页 WHEN 快速添加栏输入「回复客户邮件」回车 THEN 任务创建且 `project_id=清单id`，出现在列表，无需手选归属。（来源：规则 R3 场景-清单页快速添加）
  - AC-3 GIVEN 浏览器手输 `/project/{清单id}` WHEN 加载 THEN 重定向到 `/list/{id}`，不渲染项目详情。（来源：页面文件 list.md 交互去向）
  - AC-4 GIVEN 清单页 WHEN 勾选完成任务 THEN 行划线且无进展记录反馈。（来源：规则 R2 场景）
  - AC-5 GIVEN 清单页任务 WHEN 打开详情面板切归属到项目 THEN 任务从本清单页消失（现有行为不回归）。（来源：规则 R3 场景-任务移入清单的反向）
  - AC-6 GIVEN 智能清单「今天」快速添加不选归属 WHEN 创建 THEN 任务 `project_id=NULL` 进收集箱（R5 不回归）。（来源：规则 R5）

---

## S-05：任务详情归属下拉与日历筛选分区（PRD C3 + 页面文件 assignee-select.md / calendar-filters.md）

- **依赖**：S-01（可与 S-03/S-04 并行）。
- **用户结果**：任务归属下拉按「收集箱→清单区→项目区」排列；日历筛选菜单按 kind 分组。
- **原型映射**：`prototypes/list.html` 详情面板。
- **技术规格**：
  - `web/src/components/TaskDetailPanel.tsx`：归属 `<select>` 加两个 `<optgroup>`（清单在前、项目在后），选项来自 projects 按 kind 分组；保存路径不变（`PATCH project_id`）。
  - `web/src/components/calendar/CalendarFilters.tsx`：菜单加「清单/项目」小节标题；收集箱保持独立项置顶；选中逻辑（`projectIds` 数组）不变。
  - 测试：`tests/feat006-assign-groups.test.ts`。
- **验收标准**：
  - AC-1 GIVEN 存在清单与项目 WHEN 展开归属下拉 THEN 选项顺序为收集箱、清单组（各清单）、项目组（各项目）。（来源：PRD C3、页面文件 assignee-select.md）
  - AC-2 GIVEN 收集箱任务「交电费」 WHEN 归属切换为清单「生活事务」 THEN 任务从收集箱消失、出现在清单页；「所有」计数包含它。（来源：规则 R3 场景-任务移入清单）
  - AC-3 GIVEN 清单与项目同名「工作事务」 WHEN 查看下拉 THEN 清单项在清单组、项目项在项目组，可区分。（来源：边界-清单与项目同名）
  - AC-4 GIVEN 日历筛选菜单 WHEN 打开 THEN 按清单/项目分节显示，勾选清单后日历仅显示该清单任务。（来源：页面文件 calendar-filters.md）
  - AC-5 GIVEN 全选 WHEN 操作 THEN 选中集合含全部清单+项目+收集箱，语义与现状一致。（来源：页面文件 calendar-filters.md 状态节）

---

## S-06：项目列表页行式化与分组渲染（PRD C6/C7 + 页面文件 projects.md）

- **依赖**：S-01（可与 S-03 并行）。
- **用户结果**：「全部项目」页从两列卡片变为按分组分区的行式列表，一屏可容纳 10+ 项目；新建/编辑项目可填分组。
- **原型映射**：`prototypes/projects.html` 主区。
- **技术规格**：
  - `web/src/views/ProjectsView.tsx`：`project-grid`/`project-card` 重构为 `group-section`/`project-row`；分组分区渲染（无分组置尾「未分组」区，组内按 pinned 优先+创建倒序）；行内元素：图标 emblem、名称、进度数字、卡住徽标、非活跃状态标签、hover 操作（星标/编辑/删除）；行键盘可达（Enter/Space 进详情）；行内编辑表单加分组输入（≤30，超长禁用提交）。
  - `web/src/components/ProjectCreateForm.tsx`：新建表单加「分组」输入（可选填）。
  - `ProjectsView` 过滤清单：`visible` 过滤加 `kind==='project'`（列表页只显示项目，PRD C7）。
  - `web/src/styles.css`：行式列表样式（沿用原型增量段）。
  - 测试：`tests/feat006-projects-rows.test.ts`（渲染分区、行交互、分组输入校验）。
- **验收标准**：
  - AC-1 GIVEN 项目 A、B 无分组、C 分组「生活项目」 WHEN 打开全部项目页 THEN C 在「生活项目」区、A、B 在末尾「未分组」区；分区可折叠。（来源：规则 R6 场景-未分组项目归位）
  - AC-2 GIVEN 新建项目填分组「工作项目」 WHEN 创建成功 THEN 该项目显示在「工作项目」区。（来源：规则 R6 场景-新建项目时设置分组）
  - AC-3 GIVEN 状态筛选「已完成」 WHEN 渲染 THEN 仅已完成项目参与分区渲染且带状态展示。（来源：规则 R6 场景-分组筛选交互）
  - AC-4 GIVEN 项目行 WHEN 点击（非按钮区）或键盘 Enter THEN 进入项目详情；悬停浮现星标/编辑/删除，星标就地切换不离开本页。（来源：规则 R7 前两个场景）
  - AC-5 GIVEN 行内编辑 WHEN 改名+换分组保存 THEN 仅该行更新并移入新分区；取消恢复原行。（来源：页面文件 projects.md 交互去向、feat-004 R8 平移）
  - AC-6 GIVEN 分组输入超 30 字符 WHEN 提交 THEN 前端禁止提交并提示。（来源：规则 R6 场景-分组名超长）
  - AC-7 GIVEN 页面加载 WHEN 渲染 THEN 行内无分组 chip、无进度条，进度以数字展示；一屏容纳 ≥10 行（1200×800 视口）。（来源：页面文件 projects.md 设计确认）
  - AC-8 GIVEN 列表页 WHEN 渲染 THEN 清单不出现在项目列表（清单目录在侧栏）。（来源：PRD C7）

---

## S-07：跨模块回归与验收收敛

- **依赖**：S-03、S-04、S-05、S-06。
- **用户结果**：既有智能清单、日历、项目详情、自动留痕、下一步、看板全部无回归；feat-006 端到端可用。
- **原型映射**：全原型流程走查。
- **技术规格**：
  - `npm test` 全量、`npm run typecheck`、`npx tsc -p web/tsconfig.json --noEmit`、`npm run build:web`。
  - 手动走查：新建清单→添加任务→勾选完成→切归属→日历筛选→项目分组→行内编辑。
- **验收标准**：
  - AC-1 GIVEN 全部 feat-001~005 测试 WHEN 运行 THEN 全部通过（无回归）。
  - AC-2 GIVEN typecheck 与 build WHEN 运行 THEN 零错误通过。
  - AC-3 GIVEN 手动走查清单全流程 WHEN 执行 THEN PRD R1–R7 场景逐条可复现。

---

## 跨产物一致性检查记录（2026-12-21，质量审查官）

- 需求覆盖率：PRD 第二部分 C1–C7、第四部分 R1–R7 场景与边界表逐条映射至 S-01–S-07，覆盖率 100%；无零覆盖需求、无无溯源 AC。
- 术语一致性：PRD/PAGES/Epic 均使用「清单（kind='list'）」「分组（group_name）」「行式列表」「卡住（stuck）」，无漂移；数据契约字段名与 Epic 技术规格一致（kind、group_name、project_id）。
- 依赖顺序：S-01 → S-02 → {S-03, S-05, S-06} → S-04 → S-07，无环、被依赖者在前；Epic 引用的页面/组件均在页面盘点.md 任务清单中。
- 检查结论：通过，无问题项。
