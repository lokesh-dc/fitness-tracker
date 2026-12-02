"use client";

import { useRef } from "react";
import { Moon, Sun } from "lucide-react";
import { isSleepTime, minutesToTime, sleepHours, timeToMinutes, sleepTimelinePosition, sleepTimeAtTimelinePosition } from "@/lib/sleep-time";

function displayTime(time: string) {
 const minutes = timeToMinutes(time);
 const hour = Math.floor(minutes / 60);
 return `${hour % 12 || 12}:${String(minutes % 60).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
}

interface Props {
 bedtime: string;
 wakeTime: string;
 onBedtimeChange: (value: string) => void;
 onWakeTimeChange: (value: string) => void;
}

export function SleepTimeRange({ bedtime, wakeTime, onBedtimeChange, onWakeTimeChange }: Props) {
 const trackRef = useRef<HTMLDivElement>(null);
 const drag = useRef<"bedtime" | "wake" | null>(null);
 const start = timeToMinutes(bedtime), end = timeToMinutes(wakeTime);
 const startPosition = sleepTimelinePosition(bedtime, "bedtime");
 const endPosition = sleepTimelinePosition(wakeTime, "wake");
 const startPercent = startPosition / 1440 * 100, endPercent = endPosition / 1440 * 100;
 const wraps = startPosition >= endPosition;
 const outsideWindow = (start < end ? start : start - 1440) < -240 || end > 1200;
 const hours = sleepHours(bedtime, wakeTime);
 const minutes = Math.round(hours * 60);
 const duration = `${Math.floor(minutes / 60)}h${minutes % 60 ? ` ${minutes % 60}m` : ""}`;
 const update = (which: "bedtime" | "wake", value: number) => {
  const position = Math.max(which === "wake" ? 15 : 0, Math.min(which === "wake" ? 1440 : 1425, value));
  const time = sleepTimeAtTimelinePosition(position);
  if (which === "bedtime") onBedtimeChange(time); else onWakeTimeChange(time);
 };
 const pointerValue = (clientX: number) => {
  const rect = trackRef.current?.getBoundingClientRect();
  return rect && rect.width ? Math.round(Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)) * 1440 / 15) * 15 : 0;
 };
 const handleKey = (event: React.KeyboardEvent, which: "bedtime" | "wake") => {
  const value = which === "bedtime" ? startPosition : endPosition;
  let next: number;
  switch (event.key) {
   case "ArrowRight": case "ArrowUp": next = value + 15; break;
   case "ArrowLeft": case "ArrowDown": next = value - 15; break;
   case "PageUp": next = value + 60; break;
   case "PageDown": next = value - 60; break;
   case "Home": next = which === "bedtime" ? 0 : 15; break;
   case "End": next = which === "bedtime" ? 1425 : 1440; break;
   default: return;
  }
  event.preventDefault(); update(which, next);
 };
 const onTimeInput = (value: string, which: "bedtime" | "wake") => {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return;
  const rounded = Math.min(1425, Math.round(timeToMinutes(value) / 15) * 15);
  const time = minutesToTime(rounded);
  if (which === "bedtime") onBedtimeChange(time); else onWakeTimeChange(time);
 };
 return <div className="space-y-4">
  <div className="flex items-start justify-between gap-3"><div><p className="text-sm font-semibold">When did you sleep?</p><p className="text-xs text-foreground/50 mt-1">Drag both handles or tap a time to edit it.</p></div><span className="rounded-xl bg-indigo-500/10 px-3 py-1.5 text-sm font-bold text-indigo-400 whitespace-nowrap">{duration}</span></div>
  <div className="rounded-2xl border border-indigo-400/15 bg-indigo-500/[0.06] px-4 pt-5 pb-4">
   <div className="flex justify-between gap-2"><div><p className="text-xs text-foreground/55 flex items-center gap-1.5"><Moon className="h-3.5 w-3.5 text-indigo-400"/> Bedtime</p><div className="relative mt-1 w-fit text-base font-bold tabular-nums focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-indigo-400"><span aria-hidden="true">{displayTime(bedtime)}</span><input aria-label="Edit bedtime" type="time" step="900" value={bedtime} onChange={event=>onTimeInput(event.target.value,"bedtime")} onBlur={event=>{if (!isSleepTime(event.target.value)) event.currentTarget.value=bedtime;}} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" /></div></div><div className="text-right"><p className="text-xs text-foreground/55 flex items-center justify-end gap-1.5"><Sun className="h-3.5 w-3.5 text-amber-400"/> Wake up</p><div className="relative mt-1 ml-auto w-fit text-base font-bold tabular-nums focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-indigo-400"><span aria-hidden="true">{displayTime(wakeTime)}</span><input aria-label="Edit wake-up time" type="time" step="900" value={wakeTime} onChange={event=>onTimeInput(event.target.value,"wake")} onBlur={event=>{if (!isSleepTime(event.target.value)) event.currentTarget.value=wakeTime;}} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" /></div></div></div>
   <div className="px-3 mt-6 mb-3"><div ref={trackRef} className="relative h-3 rounded-full bg-foreground/10 touch-none cursor-pointer" onPointerDown={event => {const value = pointerValue(event.clientX); const target = event.target as HTMLElement; const which = target.dataset.handle === "bedtime" || target.dataset.handle === "wake" ? target.dataset.handle : Math.abs(value-startPosition) <= Math.abs(value-endPosition) ? "bedtime" : "wake"; drag.current = which; event.currentTarget.setPointerCapture(event.pointerId); update(which,value);}} onPointerMove={event => {if (drag.current) update(drag.current,pointerValue(event.clientX));}} onPointerUp={event => {drag.current=null; if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);}} onPointerCancel={() => {drag.current=null;}}>
    {!wraps ? <div className="absolute inset-y-0 rounded-full bg-indigo-400" style={{left:`${startPercent}%`,width:`${endPercent-startPercent}%`}}/> : <><div className="absolute inset-y-0 left-0 rounded-l-full bg-indigo-400" style={{width:`${endPercent}%`}}/><div className="absolute inset-y-0 right-0 rounded-r-full bg-indigo-400" style={{left:`${startPercent}%`}}/></>}
    {([ ["bedtime", startPercent, bedtime], ["wake", endPercent, wakeTime] ] as const).map(([which,position,value])=><button key={which} type="button" role="slider" data-handle={which} aria-label={which === "bedtime" ? "Bedtime" : "Wake-up time"} aria-valuemin={which === "bedtime" ? 0 : 15} aria-valuemax={which === "bedtime" ? 1425 : 1440} aria-valuenow={which === "bedtime" ? startPosition : endPosition} aria-valuetext={displayTime(value)} onKeyDown={event=>handleKey(event,which)} className="absolute top-1/2 z-10 h-7 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-indigo-400 bg-background shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400" style={{left:`${position}%`}} />)}
   </div></div>
   <div className="px-3"><div className="relative h-9 text-[10px] font-medium text-foreground/45"><span className="absolute left-0">8 PM<br/><span className="font-normal">Previous day</span></span><span className="absolute -translate-x-1/2" style={{left:"16.67%"}}>12 AM</span><span className="absolute left-1/2 -translate-x-1/2">8 AM</span><span className="absolute -translate-x-1/2" style={{left:"83.33%"}}>4 PM</span><span className="absolute right-0 text-right">8 PM<br/><span className="font-normal">Wake day</span></span></div></div>
   <p className="mt-4 text-xs text-foreground/55">{start === end ? "Same time means 24 hours of sleep." : start > end ? "Bedtime is on the day before your wake-up date." : "Bedtime and wake-up are on the same day."}</p>
   {outsideWindow && <p className="mt-1 text-xs text-foreground/50">Part of this sleep period falls outside the 8 PM–8 PM timeline; tap the times above for exact values.</p>}
  </div>
 </div>;
}
