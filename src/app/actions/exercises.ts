"use server";

import { getDb } from "@/lib/db-utils";
import { ExerciseDefinition } from "@/types/workout";
import type { Muscle } from "@/lib/muscles";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { ObjectId } from "mongodb";

export async function getExercises(): Promise<ExerciseDefinition[]> {
    try {
        const db = await getDb();
        const exercisesRaw = await db.collection("Exercises").find({}).sort({ name: 1 }).toArray();

        return exercisesRaw.map(ex => {
            const { _id, ...rest } = ex;
            return { id: _id.toString(), ...rest } as ExerciseDefinition;
        });
    } catch (error) {
        console.error("Error fetching exercises:", error);
        return [];
    }
}

export interface ExplorerExerciseItem {
    id: string;
    name: string;
    muscleGroup: string;
    unit: string;
    isCustom?: boolean;
    prWeight?: number;
    prReps?: number;
    prDate?: string;
    hasLogged: boolean;
}

export async function getExerciseExplorerData(): Promise<ExplorerExerciseItem[]> {
    try {
        const session = await getServerSession(authOptions);
        const db = await getDb();

        const exercisesRaw = await db.collection("Exercises").find({}).sort({ name: 1 }).toArray();

        const prMap: Record<string, { prWeight: number; prReps: number; prDate?: string }> = {};

        if (session?.user) {
            const userId = new ObjectId((session.user as any).id);
            const records = await db.collection("ExerciseRecords").find({ userId }).toArray();
            records.forEach((r) => {
                if (r.exerciseName) {
                    prMap[r.exerciseName.toLowerCase()] = {
                        prWeight: r.maxWeight || 0,
                        prReps: r.maxReps || 0,
                        prDate: r.prDate ? new Date(r.prDate).toISOString() : undefined,
                    };
                }
            });
        }

        return exercisesRaw.map((ex) => {
            const pr = prMap[ex.name?.toLowerCase()];
            return {
                id: ex._id.toString(),
                name: ex.name,
                muscleGroup: ex.muscleGroup || "Other",
                unit: ex.unit || "reps",
                isCustom: Boolean(ex.isCustom),
                prWeight: pr?.prWeight,
                prReps: pr?.prReps,
                prDate: pr?.prDate,
                hasLogged: Boolean(pr),
            };
        });
    } catch (error) {
        console.error("Error fetching explorer exercises:", error);
        return [];
    }
}

export async function addCustomExercise(data: { name: string; muscleGroup: string; unit: 'reps' | 'steps' | 'secs' | 'mins' }): Promise<ExerciseDefinition | null> {
    try {
        const db = await getDb();

        // Check if the exercise already exists (case insensitive)
        const existing = await db.collection("Exercises").findOne({ name: { $regex: new RegExp(`^${data.name}$`, 'i') } });
        if (existing) {
            const { _id, ...rest } = existing;
            return { id: _id.toString(), ...rest } as ExerciseDefinition;
        }

        const doc = {
            name: data.name,
            muscleGroup: data.muscleGroup as Muscle | 'Cardio',
            unit: data.unit,
            isCustom: true,
            createdAt: new Date(),
        };

        const result = await db.collection("Exercises").insertOne(doc);

        return {
            id: result.insertedId.toString(),
            name: doc.name,
            muscleGroup: doc.muscleGroup,
            unit: doc.unit,
            isCustom: true
        };
    } catch (error) {
        console.error("Error adding custom exercise:", error);
        return null;
    }
}
