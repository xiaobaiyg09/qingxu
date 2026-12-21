import { useEffect, useState } from "react";
import { api } from "../api";
import type { CommunicationLog, Stakeholder } from "../types";
import { Icon } from "../icons/Icon";

export function StakeholderPanel({
  projectId,
  stakeholders,
  onChanged,
}: {
  projectId: number;
  stakeholders: Stakeholder[];
  onChanged: () => void;
}) {
  const [expanded, setExpanded] = useState<number | null>(null);
  const [logs, setLogs] = useState<Record<number, CommunicationLog[]>>({});
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [influence, setInfluence] = useState("medium");
  const [expectation, setExpectation] = useState("");
  const [logContent, setLogContent] = useState("");

  const loadLogs = (sid: number) => {
    api.get<CommunicationLog[]>(`/api/stakeholders/${sid}/communications`).then((r) =>
      setLogs((m) => ({ ...m, [sid]: r }))
    ).catch(() => {});
  };

  const addStakeholder = async () => {
    if (!name.trim()) return;
    await api.post("/api/stakeholders", {
      project_id: projectId,
      name: name.trim(),
      role: role.trim() || null,
      influence,
      expectation: expectation.trim() || null,
    });
    setName(""); setRole(""); setInfluence("medium"); setExpectation("");
    setShowAdd(false);
    onChanged();
  };

  const addLog = async (sid: number) => {
    if (!logContent.trim()) return;
    await api.post(`/api/stakeholders/${sid}/communications`, { content: logContent.trim() });
    setLogContent("");
    loadLogs(sid);
  };

  const removeStakeholder = async (sid: number) => {
    await api.delete(`/api/stakeholders/${sid}`);
    onChanged();
  };

  return (
    <div className="info-panel">
      <div className="info-panel-head">
        <span className="info-panel-hint">
          {stakeholders.length} 位干系人
        </span>
        <button className="btn btn-sm" onClick={() => setShowAdd(!showAdd)}>
          <Icon name="add" /> 新增
        </button>
      </div>

      {showAdd && (
        <div className="info-form">
          <div className="detail-label">姓名</div>
          <input className="detail-input" value={name} onChange={(e) => setName(e.target.value)} />
          <div className="detail-label" style={{ marginTop: 8 }}>角色/关系</div>
          <input className="detail-input" value={role} onChange={(e) => setRole(e.target.value)} />
          <div className="detail-label" style={{ marginTop: 8 }}>利益影响力</div>
          <select className="detail-select" value={influence} onChange={(e) => setInfluence(e.target.value)}>
            <option value="high">高</option>
            <option value="medium">中</option>
            <option value="low">低</option>
          </select>
          <div className="detail-label" style={{ marginTop: 8 }}>预期/关注点</div>
          <textarea className="detail-textarea" rows={2} value={expectation} onChange={(e) => setExpectation(e.target.value)} />
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            <button className="btn" onClick={() => setShowAdd(false)}>取消</button>
            <button className="btn btn-primary" onClick={addStakeholder}>保存</button>
          </div>
        </div>
      )}

      {stakeholders.length === 0 ? (
        <p className="muted">暂无干系人</p>
      ) : (
        stakeholders.map((s) => (
          <div key={s.id} className="timeline-item">
            <div className="timeline-item-head">
              <div>
                <strong>{s.name}</strong>
                {s.role && <span className="meta-sub"> · {s.role}</span>}
                {s.influence !== "medium" && (
                  <span className={`influence-tag ${s.influence}`}>
                    影响力{s.influence === "high" ? "高" : "低"}
                  </span>
                )}
              </div>
              <div className="timeline-item-actions">
                <button
                  className="btn btn-sm"
                  onClick={() => {
                    if (expanded === s.id) setExpanded(null);
                    else { setExpanded(s.id); loadLogs(s.id); }
                  }}
                >
                  {expanded === s.id ? "收起" : "沟通记录"}
                </button>
                <button className="btn btn-sm danger" onClick={() => removeStakeholder(s.id)}>删除</button>
              </div>
            </div>
            {s.expectation && <p className="meta-sub block">{s.expectation}</p>}

            {expanded === s.id && (
              <div className="comm-log">
                {(logs[s.id] ?? []).length === 0 && (
                  <p className="muted">暂无沟通记录</p>
                )}
                {(logs[s.id] ?? []).map((l) => (
                  <div key={l.id} className="comm-log-item">
                    <span className="meta-sub">{l.date} </span>
                    {l.content}
                  </div>
                ))}
                <div className="comm-log-add">
                  <input
                    className="detail-input"
                    placeholder="记录一次沟通…"
                    value={logContent}
                    onChange={(e) => setLogContent(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") addLog(s.id); }}
                  />
                  <button className="btn btn-primary" onClick={() => addLog(s.id)}>记录</button>
                </div>
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
}
