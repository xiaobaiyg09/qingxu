import { useState } from 'react';
import { api } from '../api';
import type { Project, Task } from '../types';

type Step = 'clarify' | 'actionability' | 'size' | 'outcome' | 'project' | 'details';
type Destination = 'action' | 'project' | 'waiting' | 'reference' | 'someday' | 'done';

export function InboxGuidedPanel({
  task,
  projects,
  position,
  total,
  onSaved,
  onSkip,
  onClose,
}: {
  task: Task;
  projects: Project[];
  position: number;
  total: number;
  onSaved: () => void;
  onSkip: () => void;
  onClose: () => void;
}) {
  const [step, setStep] = useState<Step>('clarify');
  const [history, setHistory] = useState<Step[]>([]);
  const [destination, setDestination] = useState<Destination | null>(null);
  const [title, setTitle] = useState(task.title);
  const [notes, setNotes] = useState(task.notes ?? '');
  const [container, setContainer] = useState(task.project_id?.toString() ?? '');
  const [projectMode, setProjectMode] = useState<'existing' | 'create'>(() => projects.some(project => project.kind === 'project') ? 'existing' : 'create');
  const [existingProjectId, setExistingProjectId] = useState(projects.find(project => project.kind === 'project' && project.id === task.project_id)?.id.toString() ?? '');
  const [projectName, setProjectName] = useState(task.title);
  const [goal, setGoal] = useState(task.title);
  const [firstAction, setFirstAction] = useState(task.title);
  const [waitingFor, setWaitingFor] = useState(task.waiting_for ?? '');
  const [date, setDate] = useState(task.due_date ?? '');
  const [reviewDate, setReviewDate] = useState(task.review_date ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const projectOptions = projects.filter(project => project.kind === 'project');
  const stepTitle: Record<Step, string> = {
    clarify: '先澄清任务内容',
    actionability: '这件事现在可以行动吗？',
    size: '需要多个步骤完成吗？',
    outcome: '这件事接下来怎么处理？',
    project: '归入项目',
    details: '补充信息并确认保存',
  };

  const goTo = (next: Step, nextDestination?: Destination) => {
    if (nextDestination) setDestination(nextDestination);
    setHistory(current => [...current, step]);
    setStep(next);
    setError('');
  };

  const goBack = () => {
    const previous = history[history.length - 1];
    if (!previous) return;
    setHistory(current => current.slice(0, -1));
    setStep(previous);
    setError('');
  };

  const save = async () => {
    if (!title.trim()) { setError('请填写事项内容'); return; }
    if (destination === 'project' && projectMode === 'create' && (!projectName.trim() || !goal.trim())) {
      setError('请填写项目名称和预期结果');
      return;
    }
    if (destination === 'project' && projectMode === 'existing' && !existingProjectId) {
      setError('请选择一个项目');
      return;
    }

    setBusy(true);
    setError('');
    try {
      if (destination === 'project' && projectMode === 'create') {
        await api.post(`/api/tasks/${task.id}/process`, {
          destination: 'project', title: projectName.trim(), goal: goal.trim(), first: firstAction.trim(), notes: notes.trim(),
        });
      } else {
        await api.patch(`/api/tasks/${task.id}`, {
          title: title.trim(),
          notes: notes.trim(),
          gtd_state: destination === 'project' ? 'action' : destination === 'done' ? 'action' : destination,
          status: destination === 'done' ? 'done' : task.status,
          project_id: destination === 'project' ? Number(existingProjectId) : container ? Number(container) : null,
          waiting_for: destination === 'waiting' ? waitingFor.trim() || null : null,
          review_date: destination === 'waiting' ? reviewDate || null : null,
          due_date: destination === 'action' || destination === 'done' ? date || null : task.due_date,
        });
      }
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '保存失败，请重试');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="gtd-panel inbox-guided-panel" aria-label="整理收集箱事项">
      <header>
        <div>
          <h2>整理收集箱</h2>
          <small>{position} / {total}</small>
        </div>
        <div className="inbox-guided-header-actions">
          <button className="btn btn-sm" disabled={busy} onClick={onSkip}>跳过</button>
          <button className="btn btn-sm" disabled={busy} onClick={onClose}>关闭</button>
        </div>
      </header>

      <blockquote>{title || task.title}</blockquote>
      <p className="inbox-guided-step-title">{stepTitle[step]}</p>

      {step === 'clarify' && <div className="gtd-form">
        <label>标题<input autoFocus value={title} onChange={event => setTitle(event.target.value)} /></label>
        <label>备注<textarea rows={3} value={notes} onChange={event => setNotes(event.target.value)} /></label>
      </div>}

      {step === 'actionability' && <div className="gtd-options inbox-guided-options">
        <button onClick={() => goTo('size')}><strong>是，可执行</strong><small>可以采取具体行动</small></button>
        <button onClick={() => goTo('outcome')}><strong>否，暂不行动</strong><small>选择等待、参考或将来也许</small></button>
        <button onClick={() => goTo('details', 'done')}><strong>已经完成</strong><small>作为已完成行动保存</small></button>
      </div>}

      {step === 'size' && <div className="gtd-options inbox-guided-options">
        <button onClick={() => goTo('details', 'action')}><strong>单一步骤</strong><small>整理为一条行动</small></button>
        <button onClick={() => goTo('project', 'project')}><strong>多步结果</strong><small>整理为项目并记录下一步</small></button>
      </div>}

      {step === 'outcome' && <div className="gtd-options inbox-guided-options">
        <button onClick={() => goTo('details', 'waiting')}><strong>等待</strong><small>正在等别人或某个条件</small></button>
        <button onClick={() => goTo('details', 'reference')}><strong>参考</strong><small>留存信息，之后查阅</small></button>
        <button onClick={() => goTo('details', 'someday')}><strong>将来也许</strong><small>现在不承诺，之后再考虑</small></button>
      </div>}

      {step === 'project' && <div className="gtd-form">
        <div className="inbox-guided-project-modes" role="group" aria-label="项目处理方式">
          <button type="button" className={projectMode === 'existing' ? 'active' : ''} onClick={() => setProjectMode('existing')}>关联已有项目</button>
          <button type="button" className={projectMode === 'create' ? 'active' : ''} onClick={() => setProjectMode('create')}>新建项目</button>
        </div>
        {projectMode === 'existing' ? <label>项目<select value={existingProjectId} onChange={event => setExistingProjectId(event.target.value)}>
          <option value="">选择项目</option>
          {projectOptions.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}
        </select></label> : <>
          <label>项目名称<input value={projectName} onChange={event => setProjectName(event.target.value)} /></label>
          <label>预期结果<textarea rows={2} value={goal} onChange={event => setGoal(event.target.value)} /></label>
          <label>第一步行动（可稍后补）<input value={firstAction} onChange={event => setFirstAction(event.target.value)} /></label>
        </>}
      </div>}

      {step === 'details' && <div className="gtd-form">
        <label>{destination === 'done' ? '已完成事项' : '事项内容'}<input value={title} onChange={event => setTitle(event.target.value)} /></label>
        <label>备注<textarea rows={3} value={notes} onChange={event => setNotes(event.target.value)} /></label>
        <label>归属（项目或清单，可不选）<select value={container} onChange={event => setContainer(event.target.value)}>
          <option value="">无归属</option>
          {projects.map(project => <option key={project.id} value={project.id}>{project.kind === 'list' ? '清单' : '项目'} · {project.name}</option>)}
        </select></label>
        {destination === 'action' && <label>行动日期（可不填）<input type="date" value={date} onChange={event => setDate(event.target.value)} /></label>}
        {destination === 'waiting' && <>
          <label>在等谁/什么（可不填）<input value={waitingFor} onChange={event => setWaitingFor(event.target.value)} /></label>
          <label>跟进日期（可不填）<input type="date" value={reviewDate} onChange={event => setReviewDate(event.target.value)} /></label>
        </>}
      </div>}

      {error && <p role="alert" className="error-state">{error}</p>}
      <footer>
        <button className="btn" disabled={busy || history.length === 0} onClick={goBack}>上一步</button>
        {step === 'clarify' ? <button className="btn btn-primary" disabled={busy || !title.trim()} onClick={() => goTo('actionability')}>下一步</button>
          : (step === 'project' || step === 'details') && <button className="btn btn-primary" disabled={busy} onClick={save}>{busy ? '保存中…' : '确认保存'}</button>}
      </footer>
    </section>
  );
}
