---
type: delivery-plan
feature: feat-010-快捷记录
status: ready
---

# feat-010 快捷记录任务拆解

## 1. 交付目标

桌面版全局快捷键唤出双通道快速记录；保存待办或跨日活动记录；设置可重新录制快捷键并准确显示运行状态。

## 2. Story

### S-01 Electron 主进程快捷键与 IPC

- 实现双击修饰键监听（左右 Shift/Ctrl 归一，400ms）、组合键注册、设置持久化、受限 preload IPC、已有窗口聚焦、权限失败降级与退出清理。
- GIVEN 权限拒绝 WHEN 双击监听启动失败 THEN 组合键仍注册，状态反馈双击不可用。
- GIVEN 用户在实体键盘双击左/右 Shift 或 Ctrl WHEN 两次按下在 400ms 内 THEN 快速入口显示并聚焦。
- 追踪：SC-01/04/05/06；DESIGN §4；TECH §3/5/6/7。

### S-02 设置快捷键录制与状态

- 设置展示当前值，录制双击修饰键或组合键；验证冲突和注册结果，只有实际生效后才保存为当前配置。
- 追踪：SC-04/06；DESIGN §4；TECH §3/5。

### S-03 快速记录界面

- 按 two-lanes baseline 实现待办/活动记录卡片、表单、键盘焦点、保存反馈和现有深色主题。
- 追踪：SC-01–03；DESIGN §2–5。

### S-04 活动记录实体与 API

- SQLite 新增 `activity_entries`：content、start_at、end_at、nullable project_id、created_at、updated_at；实现创建、按本地日期时间范围查询；项目删除时解除关联。
- GIVEN 跨午夜且结束晚于开始 WHEN 保存并读取 THEN 原本地日期钟点保留。
- GIVEN 结束不晚于开始 WHEN 保存 THEN 拒绝且不落库。
- 追踪：SC-03；SPEC §6–8；TECH §2–5。

### S-05 快速创建待办与活动回看

- 待办调用现有 `/api/tasks`，默认 inbox；活动记录可保存并能在应用中查看，使用最小现有页面承载，不新增主导航分类。
- 追踪：SC-02/03；TECH §3–4。

## 3. 顺序与依赖

S-01 → S-02、S-03；S-04 → S-05；S-02/03/04 集成到 S-05。

## 4. 风险与验证

- 必须用实体键盘验证左右 Shift/Ctrl 双击和 `CommandOrControl+Alt+M` 回退触发；前置实验只证实 hook 启停、降级注册返回 true 和退出清理日志。
- macOS 权限被拒时保持组合键可用；签名/公证与 Electron 45 native module 重建需覆盖。

## 5. 跨产物追踪

S-01：SC-01/04/05/06，DESIGN §4，TECH §3–7。
S-02：SC-04/06，DESIGN §4，TECH §3/5。
S-03：SC-01/02/03，DESIGN §2–5，TECH §3/4。
S-04：SC-03，SPEC §6–8，TECH §2–5。
S-05：SC-02/03，SPEC §5，TECH §3/4。
