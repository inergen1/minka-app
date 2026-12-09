import type { Place } from "./sun";

/** A few cities so prayer times work without sharing a precise location. */
export const CITIES: (Place & { name: string; ar: string })[] = [
  { name: "Riyadh", ar: "الرياض", lat: 24.7136, lng: 46.6753 },
  { name: "Jeddah", ar: "جدة", lat: 21.4858, lng: 39.1925 },
  { name: "Makkah", ar: "مكة المكرمة", lat: 21.4225, lng: 39.8262 },
  { name: "Madinah", ar: "المدينة المنورة", lat: 24.4672, lng: 39.6111 },
  { name: "Dammam", ar: "الدمام", lat: 26.4207, lng: 50.0888 },
  { name: "Khobar", ar: "الخبر", lat: 26.2172, lng: 50.1971 },
  { name: "Abha", ar: "أبها", lat: 18.2164, lng: 42.5053 },
  { name: "Tabuk", ar: "تبوك", lat: 28.3835, lng: 36.5662 },
  { name: "Kuwait", ar: "الكويت", lat: 29.3759, lng: 47.9774 },
  { name: "Doha", ar: "الدوحة", lat: 25.2854, lng: 51.531 },
  { name: "Dubai", ar: "دبي", lat: 25.2048, lng: 55.2708 },
  { name: "Manama", ar: "المنامة", lat: 26.2285, lng: 50.586 },
  { name: "Muscat", ar: "مسقط", lat: 23.588, lng: 58.3829 },
  { name: "Cairo", ar: "القاهرة", lat: 30.0444, lng: 31.2357 },
  { name: "Amman", ar: "عمّان", lat: 31.9454, lng: 35.9284 },
];
