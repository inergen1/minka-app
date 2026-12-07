"use client";
import Link from "next/link";
import { HabitRow, TaskRow } from "@/components/bits";
import { Bars, Metric, RingMeter, Spark } from "@/components/charts";
import { Icon } from "@/components/icon";
import { SunDial } from "@/components/sun-dial";
import { blocksOn } from "@/lib/blocks";
import { addDays, daysBetween, fmt, hijri, key, nowHour, num, parse, time, weekStart } from "@/lib/dates";
import { progress } from "@/lib/goals";
import { isDone, isDue, streak } from "@/lib/habits";
import { habitDays } from "@/lib/series";
import { cvar, pct, today, useT } from "@/lib/use-t";
import type { Slot } from "@/lib/types";
import { useMinka, useUI } from "@/store/minka";

const SLOTS: [Slot, string][] = [["fajr", "sunrise"], ["morning", "sun"], ["dhuhr", "sun-medium"], ["asr", "cloud-sun"], ["maghrib", "sunset"], ["night", "moon"], ["anytime", "clock"]];

export function TodayView() {
  const { t, L, lang } = useT();
  const { habits, logs, tasks, goals, blocks, reviews } = useMinka();
  const openQA = useUI((s) => s.openQuickAdd);
  const d = today(), k = key(d);
  const due = habits.filter((h) => isDue(h, d));
  const doneN = due.filter((h) => isDone(logs, h, d)).length;
  const p = due.length ? doneN / due.length : 0;
  const top = habits.map((h) => [h, streak(logs, h, d)] as const).sort((a, b) => b[1] - a[1])[0];

  // This week (Saturday → today) and the last 30 days, for the charts.
  const ws = weekStart(d), weekN = daysBetween(ws, d) + 1;
  const week = habitDays(habits, logs, addDays(ws, 6), 7);
  const wDue = week.slice(0, weekN).reduce((a, x) => a + x.due, 0), wDone = week.slice(0, weekN).reduce((a, x) => a + x.done, 0);
  const month = habitDays(habits, logs, d, 30);
  const mAvg = month.reduce((a, x) => a + x.rate, 0) / month.length;

  const tToday = tasks.filter((x) => x.due === k || blocks.some((b) => b.task === x.id && b.date === k));
  const tDone = tToday.filter((x) => x.done).length;
  const nh = nowHour();
  const upcoming = blocksOn(blocks, d).filter((b) => b.s + b.d > nh).slice(0, 5);
  const nextG = goals.filter((g) => !g.parent && progress(g, goals, tasks) < 1).sort((a, b) => a.due.localeCompare(b.due))[0];
  const priorities = reviews[0]?.top.map((id) => tasks.find((x) => x.id === id)).filter((x) => x && !x.done) ?? [];

  const jump = (s: Slot) => {
    const el = document.getElementById(`slot-${s}`);
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
    el?.classList.remove("flash"); void el?.offsetWidth; el?.classList.add("flash");
  };

  return (
    <>
      <header className="today-head">
        <div>
          <h1 className="page-title">{new Date().getHours() < 12 ? t.morning : t.evening}</h1>
          <div className="dates">
            <span>{fmt(lang, d, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</span>
            <span className="hijri"><Icon name="moon-star" />{hijri(lang, d, { day: "numeric", month: "long", year: "numeric" })}</span>
          </div>
        </div>
        <button className="btn primary" onClick={() => openQA("habit")}><Icon name="plus" />{t.add}</button>
      </header>

      <SunDial habits={habits} logs={logs} onSlot={jump} />

      <section className="metrics" style={{ "--n": 4 } as React.CSSProperties}>
        <Metric label={t.habitsToday} value={`${pct(p)}%`} tone="var(--turq)"
          chart={<RingMeter value={p} size={58} label={`${pct(p)}%`}>{<span className="num" style={{ fontSize: 13 }}>{num(lang, doneN)}/{num(lang, due.length)}</span>}</RingMeter>}
          foot={t.doneOf(num(lang, doneN), num(lang, due.length))} />
        <Metric label={t.thisWeek} value={`${pct(wDue ? wDone / wDue : 0)}%`} tone="var(--lapis)"
          chart={<Bars height={46} label={t.thisWeek} data={week.map((x, i) => ({ v: i < weekN ? x.rate : null, hi: x.key === k, label: t.weekdayLetter[x.date.getDay()], title: `${x.done}/${x.due}` }))} max={1} />} />
        <Metric label={t.last30} value={`${pct(mAvg)}%`} unit={t.avg} tone="var(--gold)"
          chart={<Spark values={month.map((x) => x.rate)} max={1} label={t.last30} />} />
        <Metric label={t.topStreak} value={num(lang, top?.[1] ?? 0)} tone="var(--gold)"
          foot={top && top[1] ? L(top[0].name) : "—"}
          chart={<Bars height={40} showLabels={false} label={t.topStreak} max={1}
            data={habits.map((h) => [h, streak(logs, h, d)] as const).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([h, s], i, arr) => ({ v: s / Math.max(1, arr[0][1]), hi: i === 0, color: `var(--a-${h.area})`, title: `${L(h.name)}: ${s}` }))} />} />
      </section>

      <div className="today-grid2">
        <section className="panel">
          <div className="panel-head"><h2>{t.habitsToday}</h2><span className="muted small num">{t.doneOf(num(lang, doneN), num(lang, due.length))}</span></div>
          {due.length === 0 && <p className="empty">{t.noHabits}</p>}
          {SLOTS.map(([sl, icon]) => {
            const hs = due.filter((h) => h.slot === sl);
            if (!hs.length) return null;
            const sd = hs.filter((h) => isDone(logs, h, d)).length;
            return (
              <div className="slot" id={`slot-${sl}`} key={sl}>
                <div className="slot-title"><Icon name={icon} />{t.slots[sl]}<span className="slot-count num">{num(lang, sd)}/{num(lang, hs.length)}</span></div>
                {hs.map((h) => <HabitRow key={h.id} habit={h} />)}
              </div>
            );
          })}
        </section>

        <div className="today-side">
          <section className="panel">
            <div className="panel-head"><h2>{t.nextUp}</h2>
              <Link className="btn ghost small" href="/calendar" aria-label={t.nav.calendar}><Icon name="calendar-days" /></Link></div>
            {upcoming.length ? (
              <div className="next-list">
                {upcoming.map((b) => (
                  <div className={`next-item${nh >= b.s ? " now" : ""}`} key={b.id} style={cvar(b.area)}>
                    <time>{time(lang, b.s)}</time>
                    <div><div className="nt">{L(b.title)}</div><div className="nm"><span className="dot" />{time(lang, b.s)} – {time(lang, b.s + b.d)}</div></div>
                  </div>
                ))}
              </div>
            ) : <p className="empty">{t.nothingNext}</p>}
          </section>

          <section className="panel">
            <div className="panel-head"><h2>{t.tasksToday}</h2>
              {tToday.length > 0 && <RingMeter value={tDone / tToday.length} size={34} thickness={5} label={`${tDone}/${tToday.length}`} />}</div>
            {priorities.length > 0 && priorities.map((x) => <TaskRow key={x!.id} task={x!} />)}
            {tToday.length ? tToday.filter((x) => !priorities.includes(x)).map((x) => <TaskRow key={x.id} task={x} />) : priorities.length === 0 && <p className="empty">{t.noTasks}</p>}
          </section>

          <section className="panel focus-goal" style={nextG ? cvar(nextG.area) : undefined}>
            <div className="panel-head"><h2>{t.nextGoal}</h2></div>
            {nextG ? <>
              <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
                <RingMeter value={progress(nextG, goals, tasks)} size={62} label={`${pct(progress(nextG, goals, tasks))}%`}>
                  <span className="num">{pct(progress(nextG, goals, tasks))}%</span>
                </RingMeter>
                <div style={{ minWidth: 0 }}>
                  <div className="goal-title">{L(nextG.title)}</div>
                  <p className="muted small">{t.due} {fmt(lang, parse(nextG.due), { day: "numeric", month: "long" })} · {t.days(Math.max(0, daysBetween(d, parse(nextG.due))))} {t.left}</p>
                </div>
              </div>
              {nextG.why && L(nextG.why) && <p className="why"><Icon name="quote" /><span>{L(nextG.why)}</span></p>}
            </> : <p className="empty">{t.noGoalSoon}</p>}
          </section>
        </div>
      </div>
    </>
  );
}
