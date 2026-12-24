"use client";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { key } from "@/lib/dates";
import { dueReminders } from "@/lib/habits";
import { DICT } from "@/lib/i18n";
import { useT } from "@/lib/use-t";
import { useMinka, useUI } from "@/store/minka";
import { supabase } from "@/lib/supabase";
import { loadFromCloud, resetSync, scheduleSave, setSyncErrorHandler, syncOnFocus } from "@/lib/sync";
import { QuickAdd } from "./quick-add";
import { Shell } from "./shell";

const noop = () => () => {};

function Welcome() {
  const { t, lang } = useT();
  const start = useMinka((s) => s.start);
  const setLang = useMinka((s) => s.setLang);
  return (
    <div className="welcome">
      <div className="welcome-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div className="brand-mark">{lang === "ar" ? "م" : "M"}</div>
          <button className="chip-btn" onClick={() => setLang(lang === "ar" ? "en" : "ar")}>{t.langBtn}</button>
        </div>
        <div>
          <h1 className="welcome-title">{t.welcomeTitle}</h1>
          <p className="page-sub" style={{ fontSize: 17 }}>{t.welcomeSub}</p>
        </div>
        <div className="welcome-opts">
          <button className="welcome-opt primary" onClick={() => start("sample")}><b>{t.startSample}</b><span className="small muted">{t.startSampleSub}</span></button>
          <button className="welcome-opt" onClick={() => start("blank")}><b>{t.startBlank}</b><span className="small muted">{t.startBlankSub}</span></button>
        </div>
        <p className="small muted">{t.localNote}</p>
      </div>
    </div>
  );
}

function Toast() {
  const msg = useUI((s) => s.toast);
  const action = useUI((s) => s.toastAction);
  if (!msg) return null;
  return (
    <div className="toast" role="status">
      {msg}
      {action && (
        <button className="toast-action" onClick={() => { action.run(); useUI.setState({ toast: null, toastAction: null }); }}>
          {action.label}
        </button>
      )}
    </div>
  );
}

/** Renders only in the browser: all data is local, so there is nothing meaningful to server-render. */
export function AppFrame({ children }: { children: React.ReactNode }) {
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const started = useMinka((s) => s.started);
  const lang = useMinka((s) => s.lang);
  const theme = useMinka((s) => s.theme);
  const qa = useUI((s) => s.quickAdd);
  const loggedIn = useRef(false);

  useEffect(() => {
    const r = document.documentElement;
    r.lang = lang;
    r.dir = lang === "ar" ? "rtl" : "ltr";
    if (theme) r.setAttribute("data-theme", theme);
    else r.removeAttribute("data-theme");
  }, [lang, theme]);

  // Auth-aware sync: reconcile on sign-in, save on every mutation after that.
  useEffect(() => {
    if (!supabase) return; // local-only build: no Supabase env vars
    setSyncErrorHandler((e) => {
      console.error("sync error", e);
      useUI.getState().showToast(DICT[useMinka.getState().lang].syncError);
    });
    const sync = async () => {
      loggedIn.current = true;
      if ((await loadFromCloud()) === "pull" && localStorage.getItem("minka-backup"))
        useUI.getState().showToast(DICT[useMinka.getState().lang].pulledCloud);
    };
    supabase.auth.getUser().then(({ data }) => { if (data.user) sync(); });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN") sync();
      if (event === "SIGNED_OUT") { loggedIn.current = false; resetSync(); }
    });

    const unsub = useMinka.subscribe(() => {
      if (loggedIn.current) scheduleSave();
    });

    const offFocus = syncOnFocus();
    return () => { subscription.unsubscribe(); unsub(); offFocus(); };
  }, []);
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");
  }, []);
  useEffect(() => {
    if (!started || !("Notification" in window)) return;
    // Reminders fire while the app is open (no push server; data is local).
    const fired = new Set<string>();
    const tick = async () => {
      if (Notification.permission !== "granted") return;
      const { habits, logs, lang } = useMinka.getState();
      const now = new Date();
      for (const h of dueReminders(habits, logs, now, fired)) {
        fired.add(h.id + key(now));
        const body = h.name[lang] || h.name.ar, reg = await navigator.serviceWorker?.getRegistration();
        if (reg) reg.showNotification(DICT[lang].brand, { body, tag: h.id, icon: "/icon-192.png" });
        else new Notification(DICT[lang].brand, { body, tag: h.id, icon: "/icon-192.png" });
      }
    };
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, [started]);
  if (!mounted) return null;
  if (!started) return <Welcome />;
  return (
    <>
      <Shell>{children}</Shell>
      {qa && <QuickAdd />}
      <Toast />
    </>
  );
}
