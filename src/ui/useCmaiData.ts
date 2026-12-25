// Loads one patient's data from local storage and scores it.
// `refresh()` re-reads after any change (log, undo, delete, import).
// Deleted logs are left out here, so no screen counts them. Scores come from the logs only.

import { useCallback, useEffect, useState } from "react";
import {
  appRatings,
  scoreAllWindows,
  summarize,
  unloggedDays,
  type Summary,
  type WindowScore,
} from "../scoring/engine";
import { db, isActive, isLive, type CheckIn, type Patient, type StoredObservation } from "../data/db";

export interface ScoredWindow {
  score: WindowScore;
  ratings: Record<number, number>; // the app's rating per item; nothing overrides it
  summary: Summary;
  unlogged: number; // ended days with no log and no "nothing to log" check-in
  elapsed: number; // days of the window that have ended
}

/**
 * Everything the screens show for one patient, read and scored at `now`. Deleted logs are dropped
 * here, before anything is counted or scored (spec section 5).
 */
export async function readCmaiData(patientId: string | null, now: number) {
  // Archived patients (D-20) keep every record but leave every list.
  const patients = (await db.patients.toArray()).filter(isActive).sort((a, b) => a.id.localeCompare(b.id));
  const p = patients.find((x) => x.id === patientId);
  const observations = p ? (await db.observations.where("patientId").equals(p.id).sortBy("at")).filter(isLive) : [];
  const checkins = p ? await db.checkins.where("patientId").equals(p.id).toArray() : [];
  const activity = [...observations.map((o) => o.at), ...checkins.map((c) => c.at)];
  const windows: ScoredWindow[] = p
    ? scoreAllWindows(observations, p.anchor, now).map((score) => {
        const ratings = appRatings(score);
        return { score, ratings, summary: summarize(ratings), ...unloggedDays(activity, score.windowStart, now) };
      })
    : [];
  return { patients, observations, checkins, windows };
}

export function useCmaiData(patientId: string | null) {
  const [version, setVersion] = useState(0);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [observations, setObservations] = useState<StoredObservation[]>([]);
  const [checkins, setCheckins] = useState<CheckIn[]>([]);
  const [windows, setWindows] = useState<ScoredWindow[]>([]);
  const [loadedFor, setLoadedFor] = useState<string | null | undefined>(undefined); // patient the data was read for
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const read = await readCmaiData(patientId, Date.now());
        if (!cancelled) {
          setPatients(read.patients);
          setObservations(read.observations);
          setCheckins(read.checkins);
          setWindows(read.windows);
          setLoadedFor(patientId);
          setError(null);
        }
      } catch (e) {
        // Private browsing in some browsers, or storage full or blocked.
        if (!cancelled) {
          setError(e instanceof Error ? e.message : String(e));
          setLoadedFor(patientId);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [patientId, version]);

  // `loaded` is true only once the data on hand belongs to the patient asked for, so a
  // caller never mistakes the last patient's list for the new one's.
  return {
    patients,
    observations,
    checkins,
    windows,
    refresh,
    loaded: loadedFor === patientId,
    everLoaded: loadedFor !== undefined,
    error,
  };
}
