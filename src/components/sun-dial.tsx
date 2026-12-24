"use client";
import { useState, useSyncExternalStore } from "react";
import { time } from "@/lib/dates";
import { isDone, isDue } from "@/lib/habits";
import { CITIES } from "@/lib/places";
import { NOMINAL, prayerTimes, type PrayerKey, type PrayerTimes } from "@/lib/sun";
import { today, useT } from "@/lib/use-t";
import type { Habit, Logs, Slot } from "@/lib/types";
import { useMinka } from "@/store/minka";
import { Icon } from "./icon";

// Two drawings: wide for desktop, compact (fewer units, so text stays readable) for phones.
const WIDE = { W: 1000, BASE: 182, PEAK: 128, X0: 40, X1: 960 };
const COMPACT = { W: 560, BASE: 160, PEAK: 112, X0: 26, X1: 534 };
const mq = "(max-width: 640px)";
const subscribe = (f: () => void) => { const m = matchMedia(mq); m.addEventListener("change", f); return () => m.removeEventListener("change", f); };
const PRAYERS: PrayerKey[] = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"];

/** Where each habit slot sits in the day, from the prayer times. */
export function slotHour(slot: Slot, p: PrayerTimes): number | null {
  switch (slot) {
    case "fajr": return p.fajr + 0.45;
    case "morning": return (p.sunrise + p.dhuhr) / 2;
    case "dhuhr": return p.dhuhr + 0.5;
    case "asr": return p.asr + 0.45;
    case "maghrib": return p.maghrib + 0.35;
    case "night": return p.isha + 1.4;
    default: return null;
  }
}

/** The day as the sun's path: prayer times on the horizon, the sun at the current time, habit slots on the arc. */
export function SunDial({ habits, logs, onSlot }: { habits: Habit[]; logs: Logs; onSlot?: (s: Slot) => void }) {
  const { t, lang } = useT();
  const place = useMinka((s) => s.place);
  const setPlace = useMinka((s) => s.setPlace);
  const [locating, setLocating] = useState(false);
  const compact = useSyncExternalStore(subscribe, () => matchMedia(mq).matches, () => false);
  const { W, BASE, PEAK, X0, X1 } = compact ? COMPACT : WIDE;
  const d = today();
  const p = place ? prayerTimes(new Date(), place) : NOMINAL;
  const t0 = p.fajr - 0.6, t1 = p.isha + 2.2;
  const rtl = lang === "ar";
  const x = (h: number) => { const u = (Math.min(t1, Math.max(t0, h)) - t0) / (t1 - t0); return rtl ? X1 - u * (X1 - X0) : X0 + u * (X1 - X0); };
  const alt = (h: number) => {
    if (h >= p.sunrise && h <= p.maghrib) return Math.sin((Math.PI * (h - p.sunrise)) / (p.maghrib - p.sunrise));
    const dist = h < p.sunrise ? p.sunrise - h : h - p.maghrib; // twilight: a shallow dip under the horizon
    return -0.14 * Math.min(1, dist / 1.6);
  };
  const y = (h: number) => BASE - alt(h) * PEAK;
  const path = (a: number, b: number) => {
    const n = 90, pts: string[] = [];
    for (let i = 0; i <= n; i++) { const h = a + ((b - a) * i) / n; pts.push(`${i ? "L" : "M"}${x(h).toFixed(1)},${y(h).toFixed(1)}`); }
    return pts.join("");
  };
  const now = new Date(), nh = now.getHours() + now.getMinutes() / 60;
  const nowC = Math.min(t1, Math.max(t0, nh));
  const night = nh < p.fajr - 0.6 || nh > t1;
  const next = PRAYERS.find((k) => p[k] > nh);
  // Labels of prayers that sit too close (e.g. Maghrib and Isha on a phone) drop to a second row.
  const shown = PRAYERS.filter((k) => !(compact && k === "sunrise"));
  const row: Partial<Record<PrayerKey, number>> = {};
  shown.forEach((k, i) => { const prev = shown[i - 1]; row[k] = prev && !row[prev] && Math.abs(x(p[k]) - x(p[prev])) < (compact ? 74 : 60) ? 1 : 0; });
  const H = BASE + 58 + (Object.values(row).some(Boolean) ? 42 : 0);

  const slots = (["fajr", "morning", "dhuhr", "asr", "maghrib", "night"] as Slot[]).map((s) => {
    const due = habits.filter((hb) => hb.slot === s && isDue(hb, d));
    return { s, h: slotHour(s, p)!, due: due.length, done: due.filter((hb) => isDone(logs, hb, d)).length };
  }).filter((s) => s.due > 0);

  const locate = () => {
    if (!("geolocation" in navigator)) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => { setPlace({ lat: +pos.coords.latitude.toFixed(4), lng: +pos.coords.longitude.toFixed(4) }); setLocating(false); },
      () => setLocating(false),
      { timeout: 10000, maximumAge: 86400000 },
    );
  };

  return (
    <section className="dial" aria-label={t.dialTitle}>
      <svg className={`dial-svg${compact ? " compact" : ""}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.dialAria(next ? t.prayers[next] : t.prayers.isha, time(lang, next ? p[next] : p.isha))}>
        <defs>
          <linearGradient id="dial-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--sky-top)" />
            <stop offset="1" stopColor="var(--sky-bottom)" />
          </linearGradient>
          <radialGradient id="dial-sun"><stop offset="0" stopColor="var(--gold)" stopOpacity=".55" /><stop offset="1" stopColor="var(--gold)" stopOpacity="0" /></radialGradient>
        </defs>
        <path d={`${path(p.sunrise, p.maghrib)}L${x(p.maghrib)},${BASE}L${x(p.sunrise)},${BASE}Z`} fill="url(#dial-sky)" />
        <line x1={X0} x2={X1} y1={BASE} y2={BASE} className="dial-horizon" />
        <path d={path(t0, t1)} className="dial-path" />
        {!night && <path d={path(t0, nowC)} className="dial-path done" />}
        {PRAYERS.map((k) => (
          (compact && k === "sunrise") ? null :
          <g key={k} className={`dial-prayer${k === next ? " next" : ""}${k === "sunrise" ? " minor" : ""}`}>
            <line x1={x(p[k])} x2={x(p[k])} y1={BASE - 6} y2={BASE + 6} />
            {row[k] ? <line x1={x(p[k])} x2={x(p[k])} y1={BASE + 6} y2={BASE + 44} className="dial-lead" /> : null}
            <text x={x(p[k])} y={BASE + 26 + (row[k] ?? 0) * 42} textAnchor="middle">{t.prayers[k]}</text>
            <text x={x(p[k])} y={BASE + (compact ? 44 : 46) + (row[k] ?? 0) * 42} textAnchor="middle" className="dial-time">{time(lang, p[k])}</text>
          </g>
        ))}
        {slots.map((s) => {
          const cx = x(s.h), cy = Math.min(y(s.h), BASE - 8) - 20, full = s.done === s.due; // above the path, clear of the prayer labels
          return (
            <g key={s.s} className={`dial-slot${full ? " full" : ""}`} transform={`translate(${cx},${cy})`}
              onClick={() => onSlot?.(s.s)} role="button" tabIndex={0} aria-label={`${t.slots[s.s]}: ${s.done}/${s.due}`}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onSlot?.(s.s); }}>
              <rect x={-24} y={-13} width={48} height={26} rx={13} />
              <text y={5} textAnchor="middle">{full ? "✓" : `${s.done}/${s.due}`}</text>
            </g>
          );
        })}
        {night
          ? <g className="dial-moon" transform={`translate(${x(t1) + (rtl ? 18 : -18)},${BASE - 46})`}><circle r="13" /><circle r="13" cx={rtl ? -6 : 6} cy="-4" className="cut" /></g>
          : <g className="dial-sun" transform={`translate(${x(nowC)},${y(nowC)})`}><circle r="30" fill="url(#dial-sun)" /><circle r="10" className="core" /></g>}
      </svg>
      <div className="dial-foot">
        {next ? <span className="dial-next"><b>{t.prayers[next]}</b> {time(lang, p[next])}</span> : <span className="dial-next">{t.dialNight}</span>}
        <span className="dial-place">
          {place ? <><Icon name="map-pin" />{place.name ?? t.myLocation}</> : <span className="muted">{t.approxTimes}</span>}
          <select aria-label={t.city} value={place?.name ?? ""} onChange={(e) => { const c = CITIES.find((x) => x.name === e.target.value); if (c) setPlace(c); }}>
            <option value="" disabled>{t.pickCity}</option>
            {CITIES.map((c) => <option key={c.name} value={c.name}>{lang === "ar" ? c.ar : c.name}</option>)}
          </select>
          <button className="btn ghost small" onClick={locate} disabled={locating}><Icon name="locate" />{locating ? t.locating : t.useLocation}</button>
        </span>
      </div>
    </section>
  );
}
