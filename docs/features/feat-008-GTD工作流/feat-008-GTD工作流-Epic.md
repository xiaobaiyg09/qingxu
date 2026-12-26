# feat-008 GTD 工作流 — Epic 与 Story 清单

> 功能 ID：feat-008
> 状态：任务拆解完成，待跨产物一致性检查与总编确认“开始开发”。

## Epic

让用户把想到的事情先放入收件箱，再由系统逐条引导分流为项目、下一步行动、等待、参考或将来也许，并通过对应入口和日期视图持续查看。

## Story 队列

### S-01：为任务增加 GTD 去向并安全迁移存量

**用户结果**：每条任务有明确去向，旧数据保留且不会被静默判成行动。

**技术规格**：
- 修改 `server/db.ts`：`user_version` 从 4 升 5；增加 `tasks.gtd_state`、`waiting_for`、`review_date`。
- `gtd_state` 允许 `inbox/action/waiting/reference/someday`，新建任务默认 `inbox`。
- 迁移前已存在的所有任务统一迁入 `inbox`，保留 title、notes、schedule、project_id、tag 关联和完成状态。
- 修改 `shared/types.ts`、`web/src/types.ts` 同步字段。
- 使用上一版本数据库副本验证迁移和备份恢复路径。

**验收标准**：
- AC-1：GIVEN schema v4 数据库含任务、标签、排期和项目归属 WHEN 执行迁移 THEN schema 为 v5 且原业务字段和关联保持不变，所有旧任务的 `gtd_state` 为 inbox（来源：R1、迁移契约）。
- AC-2：GIVEN 当前正式库快照为空 WHEN 执行迁移 THEN 不创建伪造任务，schema 升至 v5（来源：数据库检查记录）。
- AC-3：GIVEN 迁移中途失败 WHEN 数据库初始化 THEN 事务回滚、保留迁移前备份且服务不以空库替代正式库（来源：生命周期契约）。
- AC-4：GIVEN 已成功迁至 v5 的数据库 WHEN 再次启动 THEN 不重复迁移或改变任务数据（来源：生命周期契约）。

**依赖**：无。
**原型映射**：全局数据契约；[收件箱](prototypes/pages/收件箱.md)。

### S-02：收件箱快速收集与未处理列表

**用户结果**：随时快速记录，所有新事项进入收件箱。

**技术规格**：
- 修改 `server/routes/tasks.ts`：支持 inbox 查询和新建默认 `gtd_state='inbox'`。
- 修改 `web/src/views/ListView.tsx`、`web/src/components/Sidebar.tsx`：收件箱快速输入、计数和未处理列表。
- 计数仅统计顶层未完成 inbox 任务。

**验收标准**：
- AC-1：GIVEN 用户输入非空事项 WHEN 快速保存 THEN 新 Task 进入收件箱且未自动添加项目或日期（来源：R1 收集）。
- AC-2：GIVEN 用户提交空白标题 WHEN 保存 THEN 不创建 Task，输入处显示校验信息（来源：页面规格收件箱）。
- AC-3：GIVEN 收件箱请求失败 WHEN 页面呈现错误 THEN 保留输入并允许重试（来源：R8 保存失败、页面规格收件箱）。
- AC-4：GIVEN inbox 中有顶层未完成事项 WHEN 打开收件箱 THEN 列表和未处理计数一致显示（来源：页面规格收件箱）。

**依赖**：S-01。
**原型映射**：[收件箱](prototypes/pages/收件箱.md)。

### S-03：逐条处理面板和安全状态更新

**用户结果**：用户逐条选择去向，跳过或保存失败不会丢失事项。

**技术规格**：
- 新增/修改任务分流 API：校验来源任务当前为 inbox；校验枚举和关联容器 ID；事务更新状态。
- 修改收件箱列表和新增处理面板组件：展示五个去向、上一步、稍后处理、处理中和错误状态。
- 重复提交返回既有结果或冲突，不创建重复目标。

**验收标准**：
- AC-1：GIVEN 用户打开 inbox 事项 WHEN 选择稍后处理或关闭面板 THEN 事项仍为 inbox 且字段未改变（来源：R1 跳过）。
- AC-2：GIVEN 系统推荐已有项目但用户未确认 WHEN 查看处理面板 THEN 不建立项目关联（来源：R2 未确认推荐）。
- AC-3：GIVEN 用户确认分流且 API 校验通过 WHEN 提交 THEN 状态更新到选定去向且收件箱不再显示该事项（来源：R2 确认分流）。
- AC-4：GIVEN 分流 API 保存失败 WHEN 返回错误 THEN 来源事项仍为 inbox，面板保留草稿并允许重试（来源：R8 保存失败）。
- AC-5：GIVEN 同一事项重复提交 WHEN 首次保存成功后再次提交 THEN 最多产生一个目标结果（来源：R8 重复确认）。

**依赖**：S-01、S-02。
**原型映射**：[事项处理引导](prototypes/pages/事项处理引导.md)。

### S-04：创建项目并可添加首步行动

**用户结果**：多步结果成为项目，用户可立即记录第一步或稍后补充。

**技术规格**：
- 扩展项目创建事务能力：创建 Project、可选第一条 Task，并原子完成来源事项分流。
- 项目类型限定 `kind='project'`；首步行动 `gtd_state='action'` 并关联项目。

**验收标准**：
- AC-1：GIVEN inbox 事项被确认是项目且填写名称/结果/第一步 WHEN 保存 THEN 项目和关联行动创建，来源事项移出 inbox（来源：R3 创建项目和行动）。
- AC-2：GIVEN 用户创建项目但未填写第一步 WHEN 保存 THEN 项目创建成功，来源事项移出 inbox，并提示之后补行动（来源：R3 暂无行动）。
- AC-3：GIVEN 项目事务失败 WHEN 保存 THEN 项目、首步行动和状态更新全部回滚，来源事项仍可处理（来源：R3 创建失败）。

**依赖**：S-03。
**原型映射**：[事项处理引导](prototypes/pages/事项处理引导.md)。

### S-05：行动清单和行动详情

**用户结果**：所有确定要做的单步事项都能在统一行动入口找到，无论是否有日期。

**技术规格**：
- 新增 action 列表查询，包含 `gtd_state='action'` 的顶层任务。
- 依据后续设计反馈，行动入口快速新建直接为 action；等待、参考、将来也许同样直接使用当前模块去向。已进入 action 的事项编辑支持容器归属、标签与可选日期。
- 完成状态沿用现有 Task status，不与 GTD 去向混用。

**验收标准**：
- AC-1：GIVEN 用户确认无日期事项要做 WHEN 保存 THEN 出现在行动清单但不出现在日期视图（来源：R4 无日期）。
- AC-2：GIVEN 用户确认有日期事项要做 WHEN 保存 THEN 出现在行动清单及其日期范围对应视图（来源：R4 有日期）。
- AC-3：GIVEN 行动关联某清单和标签 WHEN 在行动、清单或标签入口查看 THEN 各处显示同一 Task（来源：R7 多入口显示）。
- AC-4：GIVEN 用户完成一条行动 WHEN 更新完成状态 THEN `status` 变为 done 且 `gtd_state` 仍为 action（来源：R4 行动不依赖日期）。
- AC-5：GIVEN 用户从行动入口快速输入一条新内容 WHEN 保存 THEN 直接进入 action，不出现在收件箱（来源：R1 收集、R2 确认分流）。

**依赖**：S-03。
**原型映射**：[下一步行动](prototypes/pages/下一步行动.md)。

### S-06：等待事项与跟进信息

**用户结果**：用户能集中查看等待内容和可选跟进信息。

**技术规格**：
- 增加 waiting 查询和更新；`waiting_for`、`review_date` 可空。
- 新增等待入口，复用任务行和详情面板。

**验收标准**：
- AC-1：GIVEN 用户记录等待内容及对象 WHEN 保存 THEN 进入 waiting 列表并从 inbox 移除（来源：R5 记录对象）。
- AC-2：GIVEN 等待事项没有跟进日期 WHEN 保存 THEN 仍为 waiting 且可查看（来源：R5 无日期）。
- AC-3：GIVEN 用户选择重新开始 WHEN 确认 THEN 同一事项转为 action（来源：PAGES 等待）。

**依赖**：S-03。
**原型映射**：[等待](prototypes/pages/等待.md)。

### S-07：参考与将来也许列表

**用户结果**：非行动信息和暂未承诺事项可找回并重新处理。

**技术规格**：
- 新增 reference、someday 查询与列表入口；复用 Task title/notes/tags。
- 支持 reference/someday 转 inbox 或 action；someday 可创建项目。

**验收标准**：
- AC-1：GIVEN 用户将事项保存为参考 WHEN 保存 THEN 进入 reference 且不出现在行动列表（来源：R6 参考）。
- AC-2：GIVEN 用户将未承诺事项保存为 someday WHEN 保存 THEN 进入 someday 且不出现在行动列表（来源：R6 将来也许）。
- AC-3：GIVEN someday 事项被确认开始执行 WHEN 转为行动 THEN 同一 Task 进入 action 并离开 someday（来源：R6 转行动）。
- AC-4：GIVEN 用户搜索参考但无匹配 WHEN 查询完成 THEN 显示无结果并可清除搜索（来源：PAGES 参考）。

**依赖**：S-03、S-05。
**原型映射**：[参考](prototypes/pages/参考.md)、[将来也许](prototypes/pages/将来也许.md)。

### S-08：日期视图只展示已承诺行动

**用户结果**：今天、本周和日历只呈现有日期的行动，并与行动清单保持一致。

**技术规格**：
- 修改任务查询：日期范围查询排除非 action 去向。
- 更新 `GlobalCalendarView`、`WeekTimelineView` 和相应日期列表查询；沿用现有本地日期规则。

**验收标准**：
- AC-1：GIVEN 同日期存在 action、waiting 和 reference 事项 WHEN 查看今天/本周/日历 THEN 只显示有排期的 action（来源：R4 有日期、R7）。
- AC-2：GIVEN action 日期被修改 WHEN 保存 THEN 行动清单、今天、本周和日历反映同一日期（来源：日期视图页面规格）。
- AC-3：GIVEN action 转为 waiting/reference/someday WHEN 保存 THEN 它从日期视图消失（来源：日期视图页面规格）。

**依赖**：S-05、S-06、S-07。
**原型映射**：[日期视图](prototypes/pages/日期视图.md)。

## 开发顺序与依赖

`S-01 → S-02 → S-03 → S-04/S-05/S-06 → S-07 → S-08`

S-04、S-05、S-06 可在 S-03 后并行开发；S-07 依赖行动模型，S-08 最后整合所有去向筛选。
