"use server";

import { getServerSession } from "next-auth";
import { ObjectId } from "mongodb";
import { revalidatePath } from "next/cache";
import { authOptions } from "@/lib/auth";
import { getDb } from "@/lib/db-utils";

export type SleepEntry = { date: string; hours: number; quality: number };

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
  return entries.map(({ date, hours, quality }) => ({ date, hours, quality }));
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
  const db = await getDb();
  await db.collection("SleepLog").createIndex({ userId: 1, date: 1 }, { unique: true });
  await db.collection("SleepLog").updateOne(
    { userId, date },
    { $set: { hours: entry.hours, quality: entry.quality, updatedAt: new Date() }, $setOnInsert: { createdAt: new Date() } },
    { upsert: true },
  );
  revalidatePath("/dashboard");
}
