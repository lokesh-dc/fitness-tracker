"use client";

import { StreakWidget } from "./widgets/StreakWidget";
import { CalendarWidget } from "./widgets/CalendarWidget";
import { WeekSnapshotWidget } from "./widgets/WeekSnapshotWidget";
import { NextWorkoutWidget } from "./widgets/NextWorkoutWidget";
import type { WorkoutCalendarMonth } from "@/lib/workout-calendar";

interface HomeSidebarProps {
  streakData: any;
  workoutCalendar: WorkoutCalendarMonth | null;
  todayDateStr: string;
  weekSnapshot: any;
  nextWorkout: any;
  isFirstWorkoutUser?: boolean;
}

export function HomeSidebar({ 
  streakData, 
  workoutCalendar,
  todayDateStr,
  weekSnapshot, 
  nextWorkout,
  isFirstWorkoutUser = false,
}: HomeSidebarProps) {
  return (
    <>
      <StreakWidget data={streakData} isFirstWorkoutUser={isFirstWorkoutUser} />
      <CalendarWidget initialCalendar={workoutCalendar} initialToday={todayDateStr} />
      <WeekSnapshotWidget data={weekSnapshot} isFirstWorkoutUser={isFirstWorkoutUser} />
      <NextWorkoutWidget data={nextWorkout} />
    </>
  );
}
