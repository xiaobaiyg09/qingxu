import type { Project, Stakeholder } from "../types";
import { StakeholderPanel } from "./StakeholderPanel";

// feat-005 S-02/S-03：项目概览——下一步横幅（S-04 填充）、三字段（S-03 填充）、干系人。
// 本 Story 先建立区块顺序与干系人迁入，横幅与字段由后续 Story 接管。
export function ProjectOverview({
  project,
  stakeholders,
  onChanged,
}: {
  project: Project;
  stakeholders: Stakeholder[];
  onChanged: () => void;
}) {
  return (
    <div className="overview-stack">
      {/* 下一步横幅占位：S-04 实现 */}
      <div className="info-panel overview-next-placeholder">
        <div className="info-panel-head">
          <span className="info-panel-hint">下一步行动</span>
        </div>
        <p className="muted">
          {project.next_action_text
            ? `旧文本：${project.next_action_text}`
            : "尚未指定下一步 · 在待办中标记"}
        </p>
      </div>

      {/* 项目背景 / 目标 / 关键举措：S-03 实现 Markdown 内联编辑 */}
      <div className="info-panel">
        <div className="info-panel-head">
          <span className="info-panel-hint">项目背景</span>
        </div>
        <p className="muted">{project.notes || "记录这个项目为什么存在、从哪里来。"}</p>
      </div>

      <div className="info-panel">
        <div className="info-panel-head">
          <span className="info-panel-hint">目标</span>
        </div>
        <p className="muted">{project.goal || "尚未填写目标结果。"}</p>
      </div>

      <div className="info-panel">
        <div className="info-panel-head">
          <span className="info-panel-hint">关键举措</span>
        </div>
        <p className="muted">{project.initiatives || "尚未填写关键举措。"}</p>
      </div>

      <div className="info-panel">
        <div className="info-panel-head">
          <span className="info-panel-hint">干系人</span>
        </div>
        <StakeholderPanel projectId={project.id} stakeholders={stakeholders} onChanged={onChanged} />
      </div>
    </div>
  );
}
