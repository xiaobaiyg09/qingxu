import { useEffect, useState } from "react";
import { api } from "../api";
import type { Task, Project, Tag } from "../types";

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
  // 标签
  const [allTags, setAllTags] = useState<Tag[]>([]);
  const [selectedTags, setSelectedTags] = useState<number[]>([]);
  const [newTag, setNewTag] = useState("");
  // 子任务
  const [subtasks, setSubtasks] = useState<{ id?: number; title: string; status?: string }[]>([]);

  useEffect(() => {
    api.get<Tag[]>("/api/tags").then(setAllTags).catch(() => {});
    if (task) {
      api.get<Tag[]>(`/api/tasks/${task.id}/tags`).then((t) => setSelectedTags(t.map((x) => x.id))).catch(() => {});
      api.get<Task[]>(`/api/tasks?parent_id=${task.id}`).then((subs) =>
        setSubtasks(subs.map((s) => ({ id: s.id, title: s.title, status: s.status })))
      ).catch(() => {});
    }
  }, [task]);

  const addTag = async () => {
    if (!newTag.trim()) return;
    const t = await api.post<Tag>("/api/tags", { name: newTag.trim() });
    setAllTags((prev) => (prev.some((x) => x.id === t.id) ? prev : [...prev, t]));
    setSelectedTags((prev) => (prev.includes(t.id) ? prev : [...prev, t.id]));
    setNewTag("");
  };

  const save = async () => {
    if (!title.trim()) return;
    const payload = {
      title: title.trim(),
      project_id: projectId,
      priority,
      due_date: dueDate || null,
      notes: notes || null,
    };
    let savedTask: Task;
    if (task) {
      savedTask = await api.patch<Task>(`/api/tasks/${task.id}`, payload);
    } else {
      savedTask = await api.post<Task>("/api/tasks", payload);
    }
    // 保存标签关联
    await api.put(`/api/tasks/${savedTask.id}/tags`, { tag_ids: selectedTags });
    // 保存子任务（新建的补齐 parent_id）
    for (const sub of subtasks) {
      if (sub.title.trim()) {
        if (sub.id) {
          await api.patch(`/api/tasks/${sub.id}`, { title: sub.title });
        } else {
          await api.post("/api/tasks", { title: sub.title.trim(), parent_id: savedTask.id, project_id: savedTask.project_id });
        }
      }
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
          <label>标签</label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 6 }}>
            {allTags.map((t) => {
              const on = selectedTags.includes(t.id);
              return (
                <span
                  key={t.id}
                  onClick={() => setSelectedTags((prev) => (on ? prev.filter((x) => x !== t.id) : [...prev, t.id]))}
                  style={{
                    padding: "4px 10px",
                    borderRadius: 20,
                    cursor: "pointer",
                    fontSize: 13,
                    background: on ? "var(--primary)" : "#f1f5f9",
                    color: on ? "#fff" : "var(--text)",
                    border: "1px solid var(--border)",
                  }}
                >
                  {t.name}
                </span>
              );
            })}
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            <input
              style={{ flex: 1, padding: "6px 10px", border: "1px solid var(--border)", borderRadius: 8, fontSize: 13 }}
              placeholder="新标签…"
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
            />
            <button className="btn" style={{ padding: "6px 12px", fontSize: 13 }} onClick={addTag}>添加</button>
          </div>
        </div>
        <div className="form-field">
          <label>子任务</label>
          {subtasks.map((sub, i) => (
            <div key={i} style={{ display: "flex", gap: 6, marginBottom: 6 }}>
              <input
                style={{ flex: 1, padding: "6px 10px", border: "1px solid var(--border)", borderRadius: 8, fontSize: 13 }}
                value={sub.title}
                placeholder="子任务标题"
                onChange={(e) => setSubtasks((prev) => prev.map((s, idx) => (idx === i ? { ...s, title: e.target.value } : s)))}
              />
              <button className="btn" style={{ padding: "6px", fontSize: 13 }} onClick={() => setSubtasks((prev) => prev.filter((_, idx) => idx !== i))}>删</button>
            </div>
          ))}
          <button className="btn" style={{ fontSize: 13 }} onClick={() => setSubtasks((prev) => [...prev, { title: "" }])}>＋ 添加子任务</button>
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
