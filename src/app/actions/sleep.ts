"use server";

import { getServerSession } from "next-auth";
import { ObjectId } from "mongodb";
import { revalidatePath } from "next/cache";
import { authOptions } from "@/lib/auth";
import { getDb } from "@/lib/db-utils";
import { isSleepTime, sleepHours } from "@/lib/sleep-time";

export type SleepEntry = { date: string; hours: number; quality: number; bedtime?: string; wakeTime?: string };

async function currentUserId() {
  const session = await getServerSession(authOptions);
  const id = (session?.user as { id?: string } | undefined)?.id;
  if (!id || !ObjectId.isValid(id)) throw new Error("Unauthorized");
  return new ObjectId(id);
}

export async function getSleepEntries(): Promise<SleepEntry[]> {
  const userId = await currentUserId();
  const db = await getDb();
  const entries = await db.collection("SleepLog").find({ userId }).sort({ date: -1 }).limit(30).toArray();
  return entries.map(({ date, hours, quality, bedtime, wakeTime }) => ({ date, hours, quality, ...(isSleepTime(bedtime) && isSleepTime(wakeTime) ? { bedtime, wakeTime } : {}) }));
}

export async function saveSleepEntry(entry: SleepEntry): Promise<void> {
  const userId = await currentUserId();
  const date = typeof entry?.date === "string" ? entry.date : "";
  const parsed = new Date(`${date}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date ||
      !Number.isFinite(entry.hours) || entry.hours < 0 || entry.hours > 24 || entry.hours * 4 % 1 !== 0 ||
      !Number.isInteger(entry.quality) || entry.quality < 1 || entry.quality > 5) {
    throw new Error("Invalid sleep entry");
  }
  const hasTimes = entry.bedtime !== undefined || entry.wakeTime !== undefined;
  if (hasTimes && (!isSleepTime(entry.bedtime) || !isSleepTime(entry.wakeTime) || sleepHours(entry.bedtime, entry.wakeTime) !== entry.hours)) {
    throw new Error("Invalid sleep times");
  }
  const db = await getDb();
  await db.collection("SleepLog").createIndex({ userId: 1, date: 1 }, { unique: true });
  await db.collection("SleepLog").updateOne(
    { userId, date },
    { $set: { hours: entry.hours, quality: entry.quality, ...(hasTimes ? { bedtime: entry.bedtime, wakeTime: entry.wakeTime } : {}), updatedAt: new Date() }, ...(!hasTimes ? { $unset: { bedtime: "", wakeTime: "" } } : {}), $setOnInsert: { createdAt: new Date() } },
    { upsert: true },
  );
  revalidatePath("/dashboard");
}
