import { strict as assert } from "node:assert";
import { test } from "node:test";
import { isSleepTime, minutesToTime, sleepHours, timeToMinutes } from "../src/lib/sleep-time";

test("calculates overnight and same-day sleep on the wake-up date", () => {
 assert.equal(sleepHours("23:15", "07:00"), 7.75);
 assert.equal(sleepHours("00:30", "08:15"), 7.75);
 assert.equal(sleepHours("14:00", "15:30"), 1.5);
 assert.equal(sleepHours("07:00", "07:00"), 24);
});
test("validates and rounds quarter-hour clock times", () => {
 assert.equal(isSleepTime("23:45"), true);
 assert.equal(isSleepTime("24:00"), false);
 assert.equal(isSleepTime("23:07"), false);
 assert.equal(isSleepTime(undefined), false);
 assert.equal(timeToMinutes("07:15"), 435);
 assert.equal(minutesToTime(-60), "23:00");
 assert.equal(minutesToTime(1440), "00:00");
});

test("maps the timeline from 8 PM before the wake-up day through 8 PM on that day", async () => {
 const { sleepTimelinePosition, sleepTimeAtTimelinePosition } = await import("../src/lib/sleep-time");
 assert.equal(sleepTimelinePosition("20:00", "bedtime"), 0);
 assert.equal(sleepTimelinePosition("23:00", "bedtime"), 180);
 assert.equal(sleepTimelinePosition("00:00", "wake"), 240);
 assert.equal(sleepTimelinePosition("07:00", "wake"), 660);
 assert.equal(sleepTimelinePosition("20:00", "wake"), 1440);
 assert.equal(sleepTimeAtTimelinePosition(180), "23:00");
 assert.equal(sleepTimeAtTimelinePosition(660), "07:00");
 assert.equal(sleepTimeAtTimelinePosition(1440), "20:00");
});
