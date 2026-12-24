"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { key } from "@/lib/dates";
import { useT } from "@/lib/use-t";
import { useMinka, useUI, withUndo } from "@/store/minka";
import { parseBackup } from "@/lib/backup";
import { hasBackup, restoreBackup } from "@/lib/sync";
import { disablePush, enablePush, needsInstallForPush, pushAvailable, pushEnabled } from "@/lib/push";
import { Icon } from "./icon";
import { supabase } from "@/lib/supabase";
import type { User } from "@supabase/supabase-js";

// Ordered by how often they are used: the day first, the plan behind it.
const DAILY = [
  ["today", "/today", "sun"],
  ["calendar", "/calendar", "calendar-days"],
  ["tasks", "/tasks", "list-checks"],
  ["habits", "/habits", "repeat"],
] as const;
const PLAN = [
  ["goals", "/goals", "flag"],
  ["areas", "/areas", "compass"],
  ["review", "/review", "clipboard-check"],
] as const;
const NAV = [...DAILY, ...PLAN];

export function useIsDark() {
  const theme = useMinka((s) => s.theme);
  const [sys, setSys] = useState(() => matchMedia("(prefers-color-scheme: dark)").matches);
  useEffect(() => {
    const m = matchMedia("(prefers-color-scheme: dark)");
    const f = () => setSys(m.matches);
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  return theme ? theme === "dark" : sys;
}

function SettingsMenu({ onClose }: { onClose: () => void }) {
  const { t } = useT();
  const reset = useMinka((s) => s.reset);
  const toast = useUI((s) => s.showToast);
  const fileRef = useRef<HTMLInputElement>(null);
  const [push, setPush] = useState<boolean | null>(null);
  useEffect(() => { if (pushAvailable()) pushEnabled().then(setPush); }, []);
  const togglePush = async () => {
    try {
      if (push) { await disablePush(); setPush(false); toast(t.pushOff); return; }
      if (needsInstallForPush()) return toast(t.pushInstall);
      const r = await enablePush();
      setPush(r === "on");
      toast(r === "on" ? t.pushOn : r === "denied" ? t.pushDenied : r === "signed-out" ? t.pushSignIn : t.pushUnavailable);
    } catch { toast(t.syncError); }
  };
  const importData = async (f: File) => {
    try {
      const parsed = parseBackup(await f.text());
      if (!parsed) return toast(t.importBad);
      withUndo(t.importOk, t.undo, () => useMinka.setState(parsed));
      onClose();
    } catch { toast(t.importBad); }
  };
  const [armed, setArmed] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const f = (e: MouseEvent) => { if (ref.current && !ref.current.parentElement?.contains(e.target as Node)) onClose(); };
    document.addEventListener("mousedown", f);
    return () => document.removeEventListener("mousedown", f);
  }, [onClose]);
  const exportData = () => {
    const { started, lang, theme, areas, habits, goals, tasks, blocks, logs, reviews } = useMinka.getState();
    const blob = new Blob([JSON.stringify({ started, lang, theme, areas, habits, goals, tasks, blocks, logs, reviews }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `minka-${key(new Date())}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <div className="menu" ref={ref} role="menu">
      <p>{t.localNote}</p>
      {push !== null && (
        <button role="menuitemcheckbox" aria-checked={push} onClick={togglePush}><Icon name={push ? "bell-ring" : "bell"} />{push ? t.pushDisable : t.pushEnable}</button>
      )}
      <button role="menuitem" onClick={exportData}><Icon name="download" />{t.exportData}</button>
      <button role="menuitem" onClick={() => fileRef.current?.click()}><Icon name="upload" />{t.importData}</button>
      <input ref={fileRef} type="file" accept="application/json,.json" hidden
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) importData(f); }} />
      {hasBackup() && (
        <button role="menuitem" onClick={() => { if (restoreBackup()) { toast(t.restoredBackup); onClose(); } }}>
          <Icon name="history" />{t.restoreBackup}
        </button>
      )}
      <button role="menuitem" className="danger" onClick={() => (armed ? reset() : setArmed(true))}>
        <Icon name="rotate-ccw" />{armed ? t.resetConfirm : t.reset}
      </button>
    </div>
  );
}

function Toggles({ compact }: { compact?: boolean }) {
  const { t, lang } = useT();
  const setLang = useMinka((s) => s.setLang);
  const setTheme = useMinka((s) => s.setTheme);
  const dark = useIsDark();
  const [menu, setMenu] = useState(false);
  const cls = compact ? "icon-btn" : "chip-btn";
  return (
    <div className="toggles" style={{ position: "relative" }}>
      <button className={cls} onClick={() => setLang(lang === "ar" ? "en" : "ar")} aria-label="Language">
        <Icon name="languages" />{!compact && t.langBtn}
      </button>
      <button className={cls} onClick={() => setTheme(dark ? "light" : "dark")} aria-label={t.theme}>
        <Icon name={dark ? "sun" : "moon"} />{!compact && (dark ? t.light : t.dark)}
      </button>
      <button className={compact ? "icon-btn" : "chip-btn"} onClick={() => setMenu((m) => !m)} aria-label={t.settings} aria-expanded={menu}>
        <Icon name="settings" />
      </button>
      {menu && <SettingsMenu onClose={() => setMenu(false)} />}
    </div>
  );
}

function UserArea() {
  const { lang } = useT();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getUser().then(({ data }) => setUser(data.user));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_, session) => {
      setUser(session?.user ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);

  const ar = lang === "ar";

  if (user) {
    return (
      <div className="side-user" title={user.email}>
        <Icon name="user-circle" />
        <span className="side-user-email">{user.email}</span>
        <button className="side-user-out" aria-label={ar ? "تسجيل خروج" : "Sign out"}
          onClick={async () => { await supabase?.auth.signOut(); setUser(null); }}>
          <Icon name="log-out" />
        </button>
      </div>
    );
  }

  if (!supabase) return null; // local-only build
  return (
    <button className="side-auth-btn" onClick={() => router.push("/auth")}>
      <Icon name="log-in" /><span>{ar ? "تسجيل الدخول" : "Sign in"}</span>
    </button>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const { t, lang } = useT();
  const path = usePathname();
  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem("sidebar-collapsed") === "1";
  });

  const toggleCollapsed = () => {
    setCollapsed((c) => {
      const next = !c;
      localStorage.setItem("sidebar-collapsed", next ? "1" : "0");
      return next;
    });
  };

  const link = ([k, href, icon]: (typeof NAV)[number]) => (
    <Link key={k} href={href} aria-current={path.startsWith(href) ? "page" : undefined} title={collapsed ? t.nav[k] : undefined}>
      <Icon name={icon} /><span>{t.nav[k]}</span>
    </Link>
  );
  const nav = NAV.map(link);
  const mark = <div className="brand-mark">{lang === "ar" ? "م" : "M"}</div>;
  const collapseIcon = lang === "ar"
    ? (collapsed ? "chevron-left" : "chevron-right")
    : (collapsed ? "chevron-right" : "chevron-left");

  return (
    <div className={`app${collapsed ? " side-collapsed" : ""}`}>
      <aside className={`side${collapsed ? " collapsed" : ""}`}>
        <div className="brand">
          {mark}
          <div className="brand-text"><div className="brand-name">{t.brand}</div><div className="brand-sub">{t.tagline}</div></div>
        </div>
        <nav className="nav">
          <div className="nav-group"><div className="nav-label">{t.navDaily}</div>{DAILY.map(link)}</div>
          <div className="nav-group"><div className="nav-label">{t.navPlan}</div>{PLAN.map(link)}</div>
        </nav>
        <div className="side-foot">
          <UserArea />
          <Toggles compact={collapsed} />
          <button className="side-collapse-btn" onClick={toggleCollapsed} aria-label="Toggle sidebar">
            <Icon name={collapseIcon} />
          </button>
        </div>
      </aside>
      <div style={{ minWidth: 0 }}>
        <header className="topbar">
          <div className="brand">{mark}<div className="brand-name">{t.brand}</div></div>
          <Toggles compact />
        </header>
        <main className="main"><div className="wrap">{children}</div></main>
      </div>
      <nav className="tabbar">{nav}</nav>
    </div>
  );
}
