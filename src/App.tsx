import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { LogScreen } from "./ui/LogScreen";
import { TodayScreen } from "./ui/TodayScreen";
import { TwoWeeksScreen } from "./ui/TwoWeeksScreen";
import { Icon, type IconName } from "./ui/Icon";
import { PatientAvatar, residentColor } from "./ui/PatientAvatar";
import { PatientSheet } from "./ui/PatientSheet";
import { patientPosition } from "./data/patients";
import { addDays, localMidnight } from "./scoring/engine";
import { backupReminder } from "./data/backupReminder";
import { startingPatient } from "./data/lastPatient";
import { useCmaiData } from "./ui/useCmaiData";
import { reopensOnLog, useRoute, type DataPage, type Tab } from "./ui/route";
import { closeIfTimedOut, endWatch, resumeWatch, touch } from "./data/watches";
import { timeOfDay } from "./ui/format";
import type { Watch } from "./data/db";
import { ratingsDue as findRatingsDue } from "./data/caregiverRatings";
import { endSession, readSession, startSession } from "./data/session";
import { activeCaregivers, chooseLoggingCaregiver, myResidents, readLoggingCaregiver } from "./data/caregivers";
import type { Caregiver } from "./data/db";
import { study } from "./study/settings";

// Screens that most visits never open load on demand, so the first script stays small. The service worker
// still caches each chunk, so they work offline after the first visit to the installed app.
const DataScreen = lazy(() => import("./ui/DataScreen").then((m) => ({ default: m.DataScreen })));
const CaregiverPage = lazy(() => import("./ui/CaregiverScreen").then((m) => ({ default: m.CaregiverPage })));
const RoleList = lazy(() => import("./ui/CaregiverScreen").then((m) => ({ default: m.RoleList })));
const WhoSheet = lazy(() => import("./ui/CaregiverScreen").then((m) => ({ default: m.WhoSheet })));
const SignInScreen = lazy(() => import("./ui/SignInScreen").then((m) => ({ default: m.SignInScreen })));
const RatingScreen = lazy(() => import("./ui/RatingScreen").then((m) => ({ default: m.RatingScreen })));

// The PIN needs caregivers to sign in as (plan 5.3).
const PIN_ON = study.pin && study.caregiverProfiles;
// Fields a person types words or numbers into; a date, a tick or a choice is not a draft.
const TYPED = new Set(["text", "search", "password", "tel", "number", "email", "url"]);

const TABS: { id: Tab; label: string; title: string; icon: IconName }[] = [
  { id: "log", label: "Log", title: "Log a behavior", icon: "plus" },
  { id: "today", label: "Today", title: "Today", icon: "today" },
  { id: "twoweeks", label: "Two weeks", title: "Two weeks", icon: "twoweeks" },
  { id: "data", label: "Settings", title: "Settings", icon: "settings" },
];

const PAGE_TITLES: Record<DataPage, string> = {
  backup: "Backup and export",
  display: "Display",
  safe: "Keep data safe",
  demo: "Demo data",
  about: "How ratings are worked out",
  caregivers: "Caregivers",
  clock: "Clock check",
  lab: "Lab and research",
};

export default function App() {
  const [patientId, setPatientId] = useState<string | null>(null);
  // The patient to open on is worked out from the data once, before anything is shown (lastPatient.ts).
  const [restored, setRestored] = useState(false);
  const { route, go, back } = useRoute(() => ({ tab: "log", page: null }));
  // Opening the app means Log (design note 030 step 8): back in front after a real absence, it shows Log
  // wherever it was left, unless a rating, an open sheet or something typed into a field would be lost.
  const reopen = useRef({ route, go });
  useEffect(() => {
    reopen.current = { route, go };
  });
  useEffect(() => {
    let hiddenAt: number | null = document.visibilityState === "hidden" ? Date.now() : null;
    const onChange = () => {
      if (document.visibilityState !== "visible") {
        hiddenAt ??= Date.now();
        return;
      }
      const away = hiddenAt === null ? 0 : Date.now() - hiddenAt;
      hiddenAt = null;
      // In progress: a sheet is open, or something has been typed into a field and not yet used.
      // An empty field that merely kept the focus is not work, and must not hold the app back.
      const typed = [
        ...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("main input, main textarea"),
      ].some((f) => (f instanceof HTMLTextAreaElement || TYPED.has(f.type)) && f.value.trim() !== "");
      const busy = !!document.querySelector("dialog[open]") || typed;
      if (reopensOnLog(reopen.current.route, away, busy)) reopen.current.go({ tab: "log", page: null });
    };
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);
  const tab = route.tab;
  // The period chosen on Two weeks for each patient, so leaving and coming back keeps it.
  const weeksPeriod = useRef<Record<string, number>>({});
  if (route.tab === "twoweeks" && route.period && patientId) weeksPeriod.current[patientId] = route.period;
  const weeksRoute = (id: string | null) => ({
    tab: "twoweeks" as const,
    page: null,
    period: id ? weeksPeriod.current[id] : undefined,
  });
  const setTab = (t: Tab) => go(t === "twoweeks" ? weeksRoute(patientId) : { tab: t, page: null });
  const { patients, observations, checkins, windows, refresh, loaded, everLoaded, error } = useCmaiData(patientId);
  const mainRef = useRef<HTMLElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  const firstRender = useRef(true);

  useEffect(() => {
    let live = true;
    startingPatient().then((id) => {
      if (!live) return;
      setPatientId(id);
      setRestored(true);
    });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (!restored || !loaded) return;
    if (patients.length && !patients.some((p) => p.id === patientId)) setPatientId(patients[0].id);
    if (!patients.length && patientId) setPatientId(null);
  }, [restored, loaded, patients, patientId]);

  // "Today" is worked out when the data is read, so an app left open must read again when the day
  // changes: at the next local midnight, and when the phone comes back to the app (F-35).
  useEffect(() => {
    let timer: number;
    const arm = () => {
      const t = Date.now();
      timer = window.setTimeout(
        () => {
          refresh();
          arm();
        },
        addDays(localMidnight(t), 1) - t + 50,
      );
    };
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      refresh();
      window.clearTimeout(timer);
      arm();
    };
    arm();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  const hasPatient = !!patientId && patients.some((p) => p.id === patientId);

  // A new screen starts at the top, and screen readers land on its heading. With no patient
  // the screen shown is Settings whatever the tab says, so the first patient arriving is a
  // new screen too: Log opens at its first tile, not where the welcome page was scrolled to.
  const screen = hasPatient ? tab : "data";
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo({ top: 0 });
    mainRef.current?.focus({ preventScroll: true });
  }, [screen, route.page, route.day]);

  // Caregiver profiles (R2, plan 5.2): only with the switch on. Who is logging is remembered on
  // this phone; every new record carries their code. Nothing here ever stands between a caregiver
  // and a tile: switching is a choice, never a prompt.
  const [caregivers, setCaregivers] = useState<Caregiver[]>([]);
  const [caregiversVersion, setCaregiversVersion] = useState(0);
  const [loggingAs, setLoggingAs] = useState<string | null>(() => {
    // With the PIN on, only a sign-in from this shift counts (plan 5.3).
    const saved = !study.caregiverProfiles ? null : PIN_ON ? (readSession()?.id ?? null) : readLoggingCaregiver();
    chooseLoggingCaregiver(saved);
    return saved;
  });
  const [choosingWho, setChoosingWho] = useState(false);
  const [choosingWhoByKey, setChoosingWhoByKey] = useState(false);
  const [mine, setMine] = useState<string[]>([]);
  const [caregiversLoaded, setCaregiversLoaded] = useState(!PIN_ON);
  // With the PIN on: whose keypad is open (null: the list), and whether going back is allowed.
  const [signingIn, setSigningIn] = useState<{ id: string | null } | null>(null);
  useEffect(() => {
    if (!study.caregiverProfiles) return;
    let live = true;
    activeCaregivers()
      .then((list) => {
        if (!live) return;
        setCaregivers(list);
        setCaregiversLoaded(true);
        // A caregiver removed since, or never on this phone, is not logging.
        if (loggingAs && !list.some((c) => c.id === loggingAs)) logAs(null);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload on a change, not on every pick
  }, [caregiversVersion]);
  function logAs(id: string | null) {
    // A caregiver's open watch ends when someone else logs here, or nobody does (D-25).
    // endWatch reads who is logging before its first await, so it ends the outgoing one's.
    if (study.watchingHours && id !== loggingAs) void endWatch(id ? "switch" : "signout");
    chooseLoggingCaregiver(id);
    setLoggingAs(id);
    if (PIN_ON && !id) endSession();
  }
  /** Switching to another caregiver: straight away, or through their PIN with the PIN on. */
  function requestLogAs(id: string | null) {
    if (!PIN_ON || !id) return logAs(id);
    setSigningIn({ id });
  }
  function signedIn(id: string) {
    startSession(id);
    logAs(id);
    setSigningIn(null);
    setCaregiversVersion((v) => v + 1);
    const c = caregivers.find((x) => x.id === id);
    setNotice(`${c?.initials ?? id} is logging`);
  }
  // Watching hours (F-38): every tap keeps a watch alive; 4 hours without one ends it at the last
  // tap, and the app asks once whether the caregiver is still there.
  const [stillWith, setStillWith] = useState<Watch | null>(null);
  useEffect(() => {
    if (!study.watchingHours) return;
    const onTap = () => touch();
    window.addEventListener("pointerdown", onTap, true);
    window.addEventListener("keydown", onTap, true);
    return () => {
      window.removeEventListener("pointerdown", onTap, true);
      window.removeEventListener("keydown", onTap, true);
    };
  }, []);
  useEffect(() => {
    if (!study.watchingHours) return;
    let live = true;
    const check = () =>
      closeIfTimedOut()
        .then((w) => live && w && setStillWith(w))
        .catch(() => {});
    check();
    document.addEventListener("visibilitychange", check);
    return () => {
      live = false;
      document.removeEventListener("visibilitychange", check);
    };
  }, [loggingAs]);

  // A shift lasts 12 hours: checked each minute and whenever the app comes back to the front.
  useEffect(() => {
    if (!PIN_ON || !loggingAs) return;
    const check = () => {
      if (readSession()?.id !== loggingAs) logAs(null);
    };
    const t = setInterval(check, 60_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", check);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- logAs only reads state set alongside loggingAs
  }, [loggingAs]);
  const me = caregivers.find((c) => c.id === loggingAs);
  const initialsOf = Object.fromEntries(caregivers.map((c) => [c.id, c.initials]));
  // Two-week ratings the caregiver logging now still owes for the open resident (F-47, plan 5.4).
  const RATING_ON = study.blindCmai && study.caregiverProfiles;
  const [due, setDue] = useState<number[]>([]);
  const duePatient = patients.find((p) => p.id === patientId);
  useEffect(() => {
    if (!RATING_ON || !duePatient || !loggingAs) return setDue([]);
    let live = true;
    findRatingsDue(duePatient, loggingAs, Date.now())
      .then((d) => live && setDue(d))
      .catch(() => live && setDue([]));
    return () => {
      live = false;
    };
  }, [RATING_ON, duePatient, loggingAs, observations, route.rating]);

  // The section bars pin just under the patient banner, so they need its height.
  useEffect(() => {
    const el = pinRef.current;
    const set = () => document.documentElement.style.setProperty("--pin-h", `${el ? el.offsetHeight : 0}px`);
    set();
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, [hasPatient]);

  // Switching patient: close the sheet, then say who is now open (announced, and a banner flash).
  const [choosing, setChoosing] = useState(false);
  const [choosingByKey, setChoosingByKey] = useState(false);
  const [notice, setNotice] = useState("");
  const [switched, setSwitched] = useState(false);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => {
      setNotice("");
      setSwitched(false);
    }, 4000);
    return () => clearTimeout(t);
  }, [notice]);

  async function openSwitcher(viaKeyboard: boolean) {
    setChoosingByKey(viaKeyboard);
    setChoosing(true);
    if (study.caregiverProfiles && loggingAs) setMine(await myResidents(loggingAs).catch(() => []));
    else setMine([]);
  }

  function pickPatient(id: string) {
    setChoosing(false);
    if (id === patientId) return;
    if (study.watchingHours) void endWatch("switch");
    setPatientId(id);
    // A period number belongs to one patient: Two weeks reopens on this patient's own choice.
    if (route.tab === "twoweeks") go(weeksRoute(id));
    setNotice(`Now on ${id}`);
    setSwitched(true);
  }

  function onTab(id: Tab) {
    if (id !== tab) return setTab(id);
    // Tapping the tab you are on: leave a Data page, or go back to the top (iOS convention).
    if (route.page) return back();
    if (route.day) return go(weeksOf(route.day));
    window.scrollTo({
      top: 0,
      behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  }

  const shown: Tab = hasPatient ? tab : "data";
  // An earlier day opened from Two weeks (F-77). Today's own address, or a day still to come, is
  // not one: it shows Two weeks. Leaving the day goes to the period that holds it, so a reload
  // on the day does not lose the place.
  const earlierDay = route.day !== undefined && route.day < localMidnight(Date.now()) ? route.day : undefined;
  const weeksOf = (day: number) => {
    const i = windows.findIndex((w) => day >= w.score.windowStart && day < w.score.windowEnd);
    return i < 0 ? weeksRoute(patientId) : { tab: "twoweeks" as const, page: null, period: i + 1 };
  };
  const current = patients.find((p) => p.id === patientId);

  const pos = current ? patientPosition(current.anchor, Date.now()) : null;
  const periodLine = pos ? `Period ${pos.period} · day ${pos.day} of 14` : "";

  // The tab bar carries what used to sit above the tiles on Log (design note 030 step 2): today's
  // count as a badge on Today, and a dot on Settings when a backup is due (F-36).
  const todayStart = localMidnight(Date.now());
  const loggedToday = hasPatient ? observations.filter((o) => o.at >= todayStart).length : 0;
  let lastExport: number | null = null;
  try {
    lastExport = Number(localStorage.getItem("cmai-last-export")) || null;
  } catch {
    /* private mode: treated as never */
  }
  const backupDue = hasPatient && !!backupReminder(Date.now(), lastExport, !!current?.demo, observations.length);
  // Said in words inside the button, so the name a screen reader gives still starts with what is shown (WCAG 2.5.3).
  const tabNote = (id: Tab) =>
    id === "today" && loggedToday ? `${loggedToday} so far` : id === "data" && backupDue ? "backup due" : "";

  // Wait for the starting patient so the app never opens on the wrong one for a moment.
  if (!restored)
    return (
      <div className="loading" role="status">
        Loading…
      </div>
    );

  // With the PIN on and caregivers on the phone, nothing of the app shows until someone signs in.
  if (PIN_ON && !caregiversLoaded) return null;
  if (PIN_ON && caregivers.length > 0 && (!loggingAs || signingIn)) {
    return (
      <Suspense fallback={null}>
        <SignInScreen
          caregivers={caregivers}
          start={signingIn?.id ?? null}
          onCancel={loggingAs ? () => setSigningIn(null) : undefined}
          onSignedIn={signedIn}
        />
      </Suspense>
    );
  }

  return (
    <div className="app">
      {/* The app's name shows only before a patient exists. After that the resident bar is the
          top of every screen (design note 008: the patient's identity, not the brand, comes first). */}
      {!hasPatient && (
        <header className="top">
          <div className="brand">
            <img src="icon.svg" alt="" width="28" height="28" />
            <b>CMAI Tracker</b>
          </div>
        </header>
      )}

      {hasPatient && current && (
        <div className="pin" ref={pinRef} data-res={residentColor(current.id)}>
          {study.caregiverProfiles ? (
            <div className="pin-row">
              <button
                className={switched ? "pt-banner switched" : "pt-banner"}
                aria-haspopup="dialog"
                onClick={(e) => openSwitcher(e.detail === 0)}
              >
                <PatientAvatar id={current.id} />
                <span className="pt-id">
                  <b>{current.id}</b>
                  {current.demo && <span className="tag">demo</span>}
                  <span className="pt-meta">
                    {tab === "twoweeks" ? "Current: " : ""}
                    {periodLine}
                  </span>
                </span>
                <span className="pt-switch" aria-hidden>
                  <Icon name="swap" size={18} /> {patients.length > 1 ? "Switch" : "Patients"}
                </span>
                <span className="sr">Choose patient</span>
              </button>
              <button
                className={me ? "cg-chip" : "cg-chip none"}
                aria-haspopup="dialog"
                aria-label={me ? `${me.initials}, logging as ${me.id}. Switch caregiver` : "Who? Choose who is logging"}
                onClick={(e) => {
                  if (!caregivers.length) return go({ tab: "data", page: "caregivers" });
                  setChoosingWhoByKey(e.detail === 0);
                  setChoosingWho(true);
                }}
              >
                {me ? me.initials : "Who?"}
              </button>
            </div>
          ) : (
            <button
              className={switched ? "pt-banner switched" : "pt-banner"}
              aria-haspopup="dialog"
              onClick={(e) => openSwitcher(e.detail === 0)}
            >
              <PatientAvatar id={current.id} />
              <span className="pt-id">
                <b>{current.id}</b>
                {current.demo && <span className="tag">demo</span>}
                <span className="pt-meta">
                  {tab === "twoweeks" ? "Current: " : ""}
                  {periodLine}
                </span>
              </span>
              <span className="pt-switch" aria-hidden>
                <Icon name="swap" size={18} /> {patients.length > 1 ? "Switch" : "Patients"}
              </span>
              <span className="sr">Choose patient</span>
            </button>
          )}
          <p className={notice ? "switch-notice on" : "switch-notice"} role="status">
            {notice && (
              <>
                <Icon name="check" size={16} /> {notice}
              </>
            )}
          </p>
        </div>
      )}

      {error && (
        <div className="banner" role="alert">
          <b>This browser is not letting the app save data.</b> Private browsing, a full phone, or blocked site data can
          cause this. Open the app in a normal Safari or Chrome window and try again.
          <span className="muted"> Details: {error}</span>
        </div>
      )}

      <main ref={mainRef} tabIndex={-1} aria-busy={!everLoaded}>
        {stillWith && (
          <section className="card still-with" role="alert" aria-labelledby="still-h">
            <h2 id="still-h">
              Still with {stillWith.patientId} since {timeOfDay(stillWith.start)}?
            </h2>
            <p className="muted">
              Nobody has tapped the app for 4 hours, so the watch stopped at {timeOfDay(stillWith.end!)}.
            </p>
            <div className="row wrap">
              <button
                onClick={async () => {
                  await resumeWatch(stillWith.uid);
                  setStillWith(null);
                  refresh();
                }}
              >
                Yes, still here
              </button>
              <button className="ghost" onClick={() => setStillWith(null)}>
                No, I left about then
              </button>
            </div>
          </section>
        )}
        <h1 className="sr">
          {route.rating && RATING_ON
            ? "Two-week rating"
            : shown === "data" && route.page
              ? PAGE_TITLES[route.page]
              : shown === "twoweeks" && earlierDay
                ? "Logs for one day"
                : TABS.find((t) => t.id === shown)!.title}
          {current ? `, ${current.id}` : ""}
        </h1>
        {!everLoaded ? (
          <div className="loading" role="status">
            <span className="spinner" aria-hidden /> Loading…
          </div>
        ) : shown === "data" ? (
          <Suspense
            fallback={
              <div className="loading" role="status">
                Loading…
              </div>
            }
          >
            <DataScreen
              patients={patients}
              current={hasPatient ? patientId : null}
              page={route.page}
              pageTitle={route.page ? PAGE_TITLES[route.page] : ""}
              onPage={(page) => go({ tab: "data", page })}
              onBack={back}
              onPatient={(id) => {
                pickPatient(id);
                setTab("log");
              }}
              onChange={refresh}
              backupDue={backupDue}
              caregivers={
                study.caregiverProfiles
                  ? {
                      status: caregivers.length
                        ? `${caregivers.length} on this phone${me ? ` · ${me.initials} logging` : ""}`
                        : "Add the first caregiver",
                      roles: study.researchExport ? (
                        <Suspense fallback={null}>
                          <RoleList caregivers={caregivers} onChange={() => setCaregiversVersion((v) => v + 1)} />
                        </Suspense>
                      ) : undefined,
                      page: (
                        <Suspense fallback={null}>
                          <CaregiverPage
                            caregivers={caregivers}
                            loggingAs={loggingAs}
                            patients={patients}
                            onLogAs={requestLogAs}
                            onChange={() => setCaregiversVersion((v) => v + 1)}
                          />
                        </Suspense>
                      ),
                    }
                  : undefined
              }
            />
          </Suspense>
        ) : shown === "log" && route.rating && RATING_ON ? (
          (() => {
            const p = patients.find((x) => x.id === route.rating!.patientId);
            if (!p || !me)
              return <p className="msg">{!p ? "No such resident on this phone." : "Choose who is logging first."}</p>;
            return (
              <Suspense fallback={null}>
                <RatingScreen
                  key={`${p.id}-${route.rating!.period}-${me.id}`}
                  patient={p}
                  period={route.rating!.period}
                  by={me.id}
                  byInitials={me.initials}
                  onDone={() => go({ tab: "log", page: null })}
                />
              </Suspense>
            );
          })()
        ) : shown === "log" ? (
          <LogScreen
            patientId={patientId!}
            observations={observations}
            onChange={refresh}
            ratingsDue={due}
            onRate={
              RATING_ON
                ? (n) => go({ tab: "log", page: null, rating: { patientId: patientId!, period: n } })
                : undefined
            }
          />
        ) : shown === "today" ? (
          <TodayScreen
            patientId={patientId!}
            observations={observations}
            checkins={checkins}
            onChange={refresh}
            initialsOf={study.caregiverProfiles ? initialsOf : undefined}
          />
        ) : shown === "twoweeks" && earlierDay ? (
          <TodayScreen
            key={earlierDay}
            patientId={patientId!}
            observations={observations}
            checkins={checkins}
            onChange={refresh}
            initialsOf={study.caregiverProfiles ? initialsOf : undefined}
            day={earlierDay}
            onBack={() => go(weeksOf(earlierDay))}
          />
        ) : loaded && !error ? (
          <TwoWeeksScreen
            key={patientId}
            windows={windows}
            observations={observations}
            checkins={checkins}
            hasActivity={observations.length > 0 || checkins.length > 0}
            period={route.period}
            onPeriod={(n) => go({ tab: "twoweeks", page: null, period: n })}
            onLog={() => setTab("log")}
            onDay={(start) => go({ tab: "twoweeks", page: null, day: start })}
            onExport={() => go({ tab: "data", page: "backup" })}
          />
        ) : (
          <div className="loading" role="status">
            {error ? "Two weeks is unavailable while saved data cannot be read." : "Loading…"}
          </div>
        )}
      </main>

      <PatientSheet
        viaKeyboard={choosingByKey}
        open={choosing}
        patients={patients}
        current={hasPatient ? patientId : null}
        mine={mine}
        onPick={pickPatient}
        onManage={() => {
          setChoosing(false);
          go({ tab: "data", page: null });
        }}
        onClose={() => setChoosing(false)}
      />

      {study.caregiverProfiles && (
        <Suspense fallback={null}>
          <WhoSheet
            open={choosingWho}
            viaKeyboard={choosingWhoByKey}
            caregivers={caregivers}
            loggingAs={loggingAs}
            onPick={(id) => {
              setChoosingWho(false);
              if (id === loggingAs) return;
              if (PIN_ON) return requestLogAs(id);
              logAs(id);
              const c = caregivers.find((x) => x.id === id);
              setNotice(`${c?.initials ?? id} is logging`);
            }}
            onSignOut={
              PIN_ON
                ? () => {
                    setChoosingWho(false);
                    logAs(null);
                  }
                : undefined
            }
            onManage={() => {
              setChoosingWho(false);
              go({ tab: "data", page: "caregivers" });
            }}
            onClose={() => setChoosingWho(false)}
          />
        </Suspense>
      )}

      <nav className="tabs" aria-label="Screens">
        <div className="tabs-inner">
          {TABS.map(({ id, label, title, icon }) => (
            <button
              key={id}
              className={shown === id ? "on" : ""}
              aria-current={shown === id ? "page" : undefined}
              aria-label={title === label ? undefined : title}
              onClick={() => onTab(id)}
              disabled={id !== "data" && !hasPatient}
            >
              <span className="tab-icon" aria-hidden>
                <Icon name={icon} size={22} />
                {id === "today" && loggedToday > 0 && <span className="tab-badge">{loggedToday}</span>}
                {id === "data" && backupDue && <span className="tab-dot" />}
              </span>
              <span>
                {label}
                {tabNote(id) && <span className="sr">{tabNote(id)}</span>}
              </span>
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
