import type { FastifyInstance } from 'fastify';
import type Database from 'better-sqlite3';
export function registerGtdRoutes(app: FastifyInstance, db: Database.Database) {
  app.post('/api/tasks/:id/process', async (req, reply) => {
    const { id } = req.params as {id:string};
    const b = req.body as { destination:string; title?:string; goal?:string; first?:string; notes?:string };
    if(b.destination !== 'project' || !b.title?.trim() || !b.goal?.trim()) return reply.code(400).send({error:'请填写项目名称和预期结果'});
    const result = db.transaction(() => {
      const source=db.prepare('SELECT * FROM tasks WHERE id=?').get(id) as {gtd_state:string;notes:string|null}|undefined;
      if(!source) return {error:'事项不存在',code:404};
      if(source.gtd_state!=='inbox' && source.gtd_state!=='someday') return {error:'事项已处理，请刷新',code:409};
      const ts=new Date().toISOString();
      const p=db.prepare("INSERT INTO projects(name,goal,notes,kind,status,created_at,updated_at) VALUES(?,?,?,'project','active',?,?)").run(b.title!.trim(),b.goal!.trim(),b.notes ?? source.notes,ts,ts);
      // 原事项作为项目来源保留参考文本，不重复作为行动。
      db.prepare("UPDATE tasks SET gtd_state='reference',project_id=?,updated_at=? WHERE id=?").run(p.lastInsertRowid,ts,id);
      if(b.first?.trim()) {
        const t=db.prepare("INSERT INTO tasks(title,project_id,gtd_state,created_at,updated_at) VALUES(?,?,'action',?,?)").run(b.first.trim(),p.lastInsertRowid,ts,ts);
        db.prepare('UPDATE projects SET next_action_task_id=? WHERE id=?').run(t.lastInsertRowid,p.lastInsertRowid);
      }
      return {project_id:Number(p.lastInsertRowid)};
    })();
    if('error' in result) return reply.code(result.code!).send({error:result.error});
    return result;
  });
}
