// Where the app is, kept in the URL hash: #/log, #/today, #/twoweeks, #/twoweeks/p<n>, #/data,
// #/data/<page>, and #/day/<start> for one earlier day's logs, opened from Two weeks (F-77). The old #/review (removed with D-14) is unknown, so it lands on the start screen.
// Score folded into Two weeks (step 4.4): #/scores and #/scores/p<n> still open, as #/twoweeks
// and #/twoweeks/p<n>, so a saved address or an installed phone lands in the right place.
// Picking a period replaces the entry, like a tab.
// Switching tabs replaces the history entry (the platform norm: Back does not walk through
// tab taps). Opening a Data page pushes one, so the back gesture returns to the Data hub.
// A reload lands on the same screen.

import { useEffect, useRef, useState } from "react";
import { study } from "../study/settings";

export type Tab = "log" | "today" | "twoweeks" | "data";
export type DataPage = "backup" | "display" | "safe" | "demo" | "about" | "caregivers" | "clock" | "lab";
/** `period` is 1-based, as people read it ("Period 3"); absent means the default period. */
export interface Route {
  tab: Tab;
  page: DataPage | null;
  period?: number;
  rating?: RatingTarget;
  /** One earlier day's logs, opened from Two weeks (F-77): the day's start, in milliseconds. */
  day?: number;
}
/** The caregiver's two-week rating for one resident and period (F-47, plan 5.4): #/rating/P-03/p2. */
export interface RatingTarget {
  patientId: string;
  period: number;
}

const TABS: readonly Tab[] = ["log", "today", "twoweeks", "data"];
// The caregivers page exists only while caregiver profiles are switched on (R2, plan 5.2).
const PAGES: readonly DataPage[] = [
  "backup",
  "display",
  "safe",
  "about",
  ...(study.caregiverProfiles ? (["caregivers"] as const) : []),
  // The lab build keeps everything for the lab and the research team on one page (design note 030
  // step 7); the caregiver build has no such page and keeps Demo data as its own.
  ...(study.labView ? (["lab"] as const) : (["demo"] as const)),
];
// In the lab build the clock check (F-40) and demo data are sections of that page, so their old
// addresses open it.
const MOVED: Partial<Record<string, DataPage>> = study.labView ? { clock: "lab", demo: "lab" } : {};

export function parseRoute(hash: string): Route | null {
  const [name, page, extra] = hash.replace(/^#\/?/, "").split("/");
  if (name === "rating" && study.blindCmai) {
    const n = /^p([1-9]\d{0,3})$/.exec(extra ?? "");
    if (!n || !/^[A-Z0-9-]{1,20}$/.test(page ?? "")) return null;
    return { tab: "log", page: null, rating: { patientId: page, period: Number(n[1]) } };
  }
  if (name === "day") {
    const start = /^[1-9]\d{11,13}$/.test(page ?? "") ? Number(page) : NaN;
    return Number.isSafeInteger(start) ? { tab: "twoweeks", page: null, day: start } : null;
  }
  const tab = name === "scores" ? "twoweeks" : name;
  if (!TABS.includes(tab as Tab)) return null;
  if (tab === "twoweeks") {
    const n = /^p([1-9]\d{0,3})$/.exec(page ?? "");
    return n ? { tab, page: null, period: Number(n[1]) } : { tab, page: null };
  }
  const at = (MOVED[page ?? ""] ?? page) as DataPage;
  return { tab: tab as Tab, page: tab === "data" && PAGES.includes(at) ? at : null };
}

export const routeHash = (r: Route) =>
  r.rating
    ? `#/rating/${r.rating.patientId}/p${r.rating.period}`
    : r.day
      ? `#/day/${r.day}`
      : `#/${r.tab}${r.page ? `/${r.page}` : r.tab === "twoweeks" && r.period ? `/p${r.period}` : ""}`;

/** How long the app must have been out of sight before coming back counts as opening it again. */
export const AWAY_MS = 5 * 60_000;

/**
 * Whether the app, brought back to the front, should show Log (design note 030 step 8).
 * A caregiver opens the phone to log: after a real absence the app is on Log, wherever it was left.
 * It stays put after a short look away, and whenever something is in progress: a rating, an open
 * sheet or something typed into a field (busy).
 */
export const reopensOnLog = (route: Route, awayMs: number, busy: boolean) =>
  awayMs >= AWAY_MS && !busy && !route.rating && (route.tab !== "log" || route.page !== null);

/**
 * The current route, plus go() and back(). Only a Data page is pushed onto history, and
 * leaving it by any route pops it first, so the stack never holds more than hub + page.
 */
export function useRoute(fallback: () => Route) {
  const [route, setRoute] = useState<Route>(() => parseRoute(location.hash) ?? fallback());
  const pending = useRef<Route | null>(null);

  // An old #/scores address is shown as the #/twoweeks one it opened.
  useEffect(() => {
    const r = parseRoute(location.hash);
    if (r && routeHash(r) !== location.hash) history.replaceState(history.state, "", routeHash(r));
  }, [route]);

  useEffect(() => {
    const sync = () => {
      const target = pending.current;
      pending.current = null;
      if (target) history.replaceState(null, "", routeHash(target));
      setRoute(target ?? parseRoute(location.hash) ?? fallback());
    };
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
    // fallback only matters when the hash is empty or unknown
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pushed = () => (history.state as { cmaiPage?: boolean } | null)?.cmaiPage === true;

  const go = (next: Route) => {
    // A Data page, a rating or an earlier day is pushed, so the back gesture returns to where it was opened.
    const isPage = (r: Route) => !!(r.page || r.rating || r.day);
    if (isPage(route) && pushed() && !isPage(next)) {
      // Pop the page we pushed, then land on the target in its place.
      pending.current = next;
      history.back();
      return;
    }
    const hash = routeHash(next);
    if (isPage(next) && !isPage(route)) history.pushState({ cmaiPage: true }, "", hash);
    else if (hash !== location.hash) history.replaceState(null, "", hash);
    setRoute(next);
  };

  const back = () => go({ tab: route.tab, page: null });
  return { route, go, back };
}
