/**
 * Prayer and sun times for a place and date, computed locally (no network).
 * Method: Umm al-Qura — Fajr at 18.5°, Isha 90 minutes after Maghrib (120 in Ramadan), Asr at shadow ratio 1.
 * Algorithm after praytimes.org (public domain). Times are hours in the device's local time.
 */
export type PrayerKey = "fajr" | "sunrise" | "dhuhr" | "asr" | "maghrib" | "isha";
export type PrayerTimes = Record<PrayerKey, number>;
export interface Place { lat: number; lng: number; name?: string }

const rad = (d: number) => (d * Math.PI) / 180, deg = (r: number) => (r * 180) / Math.PI;
const fix = (a: number, b: number) => { const x = a - b * Math.floor(a / b); return x < 0 ? x + b : x; };
const sin = (d: number) => Math.sin(rad(d)), cos = (d: number) => Math.cos(rad(d)), tan = (d: number) => Math.tan(rad(d));
const asin = (x: number) => deg(Math.asin(x)), acos = (x: number) => deg(Math.acos(x)), atan2 = (y: number, x: number) => deg(Math.atan2(y, x));
const acot = (x: number) => deg(Math.atan(1 / x));

function julian(y: number, m: number, d: number) {
  if (m <= 2) { y -= 1; m += 12; }
  const A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
}

function sunPos(jd: number) {
  const D = jd - 2451545.0;
  const g = fix(357.529 + 0.98560028 * D, 360), q = fix(280.459 + 0.98564736 * D, 360);
  const L = fix(q + 1.915 * sin(g) + 0.02 * sin(2 * g), 360), e = 23.439 - 0.00000036 * D;
  const RA = fix(atan2(cos(e) * sin(L), cos(L)) / 15, 24);
  return { decl: asin(sin(e) * sin(L)), eqt: q / 15 - RA };
}

export function prayerTimes(date: Date, place: Place, opts: { ramadan?: boolean } = {}): PrayerTimes {
  const { lat, lng } = place;
  const tz = -date.getTimezoneOffset() / 60;
  const jd = julian(date.getFullYear(), date.getMonth() + 1, date.getDate()) - lng / (15 * 24);
  const midDay = (t: number) => fix(12 - sunPos(jd + t).eqt, 24);
  const angleTime = (angle: number, t: number, before: boolean) => {
    const { decl } = sunPos(jd + t), noon = midDay(t);
    const T = acos((-sin(angle) - sin(decl) * sin(lat)) / (cos(decl) * cos(lat))) / 15;
    return noon + (before ? -T : T);
  };
  const asrAngle = (t: number) => -acot(1 + tan(Math.abs(lat - sunPos(jd + t).decl)));
  const adj = (h: number) => h + tz - lng / 15;
  const maghrib = adj(angleTime(0.833, 18 / 24, false));
  return {
    fajr: adj(angleTime(18.5, 5 / 24, true)),
    sunrise: adj(angleTime(0.833, 6 / 24, true)),
    dhuhr: adj(midDay(12 / 24)),
    asr: adj(angleTime(asrAngle(13 / 24), 13 / 24, false)),
    maghrib,
    isha: maghrib + (opts.ramadan ? 2 : 1.5),
  };
}

/** Typical times used until the user shares a location (shown as approximate). */
export const NOMINAL: PrayerTimes = { fajr: 4.9, sunrise: 6.2, dhuhr: 11.8, asr: 15, maghrib: 17.4, isha: 18.9 };

/** "HH:MM" for an hour value. */
export const hm = (h: number) => {
  const m = Math.round(h * 60), hh = Math.floor(m / 60) % 24, mm = m % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
};
