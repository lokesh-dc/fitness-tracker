import { strict as assert } from "node:assert";
import { test } from "node:test";
import { buildPlanReportData, type ReportLog, type ReportTemplate } from "../src/lib/reports/plan-report";

const templates: ReportTemplate[] = [
 {weekNumber:1, dayOfWeek:1, exercises:[{}]},
 {weekNumber:1, dayOfWeek:3, exercises:[{}]},
 {weekNumber:2, dayOfWeek:1, exercises:[]},
];
const logs: ReportLog[] = [
 {date:"2026-01-05",bodyWeight:70,exercises:[]},
 {date:"2026-01-07",durationSeconds:3600,exercises:[{exerciseId:"bench",name:"Bench",sets:[{weight:40,reps:8},{weight:45,reps:6}]}]},
 {date:"2026-01-08",bodyWeight:71,exercises:[{exerciseId:"bench",name:"Bench",sets:[{weight:50,reps:5},{weight:100,reps:2,completed:false}]},{exerciseId:"custom",name:"Custom",sets:[{weight:0,reps:10}]}]},
 {date:"2026-01-12",exercises:[{exerciseId:"bench",name:"Bench",sets:[{weight:55,reps:5}]}]},
 {date:"2026-01-14",exercises:[{exerciseId:"bench",name:"Bench",sets:[{weight:60,reps:5}]}]},
];
const definitions=[{id:"bench",name:"Bench",muscleGroup:"Chest"}];

test("reports workout days separately from weight-only entries and honours weekly schedule overrides",()=>{
 const result=buildPlanReportData("2026-01-05",2,logs,templates,definitions,"2026-01-12");
 assert.equal(result.totalSessions,3);
 assert.deepEqual(result.loggedDates,["2026-01-07","2026-01-08","2026-01-12"]);
 assert.deepEqual(result.scheduledDates,["2026-01-05","2026-01-07","2026-01-14"]);
 assert.deepEqual(result.adherence,{scheduled:2,completed:1,percent:50});
 assert.deepEqual(result.weeklyVolume.map(w=>[w.scheduled,w.completed,w.logged,w.complete]),[[2,1,2,true],[0,0,1,false]]);
 assert.equal(result.bodyWeightSeries.length,2);
 assert.equal(result.weightChange,1);
 assert.equal(result.totalSets,5);
 assert.equal(result.totalVolume,1115);
 assert.equal(result.durationCount,1);
 assert.equal(result.unclassifiedCount,1);
 assert.deepEqual(result.muscleSplit[0],{muscleGroup:"Chest",sets:4,totalVolume:1115,days:3});
 assert.deepEqual(result.exerciseProgress[0].points.map(p=>p.weight),[45,50,55]);
});

test("upcoming days and zero-weight exercises do not create false progress",()=>{
 const result=buildPlanReportData("2026-01-05",2,logs,templates,definitions,"2026-01-05");
 assert.equal(result.totalSessions,0);
 assert.equal(result.weeklyVolume[1].elapsed,false);
 assert.equal(result.adherence.completed,0);
 assert.equal(result.bodyWeightSeries.length,1);
 assert.equal(result.exerciseProgress.length,0);
});

test("calendar weeks run Monday to Sunday without changing midweek plan dates or template assignments",()=>{
 const result=buildPlanReportData("2026-01-07",2,[
  {date:"2026-01-07",exercises:[{name:"Press",sets:[{weight:10,reps:1}]}]},
  {date:"2026-01-12",exercises:[{name:"Press",sets:[{weight:20,reps:1}]}]},
  {date:"2026-01-14",exercises:[{name:"Press",sets:[{weight:30,reps:1}]}]},
  {date:"2026-01-20",exercises:[{name:"Press",sets:[{weight:40,reps:1}]}]},
 ],[{weekNumber:1,dayOfWeek:1,exercises:[{}]},{weekNumber:1,dayOfWeek:3,exercises:[{}]},{weekNumber:2,dayOfWeek:3,exercises:[]}],[],"2026-01-20");
 assert.deepEqual(result.weeklyVolume.map(w=>w.volume),[10,50,40]);
 assert.deepEqual(result.weeklyVolume.map(w=>w.logged),[1,2,1]);
 assert.deepEqual(result.weeklyVolume.map(w=>w.complete),[false,true,false]);
 assert.deepEqual(result.scheduledDates,["2026-01-07","2026-01-12","2026-01-19"]);
 assert.equal(result.totalSessions,4);
});
