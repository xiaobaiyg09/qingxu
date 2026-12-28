// 前后端共享的类型定义（PRD 第五部分数据契约）

export type ContainerKind = "project" | "list";

export interface WeeklyPlan {
  week_start: string;
  content: string;
  revision: number;
  created_at: string | null;
  updated_at: string | null;
}

export type ProjectStatus =
  | "active"
  | "paused"
  | "someday"
  | "completed"
  | "archived";

export type TaskStatus = "todo" | "doing" | "done";

export type TaskPriority = "none" | "low" | "medium" | "high";
export type ScheduleType = "none" | "all_day" | "timed";
export type GtdState = "inbox" | "action" | "waiting" | "reference" | "someday";

export type Influence = "high" | "medium" | "low";

export interface Project {
  id: number;
  kind: ContainerKind;
  name: string;
  color: string | null;
  icon: "folder" | "flags" | "calendar-classic" | "people-body" | "timeline" | "tag";
  group_name: string | null;
  group_id?: number | null;
  priority?: number;
  sort_order?: number;
  status: ProjectStatus;
  goal: string | null;
  notes: string | null;
  due_date: string | null;
  initiatives: string | null;
  next_action_task_id: number | null;
  next_action_text: string | null;
  pinned: number;
  created_at: string;
  updated_at: string;
}

export interface Task {
  id: number;
  title: string;
  project_id: number | null;
  gtd_state: GtdState;
  waiting_for: string | null;
  review_date: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  due_date: string | null;
  schedule_type: ScheduleType;
  start_date: string | null;
  end_date: string | null;
  start_time: string | null;
  end_time: string | null;
  notes: string | null;
  parent_id: number | null;
  sort_order: number | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Tag {
  id: number;
  name: string;
}

export interface Stakeholder {
  id: number;
  project_id: number;
  name: string;
  role: string | null;
  influence: Influence;
  expectation: string | null;
  created_at: string;
}

export interface CommunicationLog {
  id: number;
  stakeholder_id: number;
  content: string;
  date: string;
  created_at: string;
}

export interface ProgressLog {
  id: number;
  project_id: number;
  content: string;
  date: string;
  created_at: string;
  source_task_id?: number | null;
  auto_generated?: 0 | 1;
}
