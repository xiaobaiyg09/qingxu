import { useState } from "react";
import { api } from "../api";
import type { Task, Project } from "../types";

export function TaskEditorModal({
  task,
  projects,
  onClose,
  onSaved,
  defaultProjectId,
}: {
  task: Task | null;
  projects: Project[];
  onClose: () => void;
  onSaved: () => void;
  defaultProjectId?: number | null;
}) {
  const [title, setTitle] = useState(task?.title ?? "");
  const [projectId, setProjectId] = useState(task?.project_id ?? defaultProjectId ?? null);
  const [priority, setPriority] = useState(task?.priority ?? "none");
  const [dueDate, setDueDate] = useState(task?.due_date ?? "");
  const [notes, setNotes] = useState(task?.notes ?? "");

  const save = async () => {
    if (!title.trim()) return;
    const payload = {
      title: title.trim(),
      project_id: projectId,
      priority,
      due_date: dueDate || null,
      notes: notes || null,
    };
    if (task) {
      await api.patch(`/api/tasks/${task.id}`, payload);
    } else {
      await api.post("/api/tasks", payload);
    }
    onSaved();
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>{task ? "编辑任务" : "新建任务"}</h2>
        <div className="form-field">
          <label>标题</label>
          <input value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
        </div>
        <div className="form-field">
          <label>所属项目</label>
          <select value={projectId ?? ""} onChange={(e) => setProjectId(e.target.value ? Number(e.target.value) : null)}>
            <option value="">收件箱</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label>优先级</label>
          <select value={priority} onChange={(e) => setPriority(e.target.value as any)}>
            <option value="none">无</option>
            <option value="low">低</option>
            <option value="medium">中</option>
            <option value="high">高</option>
          </select>
        </div>
        <div className="form-field">
          <label>日期</label>
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </div>
        <div className="form-field">
          <label>备注</label>
          <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        <div className="modal-actions">
          <button className="btn" onClick={onClose}>取消</button>
          <button className="btn btn-primary" onClick={save}>保存</button>
        </div>
      </div>
    </div>
  );
}
