"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Moon, X } from "lucide-react";
import { getSleepEntries, saveSleepEntry, type SleepEntry } from "@/app/actions/sleep";
import { SleepTimeRange } from "./SleepTimeRange";
import { CheckInRow } from "./CheckInRow";
import { cn } from "@/lib/utils";
import { minutesToTime, sleepHours } from "@/lib/sleep-time";

const labels = ["", "Very poor", "Poor", "Okay", "Good", "Great"];
function localDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function duration(hours: number) {
  const mins = Math.round(hours * 60);
  return `${Math.floor(mins / 60)}h${mins % 60 ? ` ${mins % 60}m` : ""}`;
}

function SleepCharacter({ entry }: { entry: SleepEntry }) {
  const reducedMotion = useReducedMotion();
  const refreshed = entry.hours >= 7 && entry.quality >= 4;
  const tired = entry.hours < 6 || entry.quality <= 2;
  const title = refreshed ? "Looking refreshed!" : tired ? "A gentle day ahead" : "A little rest goes a long way";
  const message = refreshed ? "That sounds like a restful night." : tired ? "Your sleep felt a little short or restless. Take it easy today." : "Your sleep is logged. Here’s to a restful night ahead.";
  return (
    <div className="text-center" role="status">
      <div className="relative mx-auto flex h-48 w-48 items-center justify-center rounded-full bg-indigo-500/10">
        <motion.div animate={reducedMotion ? undefined : { y: refreshed ? [0, -10, 0] : [0, -4, 0], rotate: tired ? [-3, 0, -3] : [0, 2, 0] }} transition={{ duration: refreshed ? 1.2 : 2.5, repeat: Infinity, ease: "easeInOut" }}>
          <svg width="140" height="160" viewBox="0 0 140 160" fill="none" aria-hidden="true">
            <ellipse cx="70" cy="148" rx="42" ry="5" fill="currentColor" className="text-indigo-500/10" />
            <path d={refreshed ? "M49 92 L29 68 M91 92 L111 68" : tired ? "M48 92 L37 119 M92 92 L103 119" : "M48 92 L33 109 M92 92 L107 109"} stroke="#818CF8" strokeWidth="10" strokeLinecap="round" />
            <path d="M58 121 L53 144 M82 121 L87 144" stroke="#818CF8" strokeWidth="10" strokeLinecap="round" />
            <rect x="46" y="77" width="48" height="53" rx="22" fill="#A5B4FC" />
            <circle cx="70" cy="48" r="33" fill="#C7D2FE" />
            {tired ? <><path d="M54 47h8 M78 47h8" stroke="#4338CA" strokeWidth="3" strokeLinecap="round" /><path d="M64 63 Q70 59 76 63" stroke="#4338CA" strokeWidth="2.5" strokeLinecap="round" /></> : <><circle cx="58" cy="47" r="2.5" fill="#4338CA" /><circle cx="82" cy="47" r="2.5" fill="#4338CA" /><path d={refreshed ? "M60 60 Q70 71 80 60" : "M64 61 Q70 65 76 61"} stroke="#4338CA" strokeWidth="2.5" strokeLinecap="round" /></>}
            {tired && <text x="103" y="30" fill="#818CF8" fontSize="18" fontWeight="bold">z</text>}
            {refreshed && <><path d="M20 32v12 M14 38h12 M115 40v10 M110 45h10" stroke="#A5B4FC" strokeWidth="2" strokeLinecap="round" /></>}
          </svg>
        </motion.div>
      </div>
      <p className="mt-4 text-xs font-semibold uppercase tracking-[0.15em] text-indigo-400">Sleep logged</p>
      <h3 className="mt-2 text-xl font-bold text-foreground">{title}</h3>
      <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-foreground/60">{message}</p>
      <p className="mt-4 text-sm font-semibold text-indigo-400">{duration(entry.hours)} · {labels[entry.quality]}</p>
      {entry.bedtime && entry.wakeTime && <p className="mt-1 text-xs text-foreground/50">{entry.bedtime} – {entry.wakeTime}</p>}
    </div>
  );
}

export function SleepTracker() {
  const [entries, setEntries] = useState<SleepEntry[]>([]);
  const [today, setToday] = useState("");
  const [date, setDate] = useState("");
  const [bedtime, setBedtime] = useState("23:00");
  const [wakeTime, setWakeTime] = useState("07:00");
  const hours = sleepHours(bedtime, wakeTime);
  const [quality, setQuality] = useState(3);
  const [editing, setEditing] = useState(false);
  const [result, setResult] = useState<SleepEntry | null>(null);
  const [showTrends, setShowTrends] = useState(false);
  const trendsId = useId();
  const [range, setRange] = useState<7 | 30>(7);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const sheetRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const day = localDate(new Date());
    setToday(day);
    setDate(day);
    getSleepEntries().then(setEntries).catch(() => setError("Could not load sleep entries. Please refresh to try again.")).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!editing) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    sheetRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !saving) { setEditing(false); setResult(null); }
      if (event.key !== "Tab" || !sheetRef.current) return;
      const focusable = Array.from(sheetRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'));
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === sheetRef.current)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => { document.body.style.overflow = previousOverflow; document.removeEventListener("keydown", onKeyDown); previousFocus?.focus(); };
  }, [editing, saving]);

  const selected = entries.find((entry) => entry.date === date);
  const todayEntry = entries.find((entry) => entry.date === today);
  const latestEntry = entries.filter((entry) => entry.date <= today).reduce<SleepEntry | undefined>(
    (latest, entry) => !latest || entry.date > latest.date ? entry : latest,
    undefined,
  );
  const sleepValue = loading ? "Loading…" : latestEntry ? duration(latestEntry.hours) : "No sleep logged";
  const sleepNote = latestEntry
    ? [labels[latestEntry.quality], todayEntry ? null : "Last log"].filter(Boolean).join(" · ")
    : undefined;
  const days = today ? Array.from({ length: range }, (_, index) => {
    const day = new Date(`${today}T12:00:00`);
    day.setDate(day.getDate() - (range - index - 1));
    const key = localDate(day);
    return { key, day, entry: entries.find((entry) => entry.date === key) };
  }) : [];
  const logged = days.flatMap(({ entry }) => entry ? [entry] : []);
  const averageHours = logged.length ? logged.reduce((sum, entry) => sum + entry.hours, 0) / logged.length : null;
  const averageQuality = logged.length ? logged.reduce((sum, entry) => sum + entry.quality, 0) / logged.length : null;
  const chartMax = Math.max(12, ...logged.map((entry) => entry.hours));
  function selectDate(day: string) {
    setDate(day);
    const entry = entries.find((item) => item.date === day);
    setWakeTime(entry?.wakeTime ?? "07:00");
    setBedtime(entry?.bedtime ?? minutesToTime(420 - (entry?.hours ?? 8) * 60));
    setQuality(entry?.quality ?? 3);
  }
  function openEditor(day: string) {
    selectDate(day);
    setResult(null);
    setError("");
    setEditing(true);
  }
  function close() {
    if (saving) return;
    setEditing(false);
    setResult(null);
  }
  async function save() {
    setSaving(true);
    setError("");
    try {
      const entry = { date, hours, quality, bedtime, wakeTime };
      await saveSleepEntry(entry);
      setEntries((prev) => [entry, ...prev.filter((item) => item.date !== date)].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30));
      setResult(entry);
    } catch {
      setError("Could not save your sleep. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-label="Sleep" className="contents lg:block">
      <CheckInRow
        icon={Moon}
        label="Sleep"
        value={sleepValue}
        note={sleepNote}
        tone="sleep"
        action={todayEntry ? "Edit" : "Log"}
        onAction={() => openEditor(today)}
        disabled={loading}
        expanded={showTrends}
        detailsId={trendsId}
        onToggle={() => setShowTrends((open) => !open)}
      />
      <div
        id={trendsId}
        className={cn(
          "col-span-2 min-w-0 rounded-[1.25rem] border border-indigo-700/15 bg-gradient-to-br from-indigo-500/[0.09] to-indigo-500/[0.025] p-3.5 dark:border-indigo-300/15 lg:glass lg:rounded-2xl lg:p-5",
          !showTrends && "hidden lg:block",
        )}
      >
        <div className="hidden items-center justify-between gap-3 lg:flex">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-400"><Moon className="h-5 w-5" /></div>
            <div><h2 id="sleep-heading" className="text-sm font-semibold">Sleep tracker</h2><p className="mt-0.5 text-xs text-foreground/50">Log sleep for the day you woke up</p></div>
          </div>
          <button type="button" onClick={() => openEditor(today)} disabled={loading} className="rounded-xl bg-indigo-500/15 px-3 py-2 text-xs font-semibold text-indigo-400 disabled:opacity-50">{todayEntry ? "Edit" : "Log sleep"}</button>
        </div>
        <div className="mt-4 hidden lg:block"><p className="text-sm text-foreground/70">{loading ? "Loading sleep..." : todayEntry ? `Today: ${duration(todayEntry.hours)} · ${labels[todayEntry.quality]}` : "How did you sleep last night?"}</p>{todayEntry?.bedtime && todayEntry.wakeTime && <p className="mt-1 text-xs text-foreground/45">{todayEntry.bedtime} – {todayEntry.wakeTime}</p>}</div>
        {!editing && error && <p role="alert" className="mt-3 text-xs text-red-400">{error}</p>}
        <div className="flex items-center justify-between gap-2 lg:mt-4 lg:border-t lg:border-foreground/10 lg:pt-4">
          <h3 className="text-sm font-semibold">Sleep trends</h3>
          <div className="flex rounded-full border border-foreground/10 bg-foreground/5 p-0.5" role="group" aria-label="Sleep overview period">
            {([7, 30] as const).map((period) => (
              <button
                key={period}
                type="button"
                onClick={() => setRange(period)}
                aria-pressed={range === period}
                className={cn(
                  "min-h-9 rounded-full px-2.5 text-xs font-semibold transition-colors sm:px-3",
                  range === period ? "bg-indigo-600 text-white dark:bg-indigo-400/20 dark:text-indigo-100" : "text-foreground/75 hover:bg-foreground/5",
                )}
              >
                {period === 7 ? "Week" : "Month"}
              </button>
            ))}
          </div>
        </div>
        {loading ? <p className="mt-5 text-sm text-foreground/50">Loading sleep overview...</p> : error && !editing ? <p className="mt-5 text-sm text-foreground/50">Sleep overview is unavailable.</p> : logged.length === 0 ? <p className="mt-5 text-sm text-foreground/50">No sleep logged in the last {range} days. Log a night to see your trends.</p> : <>
          <div className="mt-4 grid grid-cols-3 gap-2 border-t border-foreground/10 pt-3 sm:gap-3">
            <div><p className="text-[11px] text-foreground/50">Avg. sleep</p><p className="mt-1 text-lg font-bold tabular-nums">{duration(averageHours!)}</p></div>
            <div><p className="text-[11px] text-foreground/50">Avg. quality</p><p className="mt-1 text-lg font-bold tabular-nums">{averageQuality!.toFixed(1)}<span className="text-xs font-normal text-foreground/40"> / 5</span></p></div>
            <div><p className="text-[11px] text-foreground/50">Nights logged</p><p className="mt-1 text-lg font-bold tabular-nums">{logged.length}<span className="text-xs font-normal text-foreground/40"> / {range}</span></p></div>
          </div>
          <div className="mt-4 overflow-x-auto pb-1">
            <div className={cn("relative", range === 30 && "min-w-[600px]")} aria-label={`Sleep duration for the last ${range} days`}>
              <div className="relative h-28">
                <svg viewBox={`0 0 ${range * 40} 112`} preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
                  {[0, 0.5, 1].map((fraction) => <line key={fraction} x1="20" x2={range * 40 - 20} y1={8 + fraction * 96} y2={8 + fraction * 96} stroke="currentColor" className="text-foreground/10" strokeDasharray="3 4" />)}
                  {days.map(({ entry }, index) => {
                    const next = days[index + 1]?.entry;
                    if (!entry || !next) return null;
                    return <line key={days[index].key} x1={index * 40 + 20} y1={104 - entry.hours / chartMax * 96} x2={(index + 1) * 40 + 20} y2={104 - next.hours / chartMax * 96} stroke="#818cf8" strokeWidth="3" vectorEffect="non-scaling-stroke" />;
                  })}
                </svg>
                {days.map(({ key, entry }, index) => entry && <span key={key} aria-hidden="true" className="pointer-events-none absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-indigo-400" style={{ left: `${(index + 0.5) / range * 100}%`, top: `${(104 - entry.hours / chartMax * 96) / 112 * 100}%` }} />)}
                <div className="absolute inset-0 flex">{days.map(({ key, day, entry }) => <button key={key} type="button" onClick={() => openEditor(key)} aria-label={`${day.toLocaleDateString(undefined, { month: "long", day: "numeric" })}: ${entry ? `${duration(entry.hours)}, ${labels[entry.quality]} quality` : "no sleep logged"}. Tap to ${entry ? "edit" : "log"}.`} className="h-full min-w-0 flex-1 rounded-md focus-visible:outline-2 focus-visible:outline-indigo-400" />)}</div>
              </div>
              <div className="flex">{days.map(({ key, day }) => <span key={key} className="min-w-0 flex-1 text-center text-[10px] text-foreground/40">{range === 7 ? day.toLocaleDateString(undefined, { weekday: "short" }).slice(0, 2) : day.getDate() === 1 || key === days[0].key || key === today ? day.getDate() : ""}</span>)}</div>
            </div>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-foreground/65">Tap a day to log or edit. Gaps show missing entries.</p>
        </>}
      </div>
      {typeof document !== "undefined" && createPortal(
        <AnimatePresence>
          {editing && <div className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close} className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
            <motion.div ref={sheetRef} role="dialog" aria-modal="true" aria-labelledby="sleep-sheet-title" tabIndex={-1} initial={reducedMotion ? { opacity: 0 } : { y: "100%" }} animate={reducedMotion ? { opacity: 1 } : { y: 0 }} exit={reducedMotion ? { opacity: 0 } : { y: "100%" }} transition={{ type: "spring", damping: 30, stiffness: 300 }} className="relative max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-foreground/10 bg-background px-5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl outline-none sm:rounded-3xl sm:p-6">
              <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-foreground/20 sm:hidden" />
              <div className="flex items-center justify-between"><div><h2 id="sleep-sheet-title" className="text-lg font-bold">{result ? "Your sleep" : "Log your sleep"}</h2><p className="mt-0.5 text-xs text-foreground/50">{result ? "A moment for recovery" : "For the day you woke up"}</p></div><button type="button" onClick={close} disabled={saving} aria-label="Close sleep tracker" className="rounded-full bg-foreground/5 p-2 text-foreground/60"><X className="h-5 w-5" /></button></div>
              {result ? <div className="pt-6"><SleepCharacter entry={result} /><button type="button" onClick={close} className="mt-7 w-full rounded-xl bg-indigo-500 px-4 py-3.5 text-sm font-semibold text-white">Done</button></div> : <div className="mt-6 space-y-6">
                <label className="flex items-center justify-between gap-3 text-sm text-foreground/70">Wake-up date<input type="date" value={date} max={today} onChange={(event) => selectDate(event.target.value)} className="rounded-lg border border-foreground/10 bg-transparent px-2 py-1.5 text-foreground" /></label>
                <SleepTimeRange bedtime={bedtime} wakeTime={wakeTime} onBedtimeChange={setBedtime} onWakeTimeChange={setWakeTime} />
                {selected && !selected.bedtime && <p className="-mt-3 text-xs leading-relaxed text-foreground/55">This entry only has a saved duration. These times are suggestions—adjust them before updating.</p>}
                <div><div className="mb-3 flex justify-between gap-3 text-sm"><label htmlFor="sleep-quality">How was your sleep?</label><span className="font-semibold text-indigo-400">{labels[quality]}</span></div><input id="sleep-quality" type="range" min="1" max="5" step="1" value={quality} onChange={(event) => setQuality(Number(event.target.value))} aria-valuetext={labels[quality]} className="w-full accent-indigo-500" /><div className="flex justify-between text-[11px] text-foreground/40"><span>Very poor</span><span>Great</span></div></div>
                {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
                <button type="button" onClick={save} disabled={saving || !date || date > today} className="w-full rounded-xl bg-indigo-500 px-4 py-3.5 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Saving..." : selected ? "Update sleep" : "Save sleep"}</button>
              </div>}
            </motion.div>
          </div>}
        </AnimatePresence>, document.body)}
    </section>
  );
}
