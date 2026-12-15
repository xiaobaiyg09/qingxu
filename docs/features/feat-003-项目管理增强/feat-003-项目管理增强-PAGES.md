# 项目管理增强：页面信息架构

> 功能 ID：feat-003
> 关联 PRD：[feat-003-项目管理增强-PRD.md](./feat-003-项目管理增强-PRD.md)
> 状态：跨产物一致性检查通过
> 页面方案：项目详情新增第四个「项目管理」视图

## 一、页面清单与路由地图

| 页面 | 路由 | 页面职责 | 来源 |
|---|---|---|---|
| 项目列表 | /projects | 查看生命周期、健康度和推进信号，进入项目或新建项目 | 现有页面增强 |
| 领域列表 | /areas | 创建、编辑、归档领域，查看领域下项目和长期任务 | 新增 |
| 领域详情 | /area/:id | 查看归属领域的项目与项目外长期任务 | 新增 |
| 项目详情·待办列表 | /project/:id?view=list | 在项目内处理任务列表 | 保留现有视图 |
| 项目详情·看板 | /project/:id?view=kanban | 按任务状态推进任务 | 保留现有视图 |
| 项目详情·日历 | /project/:id?view=calendar | 查看和调整项目任务排期 | 保留现有视图 |
| 项目详情·项目管理 | /project/:id?view=management | 管理项目方向、计划、健康度、风险、阻塞、等待与历史 | 新增第四视图 |

view 是项目详情内部的视图状态；直接访问 /project/:id 时默认保持现有待办列表，不创建独立项目详情路由。

### 导航关系

```mermaid
flowchart LR
  Shell[全局应用框架]
  Shell --> Projects[/projects 项目列表]
  Shell --> Areas[/areas 领域列表]
  Areas --> AreaDetail[/area/:id 领域详情]
  Projects --> Project[/project/:id 项目详情]
  AreaDetail --> Project
  Project --> List[待办列表]
  Project --> Kanban[看板]
  Project --> Calendar[日历]
  Project --> Management[项目管理]
  Management --> Task[任务详情]
  Management --> Stakeholder[干系人沟通记录]
```

### 全局框架

- **左侧图标栏**：保留现有窄栏和 SVG 图标；不使用 Emoji 作为操作图标。
- **清单侧栏**：保留收集箱、今天、本周、所有、全部项目和关注项目；新增「领域」入口。关注项目仍只展示星标或需关注项目。
- **顶部栏**：项目列表显示标题和新建入口；领域页显示领域名和新建入口；项目详情显示颜色点、项目名、生命周期、健康度和下一步摘要。
- **内容区**：延续现有暗色内容区。项目详情四个视图共享项目头部。
- **页脚**：不新增固定页脚，避免压缩任务和时间线空间。

## 二、逐页信息架构

### 1. 项目列表 /projects

**页面职责**：查看项目生命周期、健康度和推进信号，进入项目或新建项目。

**布局类型**：侧栏 + 内容区；项目卡片列表。

| 区块 | 用途 | 数据来源 | 组件 | 交互 |
|---|---|---|---|---|
| 页面工具栏 | 页面标题、侧栏控制、排序/筛选 | Project.status、Project.health_status、Project.updated_at | Topbar、按钮组 | 切换侧栏；打开筛选与排序 |
| 生命周期筛选 | 按 active、paused、someday、completed、archived 过滤 | Project.status | Tabs | 切换生命周期；归档只在归档筛选出现 |
| 领域筛选 | 按领域过滤项目，支持未归属 | Project.area_id、Area.id、Area.name | Select/Popover | 选择领域；进入领域详情 |
| 项目卡片 | 名称、领域、生命周期、健康度、任务完成率、目标日期偏差、下一步、风险/阻塞/等待数 | Project；Task；Milestone；ProjectRisk；ProjectBlocker；WaitingItem | Card | 点击进入项目详情；星标；编辑；点击事实信号跳到项目管理视图相应区块 |
| 行内新建 | 轻量创建项目 | Project.name | Inline form | Enter 创建；取消收起；创建后进入项目详情 |

需关注信号按 PRD R33 只从有效下一步任务、未解除阻塞和 7 个本地日历日无项目活动计算；目标/里程碑日期偏差单独显示，不作为 R33 卡住信号。依据 Project.next_action_task_id、Task.status/due_date、ProjectBlocker、ProjectEvent.occurred_at、ProgressLog.created_at/updated_at、CommunicationLog.created_at/updated_at 派生，不新增信号实体。

**页面状态**

- 空：显示「还没有项目」和「新建项目」按钮，说明只需项目名称即可开始。
- 加载：项目卡片显示骨架；筛选栏可见但暂不可提交。
- 错误：显示「项目加载失败」和重试；保留上次成功结果。
- 成功：展示筛选后项目卡片。状态同时用文字和图标表达，不只依赖颜色。

**响应式要点**：桌面端 2–3 列卡片，窄屏降为单列；移动端筛选收进抽屉，健康度和下一步保留在卡片首屏；不使用会横向溢出的项目宽表格。

### 2. 领域列表 /areas

**页面职责**：维护长期责任领域并进入领域详情。

**布局类型**：侧栏 + 内容区；列表或卡片。

| 区块 | 用途 | 数据来源 | 组件 | 交互 |
|---|---|---|---|---|
| 页面工具栏 | 显示标题和新建领域 | Area | Topbar、按钮 | 新建领域 |
| 领域筛选 | 切换活动/已归档领域 | Area.archived_at | Tabs | 默认隐藏归档；可查看和恢复 |
| 领域列表 | 显示名称、项目数、长期任务数、最近活动时间 | Area；Project.area_id；Task.area_id；ProjectEvent.occurred_at；ProgressLog.created_at/updated_at；CommunicationLog.created_at/updated_at | List/Card | 打开领域详情；编辑名称/备注；归档/恢复 |
| 领域表单 | 维护名称和备注 | Area.name、Area.notes | Inline form/Drawer | 失焦校验唯一名称；重名保留输入并提示 |

**页面状态**

- 空：显示领域用途说明和「新建领域」。
- 加载：领域列表骨架。
- 错误：显示原因和重试。
- 成功：显示活动领域；归档领域不混入默认列表。

**响应式要点**：桌面端显示名称、项目数、长期任务数和最近活动；移动端改为卡片属性行，编辑表单用底部抽屉。

### 3. 领域详情 /area/:id

**页面职责**：按领域查看项目与项目外长期任务，不计算领域进度。

**布局类型**：侧栏 + 内容区；分组列表。

| 区块 | 用途 | 数据来源 | 组件 | 交互 |
|---|---|---|---|---|
| 领域头部 | 名称、备注、归档状态 | Area.id、Area.name、Area.notes、Area.archived_at | Header、Badge | 编辑；归档/恢复；返回领域列表 |
| 项目分组 | 显示该领域下项目 | Project.area_id、Project.status、Project.health_status | ProjectList/Card | 打开项目详情管理视图；按生命周期/健康度筛选 |
| 长期任务分组 | 显示 project_id 为空且 area_id 为当前领域的任务 | Task.project_id、Task.area_id、Task.status、Task.due_date | TaskList | 打开任务详情；完成/改期/移出领域 |
| 归类引导 | 无项目或长期任务时提供归类入口 | Area、Project、Task | Hint/EmptyState | 进入对应项目或任务 |

**页面状态**

- 空：项目和长期任务分别显示空态及归类入口。
- 加载：头部和两个分组显示骨架。
- 错误：领域不存在时显示返回列表入口；请求失败时提供重试。
- 成功：项目和长期任务分开显示；不出现领域完成率或「领域卡住」标签。

**响应式要点**：桌面端上下分区；移动端分组可折叠，不把项目和长期任务混成同一状态列表。

### 4. 项目详情·待办列表/看板/日历

**页面职责**：延续现有项目任务工作流；新增管理入口不改变现有三种视图。

**布局类型**：共享项目头部 + 视图标签 + 任务工作区。

| 区块 | 用途 | 数据来源 | 组件 | 交互 |
|---|---|---|---|---|
| 项目头部 | 显示名称、生命周期、健康度、进度、下一步摘要 | Project；顶层 Task；ProjectBlocker | ProjectHeader | 改生命周期/健康度；打开下一步任务；切换项目管理 |
| 视图标签 | 待办列表、看板、日历、项目管理 | 当前 view 状态 | Tabs | 切换视图；前三个视图沿用现有交互 |
| 待办列表 | 项目任务和子任务进度 | Task.parent_id、Task.status、Task.priority、Task.due_date | TaskList/TaskRow | 完成、编辑、设为下一步、开任务详情 |
| 看板 | 按 todo/doing/done 推进任务，提示 WIP 上限 | Task.status、Project.wip_limit | KanbanBoard、WIPBadge | 拖动状态；超限时提示但不阻止 |
| 日历 | 展示项目任务排期 | Task.schedule_type、start_date、end_date、start_time、end_time | ProjectCalendarView | 查看、拖动、拉伸、开任务详情 |

**页面状态**

- 空：待办列表显示添加任务；看板显示三列空态；日历说明暂无项目排期。
- 加载：项目头部和当前视图显示骨架，不误显示 0% 或正常健康度。
- 错误：项目加载失败时可重试；任务区失败不隐藏项目头部。
- 成功：三种现有视图和交互不变；头部只显示项目管理摘要。

**响应式要点**：桌面任务详情可停靠右侧；移动端详情全屏或底部抽屉；看板可横向滚动；日历沿用现有移动适配。

### 5. 项目详情·项目管理 /project/:id?view=management

**页面职责**：集中管理项目方向、计划、健康度、风险、阻塞、等待和项目活动历史。

**布局类型**：共享项目头部 + 双栏管理面板 + 全宽时间线；窄屏转为单列折叠。

| 区块 | 用途 | 数据来源 | 组件 | 交互 |
|---|---|---|---|---|
| 管理视图头部 | 生命周期、健康度、原因、需关注信号、下一步任务 | Project.status、health_status、health_reason、next_action_task_id；ProjectBlocker；ProjectEvent | ManagementHeader、StatusBadge、SignalList | 改状态/健康度；必填原因；选或快建下一步任务；跳转信号来源 |
| 项目方向 | 编辑目标、纳入范围、不做事项、完成定义 | Project.goal、scope_in、scope_out、completion_definition | Form、Textarea | 编辑、保存、取消；失败保留输入并重试 |
| 计划与基线 | 当前目标日期、原计划、偏差、改期历史 | Project.due_date、baseline_due_date、ProjectEvent.before_json、after_json、reason | DateField、DeltaBadge、HistoryList | 普通改期与重设基线分开操作；填写原因 |
| WIP 与任务推进 | 进行中任务数/上限、超限提醒 | Task.status、Project.wip_limit | Metric、WIPBadge | 设置/清除上限；点击进入看板 |
| 里程碑 | 名称、说明、目标日期、基线、状态、排序、完成时间 | Milestone.project_id、name、description、target_date、baseline_target_date、status、sort_order、completed_at | MilestoneList、InlineForm | 新建、编辑、完成、取消、恢复、改期 |
| 风险 | 未处理/处理中/已解除记录和复查日期 | ProjectRisk.project_id、description、impact、mitigation、review_date、status、resolved_at | RiskList、StatusSelect、DateField | 新建、编辑、改状态、复查；到期显示事实提醒 |
| 阻塞 | 项目级或任务级阻塞的原因、解除条件、预计解除时间 | ProjectBlocker.project_id、task_id、reason、resolution_condition、expected_resolution_at、status | BlockerList、TaskLink、StatusSelect | 新建、选关联任务、解除/重新打开；点击任务进详情 |
| 等待事项 | 对象、等待内容、预计回复日、跟进日、结果 | WaitingItem.project_id、stakeholder_id、waiting_for、item、expected_response_date、follow_up_date、status、outcome | WaitingList、StakeholderSelect、DateFields | 新建、关闭、重开、写结果；到期显示提醒 |
| 干系人联系节奏 | 干系人、渠道、联系间隔、最近沟通、下次联系日 | Stakeholder.name、preferred_channel、contact_interval_days；CommunicationLog.date | StakeholderCadence、CommunicationTimeline | 设置/清除间隔；记录沟通；查看历史 |
| 活动时间线 | 合并手工记录和系统事件，支持来源追溯 | ProgressLog、CommunicationLog、ProjectEvent.occurred_at、event_type、summary、entity_type、entity_id | ProjectTimeline、SourceLink | 按类型筛选；打开来源；编辑/删除手工记录；保留删除事件 |

**页面状态**

- 空：各区块显示短引导，例如补目标、加里程碑、记风险；不显示空白大面板。方向信息为空不影响任务操作。
- 加载：头部、卡片、时间线分别显示骨架；加载完成前不显示「正常」健康度。
- 错误：单区块失败只替换该区块，显示错误和重试；其他区块仍可用。
- 成功：事实信号、人工健康度判断、历史事件分层呈现；状态同时显示颜色、文字和图标。

**响应式要点**

- 桌面端方向与计划置顶；里程碑、风险、阻塞、等待和干系人采用两列卡片；时间线全宽。
- 宽度低于 900px 时单列排列：健康度与下一步 → 方向与计划 → 阻塞/等待 → 里程碑/风险 → 干系人 → 时间线。
- 移动端区块可折叠，默认展开健康度和下一步；保存操作保持可见。
- 时间线来源用文字链接和可访问标签，不仅用颜色区分。

## 三、组件清单

项目详情中的待办列表、看板和日历继续复用现有组件；新增组件仅用于管理能力。

| 组件 | 用途 | 输入 | 内部行为 |
|---|---|---|---|
| ProjectHeader | 项目名称、生命周期、健康度、进度、下一步摘要 | Project、进度结果、派生信号、状态回调 | 状态菜单、健康度原因编辑、下一步任务跳转 |
| ProjectViewTabs | 四种项目详情视图切换 | 当前 list/kanban/calendar/management；onChange | 同步 view 查询参数；键盘切换；保留当前视图 |
| ProjectManagementView | 承载项目管理视图的页面组件 | projectId、Project、Task、Milestone、ProjectRisk、ProjectBlocker、WaitingItem、Stakeholder、ProjectEvent、ProgressLog、CommunicationLog | 加载和协调管理区块；各区块独立加载/错误/重试 |
| AreaSelector | 项目/长期任务领域归属 | Area 列表、选中 ID、变更回调、允许未归属 | 过滤、领域创建入口、重名错误展示 |
| ProjectSignalList | 事实信号展示 | 按 PRD R33 派生的信号、跳源回调 | 显示文字和图标；点击溯源；不修改健康度 |
| ManagementSection | 管理区块外壳 | 标题、计数、折叠状态、操作入口 | 统一折叠、加载、错误和空态 |
| GoalScopeForm | 项目目标/范围/完成定义 | Project、保存/取消回调 | 表单草稿、失焦校验、保存反馈 |
| PlanBaselinePanel | 当前日期、基线、偏差和改期历史 | Project、ProjectEvent、改期/重设回调 | 区分普通改期和基线重设 |
| MilestoneList | 里程碑维护 | Milestone 列表、创建/更新回调 | 行内编辑、排序、状态和日期校验 |
| RiskList | 风险维护与复查提醒 | ProjectRisk 列表、创建/更新回调 | 状态筛选、到期提醒、失败重试 |
| BlockerList | 项目级/任务级阻塞 | ProjectBlocker 列表、Task 列表、创建/解除回调 | 关联任务、解除或重开、跳任务 |
| WaitingList | 等待和跟进 | WaitingItem、Stakeholder、创建/关闭回调 | 到期提示、关闭并写结果、重新打开 |
| StakeholderCadence | 联系间隔和沟通历史 | Stakeholder、CommunicationLog、间隔/新增沟通回调 | 计算下次联系日、提醒、记录沟通 |
| ProjectTimeline | 手工记录与项目事件 | ProjectEvent、ProgressLog、CommunicationLog、来源/编辑/删除回调 | 排序、筛选、来源跳转、删除事件反馈 |
| WipBadge | 进行中数量与上限 | doingCount、limit | 超限文字提示；点击进入看板 |
| SaveFeedback | 保存反馈 | idle/saving/saved/error、错误信息、重试回调 | 显示保存中、成功、失败和重试 |

## 四、视觉方向

### 视觉基线

UI Pro Max 对个人项目管理/生产力工具建议数据密集、深色极简、状态层级清楚。页面延续现有滴答式暗色主题，不引入玻璃拟态、渐变大背景或新组件库。

- **风格**：Dark Mode + Data-Dense + Minimalism；区块使用低对比面板，避免把个人项目页做成企业后台。
- **主题色**：背景 #1c1c1c；侧栏/轨道 #242424；主色 #4772fa；边框为白色 8%–14% 透明度；正文白色 80%；辅助文字白色 40%–60%。
- **语义色**：正常/成功 #0cce9c；有风险/提醒 #faa80c；偏离/错误 #e13e39；信息和链接使用主色。状态同时显示文字或图标，不只依赖颜色。
- **字体**：沿用系统无衬线字体栈 -apple-system、BlinkMacSystemFont、PingFang SC、Microsoft YaHei、sans-serif；不引入远程字体，保证中文小字号可读。
- **图标**：沿用现有 SVG 图标体系，线性图标为主；不用 Emoji 代替操作图标。

### 字体层级

| 层级 | 规格 | 用途 |
|---|---|---|
| 页面标题 H1 | 15–16px / 600 | 项目名、页面名 |
| 区块标题 H2/H3 | 13–14px / 600 | 管理区块、时间线标题 |
| 正文 | 13–14px / 400 | 目标、风险、任务、记录 |
| 辅助文字 | 11–12px / 400 | 日期、来源、状态说明、计数 |

### 间距和交互

- 基础间距沿用 4px 基线：4 / 8 / 12 / 16 / 22 / 24px。
- 管理区块使用 8–10px 圆角和 1px 低对比边框；不使用大阴影制造层级。
- 交互反馈采用 150–250ms 的颜色/透明度过渡，不使用造成布局跳动的缩放动画。
- 表单在失焦时校验日期、名称和必填原因；保存显示 saving → saved/error 状态。
- 项目管理区块支持键盘焦点；折叠按钮使用可读 aria-label；状态不只靠颜色表达。
- 遵循 prefers-reduced-motion，减少时间线和状态变化动画。

### 响应式总原则

- 320–767px：单列、区块折叠、任务看板横向滚动、宽表格改卡片。
- 768–1023px：侧栏可收起；管理区块单列或两列自适应。
- 1024px 以上：保留现有侧栏；项目管理使用双列区块和全宽时间线。
- 可滚动区域保留低干扰滚动条，同时保证键盘和触摸滚动反馈。
