import { expect, it } from "vitest";
import type { Project as SharedProject, Task as SharedTask } from "../shared/types";
import type { Project as WebProject, Task as WebTask } from "../web/src/types";

type Assert<T extends true> = T;
type HasKey<T, K extends PropertyKey> = K extends keyof T ? true : false;
type Not<T extends boolean> = T extends true ? false : true;

type SharedTaskHasSchedule = Assert<HasKey<SharedTask, "schedule_type">>;
type WebTaskHasSchedule = Assert<HasKey<WebTask, "schedule_type">>;
type SharedProjectHasNoSchedule = Assert<Not<HasKey<SharedProject, "schedule_type">>>;
type WebProjectHasNoSchedule = Assert<Not<HasKey<WebProject, "schedule_type">>>;

it("S-02：排期字段属于 Task 而不是 Project", () => {
  const contract: [
    SharedTaskHasSchedule,
    WebTaskHasSchedule,
    SharedProjectHasNoSchedule,
    WebProjectHasNoSchedule,
  ] = [true, true, true, true];
  expect(contract).toEqual([true, true, true, true]);
});
