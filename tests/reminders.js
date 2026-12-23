import assert from "node:assert/strict";
import { scheduler, calendar } from "../src/reminders.js";

const jobs = new Map();
let prompts = 0,
  allowed = false;
const schedule = scheduler({
  async cancel({ notifications: [{ id }] }) {
    jobs.delete(id);
  },
  async checkPermissions() {
    return { display: allowed ? "granted" : "prompt" };
  },
  async requestPermissions() {
    prompts++;
    return { display: allowed ? "granted" : "denied" };
  },
  async schedule({ notifications: [job] }) {
    jobs.set(job.id, job);
  },
});
assert.equal(await schedule(true, "07:15"), false);
assert.equal(prompts, 0);
assert.equal(await schedule(true, "07:15", true), false);
assert.equal(prompts, 1);
assert.equal(jobs.size, 0);
allowed = true;
await Promise.all([schedule(true, "07:15"), schedule(true, "20:30")]);
assert.equal(jobs.size, 1);
assert.deepEqual([...jobs.values()][0].schedule, {
  on: { hour: 20, minute: 30 },
  repeats: true,
});
await assert.rejects(schedule(true, "25:00"), RangeError);
await Promise.all([schedule(true, "10:00"), schedule(false)]);
assert.equal(jobs.size, 0);
const file = calendar("06:15", new Date(2026, 11, 31, 23, 30));
assert(file.includes("DTSTART:20270101T061500\r\n"));
assert(file.includes("RRULE:FREQ=DAILY\r\n"));
assert(file.endsWith("END:VCALENDAR\r\n"));
assert.throws(() => calendar("05:30\nSUMMARY:x"), RangeError);
console.log(
  "Reminder permission, replacement, cancellation and calendar rollover passed",
);
