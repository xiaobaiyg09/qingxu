import { useEffect, useState } from "react";
import { api } from "../api";
import type { Task, Project, Tag } from "../types";

// 内联详情面板（滴答清单风格：点击任务展开，非模态框）
export function TaskDetailPanel({
  task,
  projects,
  onChanged,
}: {
  task: Task;
  projects: Project[];
  onChanged: () => void;
}) {
  const [title, setTitle] = useState(task.title);
  const [projectId, setProjectId] = useState(task.project_id);
  const [priority, setPriority] = useState(task.priority);
  const [dueDate, setDueDate] = useState(task.due_date ?? "");
  const [notes, setNotes] = useState(task.notes ?? "");
  const [allTags, setAllTags] = useState<Tag[]>([]);
  const [selectedTags, setSelectedTags] = useState<number[]>([]);
  const [newTag, setNewTag] = useState("");
  const [subtasks, setSubtasks] = useState<Task[]>([]);
  const [newSubtask, setNewSubtask] = useState("");

  useEffect(() => {
    api.get<Tag[]>("/api/tags").then(setAllTags).catch(() => {});
    api.get<Tag[]>(`/api/tasks/${task.id}/tags`).then((t) => setSelectedTags(t.map((x) => x.id))).catch(() => {});
    api.get<Task[]>(`/api/tasks?parent_id=${task.id}`).then(setSubtasks).catch(() => {});
  }, [task.id]);

  const saveField = async (payload: Record<string, unknown>) => {
    await api.patch(`/api/tasks/${task.id}`, payload);
    onChanged();
  };

  const addTag = async () => {
    if (!newTag.trim()) return;
    const t = await api.post<Tag>("/api/tags", { name: newTag.trim() });
    const next = [...selectedTags, t.id];
    setSelectedTags(next);
    setAllTags((prev) => (prev.some((x) => x.id === t.id) ? prev : [...prev, t]));
    await api.put(`/api/tasks/${task.id}/tags`, { tag_ids: next });
    setNewTag("");
    onChanged();
  };

  const toggleTag = async (tagId: number) => {
    const next = selectedTags.includes(tagId)
      ? selectedTags.filter((x) => x !== tagId)
      : [...selectedTags, tagId];
    setSelectedTags(next);
    await api.put(`/api/tasks/${task.id}/tags`, { tag_ids: next });
    onChanged();
  };

  const addSubtask = async () => {
    if (!newSubtask.trim()) return;
    await api.post("/api/tasks", { title: newSubtask.trim(), parent_id: task.id, project_id: task.project_id });
    setNewSubtask("");
    api.get<Task[]>(`/api/tasks?parent_id=${task.id}`).then(setSubtasks).catch(() => {});
    onChanged();
  };

  const toggleSubtask = async (sub: Task) => {
    const newStatus = sub.status === "done" ? "todo" : "done";
    await api.patch(`/api/tasks/${sub.id}`, { status: newStatus });
    api.get<Task[]>(`/api/tasks?parent_id=${task.id}`).then(setSubtasks).catch(() => {});
    onChanged();
  };

  const removeSubtask = async (sub: Task) => {
    await api.delete(`/api/tasks/${sub.id}`);
    api.get<Task[]>(`/api/tasks?parent_id=${task.id}`).then(setSubtasks).catch(() => {});
    onChanged();
  };

  return (
    <div className="inline-detail" onClick={(e) => e.stopPropagation()}>
      <div className="form-field">
        <input value={title} onChange={(e) => setTitle(e.target.value)} onBlur={() => saveField({ title: title.trim() || task.title })} />
      </div>

      <div className="form-field">
        <label>所属项目</label>
        <select value={projectId ?? ""} onChange={(e) => {
          const v = e.target.value ? Number(e.target.value) : null;
          setProjectId(v);
          saveField({ project_id: v });
        }}>
          <option value="">收件箱</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
      </div>

      <div className="form-field">
        <label>优先级</label>
        <select value={priority} onChange={(e) => {
          setPriority(e.target.value as any);
          saveField({ priority: e.target.value });
        }}>
          <option value="none">无</option>
          <option value="low">低</option>
          <option value="medium">中</option>
          <option value="high">高</option>
        </select>
      </div>

      <div className="form-field">
        <label>日期</label>
        <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} onBlur={() => saveField({ due_date: dueDate || null })} />
      </div>

      <div className="form-field">
        <label>标签</label>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 6 }}>
          {allTags.map((t) => {
            const on = selectedTags.includes(t.id);
            return (
              <span
                key={t.id}
                onClick={() => toggleTag(t.id)}
                style={{
                  padding: "3px 10px",
                  borderRadius: 12,
                  cursor: "pointer",
                  fontSize: 12,
                  background: on ? "var(--dida-primary)" : "var(--dida-grey-8)",
                  color: on ? "#fff" : "var(--dida-grey)",
                }}
              >
                {t.name}
              </span>
            );
          })}
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          <input
            style={{ flex: 1, padding: "6px 10px", border: "1px solid var(--dida-grey-10)", borderRadius: 8, fontSize: 13 }}
            placeholder="新标签…"
            value={newTag}
            onChange={(e) => setNewTag(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") addTag(); }}
          />
          <button className="btn" style={{ padding: "6px 12px", fontSize: 13 }} onClick={addTag}>添加</button>
        </div>
      </div>

      <div className="form-field">
        <label>子任务</label>
        {subtasks.map((sub) => (
          <div key={sub.id} className="subtask-row">
            <input
              type="checkbox"
              className="round-checkbox"
              checked={sub.status === "done"}
              onChange={() => toggleSubtask(sub)}
            />
            <span style={{ flex: 1, textDecoration: sub.status === "done" ? "line-through" : "none", color: sub.status === "done" ? "#94a3b8" : "inherit" }}>
              {sub.title}
            </span>
            <button className="btn" style={{ padding: "2px 8px", fontSize: 12, color: "var(--dida-dark-red)" }} onClick={() => removeSubtask(sub)}>删</button>
          </div>
        ))}
        <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
          <input
            style={{ flex: 1, padding: "6px 10px", border: "1px solid var(--dida-grey-10)", borderRadius: 8, fontSize: 13 }}
            placeholder="添加子任务…"
            value={newSubtask}
            onChange={(e) => setNewSubtask(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") addSubtask(); }}
          />
          <button className="btn" style={{ padding: "6px 12px", fontSize: 13 }} onClick={addSubtask}>添加</button>
        </div>
      </div>

      <div className="form-field">
        <label>备注</label>
        <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={() => saveField({ notes: notes || null })} />
      </div>
    </div>
  );
}
