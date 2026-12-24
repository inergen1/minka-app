import { describe, expect, it } from "vitest";
import { hm, prayerTimes } from "./sun";

// Riyadh, 1 Dec 2026, published Umm al-Qura timetable (halaltrip.com, Asr Shafi'i, GMT+3):
// Fajr 04:58, Sunrise 06:20, Zuhr 11:42, Asr 14:44, Maghrib 17:04, Isha 18:34.
describe("prayerTimes (Umm al-Qura)", () => {
  it("matches the published Riyadh timetable within 2 minutes", () => {
    if (-new Date(2026, 11, 1).getTimezoneOffset() !== 180) return; // the test is written for UTC+3
    const t = prayerTimes(new Date(2026, 11, 1), { lat: 24.7136, lng: 46.6753 });
    const near = (h: number, ref: string) => {
      const [H, M] = ref.split(":").map(Number);
      expect(Math.abs(h * 60 - (H * 60 + M))).toBeLessThanOrEqual(2);
    };
    near(t.fajr, "04:58"); near(t.sunrise, "06:20"); near(t.dhuhr, "11:42");
    near(t.asr, "14:44"); near(t.maghrib, "17:04"); near(t.isha, "18:34");
  });
  it("keeps the prayers in order anywhere sensible", () => {
    const t = prayerTimes(new Date(2026, 5, 21), { lat: 30.04, lng: 31.24 });
    expect(t.fajr < t.sunrise && t.sunrise < t.dhuhr && t.dhuhr < t.asr && t.asr < t.maghrib && t.maghrib < t.isha).toBe(true);
  });
  it("formats hours", () => { expect(hm(5.5)).toBe("05:30"); expect(hm(17.999)).toBe("18:00"); });
});
