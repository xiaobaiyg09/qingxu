# 产品协作路径配置

> 所有可配置项集中在此文件。角色引用此配置获取路径，不再硬编码。
> 迁移时只需修改此文件中的路径。

## 功能注册

每次开始新功能时，第一步是注册功能 ID：
1. 检查 `docs/features/INDEX.md` 是否存在。不存在则创建，初始化为空表格
2. 读取已有功能列表，分配下一个序号：`feat-001`, `feat-002`, ...
3. 根据需求拟定功能中文名称并写入索引；仅当名称会造成范围或方向歧义时询问总编，其余情况允许总编后续纠正
4. 创建功能目录：`docs/features/feat-XXX-<功能名称>/`
5. 在 INDEX.md 中新增一行，状态标记为 `designing`

## 目录结构与文件命名

所有文件名必须包含功能前缀，确保在编辑器 tab、git log、搜索结果中可自辨识所属功能。

```
docs/features/
  INDEX.md                                                  ← 功能注册表（全局唯一索引）
  feat-001-<功能名称>/
    feat-001-<功能名称>-PRD.md                                  ← 产品需求文档
    feat-001-<功能名称>-Epic.md                                 ← 原子任务清单
    changes/                                                   ← 上线后的维护记录
    prototypes/                                             ← 原型图/设计图存档目录
```

`prototypes/` 是页面规划与原型的单一归档位置，包含 `页面盘点.md`、`pages/` 页面规格、可点击 HTML 原型、Hub 和视觉参考。PRD 不放 ASCII 或 HTML 原型。页面架构师按 `yg-pm-html-plan` 的规范维护这些产物。

## INDEX.md 格式

```markdown
# 功能迭代索引

| 功能ID | 功能名称 | 状态 | 开始日期 | 完成日期 | Git Tags | 目录 |
|--------|---------|------|---------|---------|----------|------|
```

状态取值：`designing` → `planning` → `developing` → `completed` → `archived`

每次阶段推进时，同步更新 INDEX.md 中的状态字段。

## 产物路径映射

各角色产出物路径：

| 角色 | 产出文件 | 路径 |
|------|---------|------|
| 产品经理 | 功能注册表 | `docs/features/INDEX.md`（创建并维护） |
| 产品经理 + 技术架构师 | 产品需求文档 | `docs/features/feat-XXX-<功能名称>/feat-XXX-<功能名称>-PRD.md` |
| 产品经理 | 功能目录 | `docs/features/feat-XXX-<功能名称>/`（含 `prototypes/`） |
| 页面架构师 | 页面信息架构与原型 | `docs/features/feat-XXX-<功能名称>/feat-XXX-<功能名称>-PAGES.md` 及 `prototypes/` |
| 交付规划师 | 原子任务清单 | `docs/features/feat-XXX-<功能名称>/feat-XXX-<功能名称>-Epic.md` |
| 产品开发工程师 | 代码与测试 | 项目源码目录 |
| 质量审查官 | 检查记录 | 功能目录内或对话中 |
| 产品开发工程师 + 质量审查官 | 维护变更记录 | `docs/features/feat-XXX-<功能名称>/changes/chg-YYYYMMDD-NNN-<中文标题>.md` |

## 完整功能目录结构

```
docs/features/feat-XXX-<功能名称>/
├── feat-XXX-<功能名称>-PRD.md        # 产品经理 + 技术架构师共同维护
├── feat-XXX-<功能名称>-PAGES.md      # 页面架构师产出
├── feat-XXX-<功能名称>-Epic.md       # 交付规划师产出
├── changes/                          # 上线后的 Bug、优化和小幅调整记录
│   └── chg-YYYYMMDD-NNN-<中文标题>.md
└── prototypes/                       # 原型图/设计图存档（总编明确要求时才写入）
```

## 维护记录编号

- `YYYYMMDD-NNN` 必须与同一次变更的 annotated tag 完全一致，不维护第二套序号。
- 每个可独立提交的维护变更对应一份记录、一个 commit、一个 annotated tag。
- 记录字段和填写规则见 `references/maintenance-change.md`。
- Codex 会话只作为原始上下文；功能目录、变更记录和 Git 是正式证据链。
- 每个 change 都必须登记到原 PRD 一级标题后的“维护变更索引”；只有改变产品契约时才修改 PRD 正文。

## 开发期 tag 编号

- 格式 `feat-XXX-NNN`：XXX 为功能序号，NNN 为 Story 在 Epic 中的序号。
- 由质量审查官在 Story 验收通过时打；开发工程师不打 tag。
- 可选汇总 tag `feat-XXX-complete`，在功能整体验收通过时打，标记功能交付里程碑。
- 开发过程中的红绿 commit 不打 tag，通过 commit message 中的 `Refs: feat-XXX S-NN` 标注回溯。
- 详细的红绿切片 commit 规则见 `skills/yg-product-engineering/references/tdd-rules.md`。

