// What every screen reads (src/ui/useCmaiData.ts): deleted logs and archived patients are left out
// before anything is counted or scored, so no screen can show them (spec section 5, D-20).
import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "../src/data/db";
import { deleteLog, restoreLog } from "../src/data/logs";
import { addDays } from "../src/scoring/engine";
import { readCmaiData } from "../src/ui/useCmaiData";

const ANCHOR = new Date(2026, 5, 1).getTime();
const NOW = addDays(ANCHOR, 15);
const hitting = (w: { score: { items: { itemId: number; count: number; rating: number }[] } }) =>
  w.score.items.find((i) => i.itemId === 7)!;

beforeEach(async () => {
  await db.delete();
  await db.open();
  await db.patients.add({ id: "P-01", anchor: ANCHOR });
});

describe("the data the screens read", () => {
  it("a deleted log is not listed, counted or rated, and comes back when the delete is undone", async () => {
    const ids: number[] = [];
    for (const h of [9, 10]) {
      const at = ANCHOR + h * 3_600_000;
      ids.push(await db.observations.add({ patientId: "P-01", itemId: 7, at, loggedAt: at }));
    }
    let read = await readCmaiData("P-01", NOW);
    expect(read.observations).toHaveLength(2);
    expect(hitting(read.windows[0])).toMatchObject({ count: 2, rating: 3 });
    expect(read.windows[0].summary.total).toBe(31);

    const log = (await db.observations.get(ids[0]))!;
    await deleteLog({ ...log, id: ids[0] }, "Tapped by mistake");
    read = await readCmaiData("P-01", NOW);
    expect(read.observations.map((o) => o.id)).toEqual([ids[1]]);
    expect(hitting(read.windows[0])).toMatchObject({ count: 1, rating: 2 });
    expect(read.windows[0].summary.total).toBe(30);

    await restoreLog({ ...log, id: ids[0] });
    read = await readCmaiData("P-01", NOW);
    expect(hitting(read.windows[0])).toMatchObject({ count: 2, rating: 3 });
  });

  it("a day whose only log was deleted is unlogged, not quiet", async () => {
    const at = ANCHOR + 9 * 3_600_000;
    const id = await db.observations.add({ patientId: "P-01", itemId: 7, at, loggedAt: at });
    expect((await readCmaiData("P-01", NOW)).windows[0].unlogged).toBe(13);
    const log = (await db.observations.get(id))!;
    await deleteLog({ ...log, id }, "Tapped by mistake");
    expect((await readCmaiData("P-01", NOW)).windows[0].unlogged).toBe(14);
  });

  it("an archived patient is in no list, and another patient's logs are never read", async () => {
    await db.patients.add({ id: "P-02", anchor: ANCHOR, archivedAt: NOW - 1, archiveReason: "Left the study" });
    await db.observations.add({ patientId: "P-02", itemId: 7, at: ANCHOR + 1, loggedAt: ANCHOR + 1 });
    const read = await readCmaiData("P-01", NOW);
    expect(read.patients.map((p) => p.id)).toEqual(["P-01"]);
    expect(read.observations).toEqual([]);
    expect((await readCmaiData("P-02", NOW)).windows).toEqual([]);
  });
});
