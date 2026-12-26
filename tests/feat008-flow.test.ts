import { describe,it,expect } from 'vitest';
import Database from 'better-sqlite3';
import { initDb } from '../server/db';
import { buildApp } from '../server/app';
describe('GTD complete flow',()=>{
 it('all four destinations remain distinct and calendar excludes non-actions',async()=>{
 const db=new Database(':memory:');initDb(db);const app=buildApp(db);
 for(const state of ['action','waiting','reference','someday']) {const t=(await app.inject({method:'POST',url:'/api/tasks',payload:{title:state,due_date:'2026-12-25'}})).json();expect((await app.inject({method:'PATCH',url:`/api/tasks/${t.id}`,payload:{gtd_state:state}})).statusCode).toBe(200);expect((await app.inject({method:'GET',url:`/api/tasks?filter=${state}`})).json()).toHaveLength(1)}
 const calendar=(await app.inject({method:'GET',url:'/api/tasks?range_start=2026-12-25&range_end=2026-12-25'})).json();expect(calendar.map((x:any)=>x.title)).toEqual(['action']);await app.close();db.close();
 });
 it('project creation is atomic and duplicate submission cannot create twice',async()=>{const db=new Database(':memory:');initDb(db);const app=buildApp(db);const t=(await app.inject({method:'POST',url:'/api/tasks',payload:{title:'季度复盘'}})).json();const input={method:'POST' as const,url:`/api/tasks/${t.id}/process`,payload:{destination:'project',title:'季度复盘',goal:'提交复盘',first:'导出数据'}};const r=await app.inject(input);expect(r.statusCode).toBe(200);expect((await app.inject(input)).statusCode).toBe(409);const tasks=(await app.inject({method:'GET',url:'/api/tasks?filter=action'})).json();expect(tasks).toHaveLength(1);expect(tasks[0].title).toBe('导出数据');expect((await app.inject({method:'GET',url:'/api/projects'})).json()).toHaveLength(1);await app.close();db.close()});
});
