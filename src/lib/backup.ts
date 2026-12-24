import type { Area, Block, Goal, Habit, Logs, Review, Task } from "./types";

export interface Backup {
  started: boolean;
  areas: Area[];
  habits: Habit[];
  goals: Goal[];
  tasks: Task[];
  blocks: Block[];
  logs: Logs;
  reviews: Review[];
}

const isArr = (x: unknown): x is unknown[] => Array.isArray(x);
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const hasId = (x: unknown) => isObj(x) && typeof x.id === "string";

/** Validate an exported Minka JSON file. Returns null when it is not a usable backup. */
export function parseBackup(text: string): Backup | null {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return null; }
  if (!isObj(raw)) return null;
  // Accept both the export format and a raw persisted localStorage value ({ state: {...} }).
  const s = isObj(raw.state) ? raw.state : raw;
  const lists = ["areas", "habits", "goals", "tasks"] as const;
  if (!lists.every((k) => isArr(s[k]) && (s[k] as unknown[]).every(hasId))) return null;
  if (!isArr(s.areas) || s.areas.length === 0) return null;
  return {
    started: true,
    areas: s.areas as Area[],
    habits: s.habits as Habit[],
    goals: s.goals as Goal[],
    tasks: s.tasks as Task[],
    blocks: isArr(s.blocks) ? (s.blocks.filter(hasId) as Block[]) : [],
    logs: isObj(s.logs) ? (s.logs as Logs) : {},
    reviews: isArr(s.reviews) ? (s.reviews as Review[]) : [],
  };
}
