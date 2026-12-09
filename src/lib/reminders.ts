import { blocksOn } from "./blocks";
import { addDays, key, sod } from "./dates";
import { isDue } from "./habits";
import type { Block, Habit, Lang, Task, Text } from "./types";

export interface Reminder { key: string; at: Date; title: string; body: string }

/** Minutes before a planner block starts that its reminder fires. */
export const BLOCK_LEAD_MIN = 15;

/**
 * The reminders due in the next `days` days, computed on the device and sent to the server,
 * which only has to deliver each one at its time (works with the app closed).
 */
export function upcomingReminders(
  data: { habits: Habit[]; blocks: Block[]; tasks: Task[] },
  from: Date, days: number, lang: Lang, body: { habit: string; block: string },
): Reminder[] {
  const L = (o?: Text | null) => (o ? o[lang] || o.ar || o.en : "");
  const out: Reminder[] = [];
  for (let i = 0; i < days; i++) {
    const d = addDays(sod(from), i), dk = key(d);
    for (const h of data.habits) {
      if (!h.remind || !isDue(h, d)) continue;
      const [hh, mm] = h.remind.split(":").map(Number);
      const at = new Date(d); at.setHours(hh, mm, 0, 0);
      out.push({ key: `habit:${h.id}:${dk}`, at, title: L(h.name), body: body.habit });
    }
    for (const b of blocksOn(data.blocks, d)) {
      if (b.task && data.tasks.find((t) => t.id === b.task)?.done) continue;
      const at = new Date(d.getTime() + (b.s * 60 - BLOCK_LEAD_MIN) * 60_000);
      out.push({ key: `block:${b.id}:${dk}`, at, title: L(b.title), body: body.block });
    }
  }
  return out.filter((r) => r.at > from).sort((a, b) => +a.at - +b.at);
}
