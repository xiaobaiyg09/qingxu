import { afterEach, expect, it, vi } from 'vitest';
import Database from 'better-sqlite3';
import { initDb } from '../server/db';
import { buildApp } from '../server/app';
afterEach(()=>vi.useRealTimers());
it('到日期自动进行中，不等待时刻；未来、无日期和完成任务保持状态，跨天生效',async()=>{
 vi.useFakeTimers({toFake:["Date"]});vi.setSystemTime(new Date(2026,11,25,0,1));
 const db=new Database(':memory:');initDb(db);const app=buildApp(db);
 for(const [title,schedule] of [['当日晚间',{start_date:'2026-12-25',end_date:'2026-12-25',start_time:'23:00',end_time:'23:30',schedule_type:'timed'}],['过期',{due_date:'2026-12-24'}],['明天',{due_date:'2026-12-26'}],['无日期',{}],['已完成',{due_date:'2026-12-25',status:'done'}]] as const) await app.inject({method:'POST',url:'/api/tasks',payload:{title,...schedule}});
 const tasks=(await app.inject({method:'GET',url:'/api/tasks'})).json();
 const statuses=Object.fromEntries(tasks.map((t:any)=>[t.title,t.status]));expect(statuses).toEqual({'当日晚间':'doing','过期':'doing','明天':'todo','无日期':'todo','已完成':'done'});
 vi.setSystemTime(new Date(2026,11,26,0,1));const next=(await app.inject({method:'GET',url:'/api/tasks'})).json();expect(next.find((t:any)=>t.title==='明天').status).toBe('doing');
 await app.close();db.close();
});
