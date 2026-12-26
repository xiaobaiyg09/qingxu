import { describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import { initDb } from "../server/db";
import { buildApp } from "../server/app";
describe("feat-008 S-03 routing",()=>{it("updates inbox item to a selected destination and keeps waiting metadata",async()=>{const db=new Database(":memory:");initDb(db);const app=buildApp(db);const created=await app.inject({method:"POST",url:"/api/tasks",payload:{title:"等小王回复"}});const id=created.json().id;const res=await app.inject({method:"PATCH",url:`/api/tasks/${id}`,payload:{gtd_state:"waiting",waiting_for:"小王",review_date:"2026-12-28"}});expect(res.statusCode).toBe(200);expect(res.json()).toMatchObject({gtd_state:"waiting",waiting_for:"小王",review_date:"2026-12-28"});expect((await app.inject({method:"GET",url:"/api/tasks?filter=inbox"})).json()).toHaveLength(0);await app.close();db.close()})});
