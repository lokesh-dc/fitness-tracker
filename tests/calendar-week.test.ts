import { strict as assert } from "node:assert";
import { test } from "node:test";
import { calendarWeekIndex, calendarWeeksInPlan, dayInTimezone, mondayOf, planTemplateWeek, shiftDay } from "../src/lib/calendar-week";
import { toUTCStartOfDay } from "../src/lib/day-boundary";

test("calendar weeks begin Monday for every weekday, including Sunday and year boundaries",()=>{
 assert.equal(mondayOf("2026-12-02"),"2026-11-30");
 assert.equal(mondayOf("2026-12-06"),"2026-11-30");
 assert.equal(mondayOf("2027-01-01"),"2026-12-28");
 assert.equal(shiftDay("2026-12-31",1),"2027-01-01");
});
test("midweek plans keep their original template weeks and duration while displaying calendar weeks",()=>{
 assert.equal(calendarWeeksInPlan("2026-12-02",2),3);
 assert.equal(calendarWeekIndex("2026-12-02","2026-12-07"),1);
 assert.equal(planTemplateWeek("2026-12-02","2026-12-07"),1);
 assert.equal(planTemplateWeek("2026-12-02","2026-12-09"),2);
});
test("day keys remain the same UTC date regardless of system timezone",()=>{
 assert.equal(toUTCStartOfDay("2026-12-02").toISOString(),"2026-12-02T00:00:00.000Z");
});


test("today follows the user's timezone across midnight",()=>{
 const instant = new Date("2026-12-02T20:00:00Z");
 assert.equal(dayInTimezone(instant, "Asia/Kolkata"), "2026-12-03");
 assert.equal(dayInTimezone(instant, "America/Los_Angeles"), "2026-12-02");
});
