/**
 * Per-record sync. Every record (area, habit, goal, task, block, review, and each habit log entry)
 * carries its own last-edit time in `meta.ts`; deletions leave a tombstone in `meta.del`.
 * Two copies merge record by record: the newer edit of each record wins, so edits made on
 * different devices to different records are all kept.
 */
import type { Area, Block, Goal, Habit, Logs, Review, Task } from "./types";

export interface Meta { ts: Record<string, number>; del: Record<string, number> }
export interface Doc {
  started: boolean;
  areas: Area[];
  habits: Habit[];
  goals: Goal[];
  tasks: Task[];
  blocks: Block[];
  reviews: Review[];
  logs: Logs;
  updatedAt: number;
  meta: Meta;
}

const LISTS = ["areas", "habits", "goals", "tasks", "blocks", "reviews"] as const;
type ListKind = (typeof LISTS)[number];
type Item = { id?: string; week?: string };
const idOf = (kind: ListKind, x: Item) => (kind === "reviews" ? x.week! : x.id!);
const k = (kind: string, id: string) => `${kind}:${id}`;
const lk = (habit: string, date: string) => `log:${habit}:${date}`;

/** Tombstones older than this are dropped; a device offline for longer may bring a deleted record back. */
export const TOMBSTONE_DAYS = 120;

export const emptyMeta = (): Meta => ({ ts: {}, del: {} });

/** Record which records changed between two versions of the data. Returns a new Meta. */
export function track(prev: Omit<Doc, "meta" | "updatedAt">, next: Omit<Doc, "meta" | "updatedAt">, meta: Meta, now = Date.now()): Meta {
  const ts = { ...meta.ts }, del = { ...meta.del };
  for (const kind of LISTS) {
    const a = prev[kind] as Item[], b = next[kind] as Item[];
    if (a === b) continue;
    const before = new Map(a.map((x) => [idOf(kind, x), x]));
    const after = new Set<string>();
    for (const x of b) {
      const id = idOf(kind, x);
      after.add(id);
      const old = before.get(id);
      // A new object with the same content is not an edit.
      if (old !== x && (!old || JSON.stringify(old) !== JSON.stringify(x))) { ts[k(kind, id)] = now; delete del[k(kind, id)]; }
    }
    for (const id of before.keys()) if (!after.has(id)) { del[k(kind, id)] = now; delete ts[k(kind, id)]; }
  }
  if (prev.logs !== next.logs) {
    const habits = new Set([...Object.keys(prev.logs ?? {}), ...Object.keys(next.logs ?? {})]);
    for (const h of habits) {
      const a = prev.logs?.[h] ?? {}, b = next.logs?.[h] ?? {};
      if (a === b) continue;
      for (const d of new Set([...Object.keys(a), ...Object.keys(b)])) {
        if (a[d] === b[d]) continue;
        if (d in b) { ts[lk(h, d)] = now; delete del[lk(h, d)]; } else { del[lk(h, d)] = now; delete ts[lk(h, d)]; }
      }
    }
  }
  return { ts, del };
}

/** Merge two copies record by record. `a` keeps its order; records only in `b` are appended. */
export function merge(a: Doc, b: Doc): Doc {
  const ma = a.meta ?? emptyMeta(), mb = b.meta ?? emptyMeta();
  // Records edited at the same time (or legacy data with no times) go to the copy edited last overall.
  const aWinsTies = (a.updatedAt ?? 0) >= (b.updatedAt ?? 0);
  const ts: Record<string, number> = {}, del: Record<string, number> = {};
  const cutoff = Math.max(a.updatedAt ?? 0, b.updatedAt ?? 0) - TOMBSTONE_DAYS * 864e5;
  for (const [key, t] of [...Object.entries(ma.del), ...Object.entries(mb.del)]) if (t >= cutoff) del[key] = Math.max(del[key] ?? 0, t);

  const pick = (key: string, inA: boolean, inB: boolean): "a" | "b" | null => {
    const ta = inA ? ma.ts[key] ?? 0 : -1, tb = inB ? mb.ts[key] ?? 0 : -1;
    const newest = Math.max(ta, tb);
    if (del[key] !== undefined && del[key] >= newest) return null; // deleted at or after the last edit (a delete wins a tie)
    const side = ta === tb ? (aWinsTies ? "a" : "b") : ta > tb ? "a" : "b";
    if ((side === "a" && !inA) || (side === "b" && !inB)) return inA ? "a" : "b";
    ts[key] = Math.max(0, newest);
    delete del[key];
    return side;
  };

  const out = { ...(aWinsTies ? a : b) } as Doc;
  for (const kind of LISTS) {
    const la = (a[kind] ?? []) as Item[], lb = (b[kind] ?? []) as Item[];
    const mapB = new Map(lb.map((x) => [idOf(kind, x), x]));
    const mapA = new Map(la.map((x) => [idOf(kind, x), x]));
    const res: Item[] = [];
    for (const x of la) {
      const id = idOf(kind, x), side = pick(k(kind, id), true, mapB.has(id));
      if (side) res.push(side === "a" ? x : mapB.get(id)!);
    }
    for (const x of lb) {
      const id = idOf(kind, x);
      if (mapA.has(id)) continue;
      if (pick(k(kind, id), false, true)) res.push(x);
    }
    (out as unknown as Record<string, Item[]>)[kind] = res;
  }

  const logs: Logs = {};
  const hs = new Set([...Object.keys(a.logs ?? {}), ...Object.keys(b.logs ?? {})]);
  for (const h of hs) {
    const xa = a.logs?.[h] ?? {}, xb = b.logs?.[h] ?? {};
    for (const d of new Set([...Object.keys(xa), ...Object.keys(xb)])) {
      const side = pick(lk(h, d), d in xa, d in xb);
      if (!side) continue;
      (logs[h] ??= {})[d] = side === "a" ? xa[d] : xb[d];
    }
  }
  out.logs = logs;
  out.started = !!(a.started || b.started);
  out.updatedAt = Math.max(a.updatedAt ?? 0, b.updatedAt ?? 0);
  out.meta = { ts, del };
  return out;
}

/** True when two copies hold the same records and values (ignores bookkeeping). */
export function sameData(a: Doc, b: Doc) {
  const strip = (d: Doc) => JSON.stringify([d.started, ...LISTS.map((x) => d[x]), d.logs]);
  return strip(a) === strip(b);
}
