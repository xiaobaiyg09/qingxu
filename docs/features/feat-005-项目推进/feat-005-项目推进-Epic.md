# feat-005 项目推进 — 原子任务清单（Epic）

> 功能 ID：feat-005
> 状态：待总编确认开始开发
> 依据：`docs/features/feat-005-项目推进/feat-005-项目推进-PRD.md`、`docs/features/feat-005-项目推进/feat-005-项目推进-PAGES.md` 与已确认原型 `docs/features/feat-005-项目推进/prototypes/project-overview/`。
> Epic：用户打开任一项目，在项目概览一屏内看到「下一步做什么」与「为什么做、做成什么样、靠什么做成」，并能从现有待办中标记下一步；任务完成自动留痕到进展记录。

## 范围

- 覆盖 PRD 第二部分 P0 C1–C4 与 P1 C5。
- 不覆盖：里程碑、风险点、周回顾、领域、健康度（PRD 第三部分）。
- 不新增路由、不新增侧栏入口。

## Story 依赖顺序

```
S-01 数据与渲染基础
  ├─ S-02 三标签骨架
  │    ├─ S-03 概览三字段
  │    ├─ S-04 下一步横幅与待办标记
  │    └─ S-05 进展记录与自动留痕
  └───────────────────────────────┴─ S-06 跨模块回归与验收
```

---

## S-01：数据迁移与 Markdown 渲染基础（PRD 数据契约 + R62/R63）

- **依赖**：无。
- **用户结果**：旧数据完整保留，新字段可用；Markdown 渲染安全可靠，为后续三个 Story 提供统一基础。
- **原型映射**：无直接页面；支撑概览与进展记录的渲染。
- **技术规格**：
  - `server/db.ts`：`projects` 新增 `initiatives TEXT`；`progress_logs` 新增 `source_task_id INTEGER`、`auto_generated INTEGER NOT NULL DEFAULT 0`；`user_version` 2 → 3 版本化迁移，复用 `server/databaseBackup.ts` 的备份与校验。
  - `shared/types.ts`、`web/src/types.ts`：同步 `Project.initiatives`、`ProgressLog.source_task_id` / `auto_generated`。
  - 新增 `web/src/lib/markdown.ts`：`escapeHtml` → 解析标题/粗斜体/列表/行内代码/引用/链接/分隔线；链接仅允许 `http`/`https`。零外部依赖。
  - 不引入第三方 Markdown 库。
- **验收标准**：
  - AC-1 GIVEN 版本 2 的磁盘数据库 WHEN 启动应用 THEN 先备份并校验，再在事务中新增三列并写入版本 3，旧项目、任务、进展记录的内容与 ID 全部保留；重复启动不重复迁移。（来源：PRD 第五部分「数据库迁移」、宪章第二条）
  - AC-2 GIVEN 备份或迁移失败 WHEN 启动 THEN 阻止启动，不使用部分迁移的数据库，原库可恢复。（来源：PRD 第七部分「已知约束」）
  - AC-3 GIVEN 输入包含 `<script>alert(1)</script>` 的文本 WHEN 渲染 THEN 输出为纯文本，不产生可执行脚本。（来源：规则 R63）
  - AC-4 GIVEN 输入 `[x](javascript:alert(1))` WHEN 渲染 THEN 不生成可点击的 `javascript:` 链接。（来源：规则 R63）
  - AC-5 GIVEN `## 标题`、`- 列表`、`**粗体**`、`` `代码` ``、`> 引用`、`---` WHEN 渲染 THEN 各自输出对应 HTML 元素。（来源：规则 R62）

---

## S-02：项目详情三标签骨架与干系人迁入（PRD C5 + PAGES 结构决策）

- **依赖**：S-01。
- **用户结果**：进入项目详情默认看到「项目概览」；原列表/看板/日历完整可用且已归入「待办」；干系人作为概览区块可用。
- **原型映射**：`prototypes/project-overview/` 的标签栏、项目标识行、概览区块布局。
- **技术规格**：
  - `web/src/views/ProjectDetailView.tsx`：信息区由「干系人 / 进展记录 / 备注」改为「项目概览 / 待办 / 进展记录」，概览为默认。
  - 项目标识行合并状态、进度、卡住徽标（原独立 meta 行移除）。
  - 原「列表 / 看板 / 日历」视图栏整体迁入「待办」标签，行为与数据来源不变。
  - 删除「备注」标签；其内容由 S-03 的「项目背景」承接。
  - 干系人区块迁入概览，沿用现有 `stakeholders` 接口。
  - 各标签独立请求、独立失败。
- **验收标准**：
  - AC-1 GIVEN 用户打开项目详情 WHEN 页面渲染 THEN 默认选中「项目概览」，标签栏为「项目概览 / 待办 / 进展记录」三项，不存在「备注」与独立「干系人」标签。（来源：PRD 第二部分开篇、PAGES 页面结构决策 2）
  - AC-2 GIVEN 用户切到「待办」 WHEN 查看 THEN 列表、看板、日历三视图存在且行为与改动前一致，任务增删改查正常。（来源：PRD P0 C3）
  - AC-3 GIVEN 项目详情已加载 WHEN 查看项目标识行 THEN 项目名、状态、进度、卡住徽标在同一行显示，不存在独立 meta 行。（来源：PAGES 页面结构决策 1）
  - AC-4 GIVEN 干系人数据存在 WHEN 查看项目概览 THEN 显示姓名、角色、影响力、预期关注点，并可新增干系人。（来源：PRD P1 C5）
  - AC-5 GIVEN 进展记录接口失败 WHEN 打开项目详情 THEN 仅该标签显示错误与重试，概览与待办仍可用。（来源：规则 R71）
  - AC-6 GIVEN 用户在概览 WHEN 切到待办再切回 THEN 概览内容与横幅状态与切换前一致。（来源：规则 R71）

---

## S-03：项目概览三字段与 Markdown 内联编辑（PRD C1 + R61/R62）

- **依赖**：S-01、S-02。
- **用户结果**：可以在项目概览里就地写下「项目背景 / 目标 / 关键举措」，边输入边看到格式效果，保存后仍是 Markdown。
- **原型映射**：`prototypes/project-overview/` 的三个 `info-panel` 与内联编辑器。
- **技术规格**：
  - 新增 `web/src/components/MarkdownEditor.tsx`：`contenteditable` 内联编辑器；块级触发（`## ` / `- ` / `1. ` / `> `）、Enter 接管、失焦渲染行内语法、IME 合成期间不转换、粘贴只取纯文本、保存时序列化回 Markdown。
  - 新增 `web/src/components/ProjectOverview.tsx`：三字段区块 + 干系人区块容器。
  - `server/routes/projects.ts`：PATCH 支持 `initiatives`，并对 `initiatives` / `goal` / `notes` 做长度校验（≤ 20000 字符）。
  - 三字段映射：项目背景 → `notes`，目标 → `goal`，关键举措 → `initiatives`。
- **验收标准**：
  - AC-1 GIVEN 用户点击「目标」的编辑 WHEN 输入 `## ` 并继续输入文字 THEN 该行显示为标题样式，不显示 `##` 字符。（来源：规则 R62）
  - AC-2 GIVEN 用户输入 `- ` 并继续输入 THEN 显示为项目符号列表项。（来源：规则 R62）
  - AC-3 GIVEN 用户输入 `**加粗**` WHEN 编辑器失焦 THEN 显示为加粗文字，不显示星号。（来源：规则 R62）
  - AC-4 GIVEN 用户使用中文输入法正在合成 WHEN 合成过程中输入 `#` 或 `-` THEN 不触发格式转换，合成结束后按最终文本判定。（来源：规则 R62）
  - AC-5 GIVEN 用户输入 `## 标题` 并保存 WHEN 重新打开编辑器 THEN 显示标题样式，存储值仍为 `## 标题`。（来源：规则 R62）
  - AC-6 GIVEN 用户编辑「关键举措」并保存 WHEN 保存成功 THEN 该字段显示渲染后内容，项目背景与目标不变。（来源：规则 R61）
  - AC-7 GIVEN 某字段保存时服务端返回错误 WHEN 保存失败 THEN 编辑区保留输入并显示可重试错误，其它已保存字段不受影响。（来源：规则 R61）
  - AC-8 GIVEN 某字段原有内容 WHEN 用户清空并保存 THEN 该字段恢复为灰色占位提示，数据库中为 NULL。（来源：规则 R61）
  - AC-9 GIVEN 提交超过 20000 字符的 `initiatives` WHEN 请求到达服务端 THEN 返回 400 且不写入。（来源：PRD 第五部分输入校验）

---

## S-04：下一步横幅与待办标记（PRD C2 + C3）

- **依赖**：S-01、S-02。
- **用户结果**：一眼看到当前下一步；能从现有待办里直接标记；完成后可以立刻标记新的。
- **原型映射**：`prototypes/project-overview/` 的 `next-banner` 与待办行 `task-next-btn`。
- **技术规格**：
  - 新增 `web/src/components/NextActionBanner.tsx`：空态 / 已设置态两态；空态按钮切到待办标签；已设置态显示标题 + 日期 + 「完成」。
  - `server/routes/projects.ts`：PATCH `next_action_task_id` 时校验任务存在、属于该项目、未完成、未逾期；详情响应派生 `next_action` 与 `next_action_invalid_reason`。
  - `web/src/views/ProjectDetailView.tsx` 待办视图：每行「设为下一步」按钮常显；已完成/已逾期置灰并给出原因。
  - `server/routes/tasks.ts`：删除任务时清空引用它的 `projects.next_action_task_id`。
- **验收标准**：
  - AC-1 GIVEN 项目下存在未完成、未逾期的任务 WHEN 用户点击该任务「设为下一步」 THEN `next_action_task_id` 指向该任务，横幅显示任务标题与日期。（来源：规则 R64）
  - AC-2 GIVEN 项目已有下一步任务 A WHEN 用户标记任务 B THEN B 成为下一步，A 的标记自动解除，横幅显示 B。（来源：规则 R64）
  - AC-3 GIVEN 任务已完成或已逾期 WHEN 用户查看该任务 THEN 「设为下一步」按钮置灰不可点，并说明原因。（来源：规则 R64）
  - AC-4 GIVEN 横幅显示下一步任务 WHEN 用户点击「完成」 THEN 任务状态变为已完成，横幅回到空态并显示「去待办标记」。（来源：规则 R65）
  - AC-5 GIVEN 下一步任务在待办列表中 WHEN 用户勾选该任务为已完成 THEN 横幅同步回到空态，该任务按钮置灰。（来源：规则 R65）
  - AC-6 GIVEN 横幅处于空态且存在其它未完成任务 WHEN 用户标记新任务 THEN 横幅显示新任务。（来源：规则 R65）
  - AC-7 GIVEN 任务属于项目 A WHEN 请求将其设为项目 B 的下一步 THEN 返回字段错误，项目 B 的下一步不变。（来源：规则 R66）
  - AC-8 GIVEN 项目下一步指向的任务已被删除 WHEN 打开项目概览 THEN 横幅显示空态，不报错、不显示失效任务。（来源：规则 R66）
  - AC-9 GIVEN 项目仅有 `next_action_text` 且无任务下一步 WHEN 打开概览 THEN 横幅显示空态，并在待办提供「旧文本转换为任务」入口；转换后旧文本清空、任务设为下一步。（来源：规则 R67）
  - AC-10 GIVEN 活跃项目无有效下一步 WHEN 查看概览 THEN 显示中性文字「无下一步」，不使用红色告警样式。（来源：规则 R68）

---

## S-05：进展记录 Markdown 录入与任务完成自动留痕（PRD C4 + R69/R70）

- **依赖**：S-01、S-02、S-04。
- **用户结果**：能手工记下进展并看到 Markdown 效果；完成待办时进展记录自动留下痕迹，取消完成则自动撤销。
- **原型映射**：`prototypes/project-overview/` 的 `progress-log-list`、`progress-input` 与自动记录样式。
- **技术规格**：
  - 新增 `web/src/components/ProgressLogPanel.tsx`：内联 Markdown 录入 + 列表渲染；自动记录带「自动」徽标与次要样式。
  - `server/routes/tasks.ts`：任务状态变更与自动进展记录的写入/删除在**同一 SQLite 事务**内完成。`done` → 先删同 `source_task_id` 既有自动记录再插入；非 `done` → 删除该 `source_task_id` 的自动记录。
  - `server/routes/logs.ts`：`GET` 进展记录时 JOIN 任务返回 `source_task_title`，并返回 `display_content`（自动记录为「完成待办：」+ 当前标题）。
  - 任务删除时一并删除其自动记录。
- **验收标准**：
  - AC-1 GIVEN 用户在进展输入区输入 Markdown WHEN 点击「录入」或按 `Cmd/Ctrl + Enter` THEN 记录以渲染态插入列表顶部，日期为当天。（来源：规则 R69）
  - AC-2 GIVEN 输入区为空或仅空白 WHEN 点击「录入」 THEN 不创建记录。（来源：规则 R69）
  - AC-3 GIVEN 提交时服务端返回错误 WHEN 提交失败 THEN 输入内容保留并显示可重试错误。（来源：规则 R69）
  - AC-4 GIVEN 项目下某待办从未完成变为已完成 WHEN 保存成功 THEN 进展记录新增一条自动记录，带「自动」标记，正文为「完成待办：{任务标题}」。（来源：规则 R70）
  - AC-5 GIVEN 某待办已完成且存在其自动记录 WHEN 该待办改回未完成 THEN 对应自动记录被删除，手工录入记录不受影响。（来源：规则 R70）
  - AC-6 GIVEN 同一任务被反复标记完成与取消 WHEN 最终状态为已完成 THEN 进展记录中该任务只有一条自动记录。（来源：规则 R70）
  - AC-7 GIVEN 用户手工录入了一条与自动记录内容相同的进展 WHEN 任务改回未完成 THEN 只删除自动记录，手工记录保留。（来源：规则 R70）
  - AC-8 GIVEN 某任务已完成并存在自动记录 WHEN 任务标题被修改 THEN 进展记录中的自动记录展示新标题，记录本身不新增、不重建。（来源：规则 R70）
  - AC-9 GIVEN 已完成任务存在自动记录 WHEN 该任务被删除 THEN 对应的自动记录一并删除。（来源：规则 R70）
  - AC-10 GIVEN 任务状态更新成功但自动记录写入失败 WHEN 事务结束 THEN 任务状态与自动记录整体回滚，二者一致。（来源：规则 R70 失败路径）

---

## S-06：跨模块回归与验收准备

- **依赖**：S-01 至 S-05。
- **用户结果**：完整可用，既有功能无丢失。
- **原型映射**：全部原型页面。
- **技术规格**：
  - 补齐服务端迁移、下一步校验、自动留痕事务、Markdown 安全的测试。
  - 类型检查、构建、全量测试通过。
  - 真实浏览器按已确认原型走通：概览编辑 → 标记下一步 → 完成 → 进展留痕 → 取消完成 → 撤销留痕 → 切换标签 → 刷新恢复。
  - 记录控制台错误、失败恢复、320px 与桌面布局。
  - 不以自动化通过替代浏览器体验验收。
- **验收标准**：
  - AC-1 GIVEN 真实应用 WHEN 完整执行「编辑概览 → 标记下一步 → 完成 → 查看进展 → 取消完成」 THEN 全流程满足 R61–R70，数据全部来自真实 API。（来源：PRD C1–C4）
  - AC-2 GIVEN 既有 4 个项目与 21 个任务 WHEN 使用星标、状态筛选、进度、卡住、列表/看板/日历、标签、任务详情、全局日历 THEN 既有行为全部保留且可操作。（来源：宪章第二条、PRD 第七部分已知约束）
  - AC-3 GIVEN 桌面与 320px 视口 WHEN 导航、编辑、标记、切换 THEN 无横向溢出与交互裁切，焦点可见，无新增控制台错误。（来源：PAGES 响应式要点）
  - AC-4 GIVEN 旧数据库 WHEN 升级到版本 3 THEN 迁移前备份存在且可用，迁移后数据完整。（来源：规则 R40 对应约束、PRD 第五部分）
  - AC-5 GIVEN 完整回归 WHEN 执行 `npm run typecheck`、`npm test`、`npm run build:web` THEN 全部通过。（来源：宪章第二条）

---

## 追溯矩阵

| PRD 规则 | 覆盖 Story |
|---|---|
| R61 三字段独立保存 | S-03 |
| R62 Markdown 输入即成型 | S-01、S-03 |
| R63 Markdown 渲染安全 | S-01 |
| R64 下一步必须为有效任务 | S-04 |
| R65 下一步完成后可再标记 | S-04 |
| R66 下一步归属校验 | S-04 |
| R67 旧文本下一步兼容 | S-04 |
| R68 无下一步的中性表达 | S-04 |
| R69 进展记录追加 | S-05 |
| R70 任务完成自动写入进展记录 | S-05 |
| R71 标签切换不丢状态 | S-02 |

## 不在本 Epic

- 里程碑、风险点（PRD 第三部分已移出）
- 周回顾（V2）
- 领域、健康度、干系人联系间隔（feat-003 已废弃）
- 项目目录卡片的「无下一步」提示（PAGES 标注为后续实现，不阻塞本 Epic）
