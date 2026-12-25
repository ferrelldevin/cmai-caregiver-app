// End-to-end flow on the production build: logging, details, the Today tab (where logs are fixed), Data pages, backup and restore, delete with a reason, offline reload. usage: node e2e/flows.cjs URL OUTDIR
const { engine } = require("./browser.cjs");
const fs = require("fs");
const [URL, OUT] = process.argv.slice(2);
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("  ok", m); };
const stored = (p) => p.evaluate(() => new Promise((res) => {
  const r = indexedDB.open("cmai-tracker");
  r.onsuccess = () => {
    const tx = r.result.transaction(["observations", "changes"]);
    const o = tx.objectStore("observations").getAll(), c = tx.objectStore("changes").getAll();
    tx.oncomplete = () => res({ logs: o.result, changes: c.result });
  };
}));
(async () => {
  const b = await engine.launch({ executablePath: process.env.CHROME || undefined });
  // The chip steps move a log back 15 minutes, which is refused before the resident's first day (local midnight).
  // So the page's clock starts at midday, whatever time the check runs; it then runs on at real speed.
  const midday = new Date(); midday.setUTCHours(12, 0, 0, 0);
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, acceptDownloads: true, timezoneId: "UTC" });
  const p = await ctx.newPage();
  await p.clock.install({ time: midday });
  const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  await p.goto(URL);
  await p.getByRole("heading", { name: "Welcome to CMAI Tracker" }).waitFor();
  ok(true, "first run shows welcome");
  ok(await p.getByText("This app tells no one.").isVisible(), "welcome says the app tells no one (P-12)");
  { const steps = await p.locator(".steps li").allInnerTexts(); ok(steps[1].startsWith("Two weeks.") && !steps.some((s) => /Score/.test(s)), "welcome step 2 names the Two weeks tab, not the old Score screen"); }
  // add patient via Enter key, lower case
  await p.getByRole("button", { name: "Add a patient" }).click();
  ok(await p.evaluate(() => document.activeElement?.id) === "new-code", "Add a patient focuses code field");
  ok((await p.getByLabel("New patient code").getAttribute("placeholder")) === "e.g. P-01", "the example is the next free code, marked as an example");
  await p.keyboard.press("Enter");
  await p.getByRole("alert").filter({ hasText: "Type a code first, such as P-01" }).waitFor(); ok(true, "an empty field says to type a code, not that the code is wrong");
  await p.keyboard.type("bad name!");
  ok(!(await p.getByRole("alert").count()), "typing clears the error");
  await p.keyboard.press("Enter");
  await p.getByRole("alert").filter({ hasText: "Use a code like" }).waitFor(); ok(true, "invalid code shows error");
  await p.getByLabel("New patient code").fill("p-07"); await p.keyboard.press("Enter");
  await p.getByRole("heading", { name: /^Log a behavior/ }).waitFor(); ok((await p.locator(".pt-id b").textContent()) === "P-07", "Enter adds P-07 and opens Log with P-07 in the banner");
  // empty states
  await p.locator("nav.tabs button", { hasText: "Two weeks" }).click();
  await p.getByText("No logs yet for this patient.").waitFor(); ok(true, "Two weeks empty state");
  await p.screenshot({ path: `${OUT}/flow-01-twoweeks-empty.png` });
  await p.locator("nav.tabs button", { hasText: "Log" }).click();
  // log, double tap guard
  const hit = p.getByRole("group", { name: "All behaviors" }).getByRole("button", { name: /^Hitting/ });
  // A save that fails says so, shows no "Logged" confirmation, and lets the next tap through (F-33)
  await p.evaluate(() => {
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function () { IDBObjectStore.prototype.add = add; throw new DOMException("full", "QuotaExceededError"); };
  });
  await hit.click();
  await p.getByRole("alert").filter({ hasText: "That did not save. Check the phone has free space" }).waitFor({ timeout: 5000 });
  ok((await p.locator(".snackbar").count()) === 0, "a failed save shows the alert and no confirmation");
  await hit.dblclick();
  await p.locator(".snackbar").waitFor();
  await p.getByRole("group", { name: "All behaviors" }).getByRole("button", { name: /^Hitting \d+ today$/ }).waitFor();
  await p.waitForTimeout(300);
  ok((await p.getByRole("group", { name: "All behaviors" }).getByRole("button", { name: "Hitting 1 today" }).count()) === 1, "double tap logs once");
  const snack = p.locator(".snackbar");
  ok(/P-\S+ · \d/.test(await snack.textContent()), "confirmation names the patient and time");
  const sb = await snack.boundingBox(), tb = await p.locator("nav.tabs").boundingBox();
  ok(sb.y + sb.height <= tb.y, `confirmation sits above the tab bar, not under it (${Math.round(sb.y + sb.height)} vs ${Math.round(tb.y)})`);
  ok((await snack.getByRole("button", { name: "Undo" }).boundingBox()).height >= 44, "Undo is at least 44 px tall");
  ok((await snack.boundingBox()).height <= 130, "confirmation is compact, with its When? line (it was 80 px before F-51): " + Math.round((await snack.boundingBox()).height) + " px");
  // "When did it happen?" (F-51, design note 032): three chips on the confirmation, all optional.
  const when = snack.getByRole("group", { name: "When did it happen?" });
  const chip = (name) => when.getByRole("button", { name, exact: true });
  const pressed = async () => (await when.getByRole("button").evaluateAll((bs) => bs.filter((x) => x.getAttribute("aria-pressed") === "true").map((x) => x.textContent)));
  ok(JSON.stringify(await when.getByRole("button").allTextContents()) === JSON.stringify(["Just now", "5 min ago", "15 min ago"]) && (await when.getByText("When?", { exact: true }).count()) === 1, "the confirmation offers When? with Just now, 5 min ago and 15 min ago");
  ok(JSON.stringify(await pressed()) === JSON.stringify(["Just now"]), "Just now is the one selected");
  ok((await chip("5 min ago").boundingBox()).height >= 44, "the chips are at least 44 px tall");
  let d = await stored(p);
  const made = d.logs[0];
  ok(made.at === made.loggedAt && (made.approx === undefined || made.approx === false) && d.changes.length === 0, "a tap with no chip stores the time of the tap, not approximate, and no change");
  await chip("Just now").click(); await p.waitForTimeout(200);
  ok((await stored(p)).changes.length === 0, "tapping the chip already selected writes nothing");
  await chip("5 min ago").click();
  await p.waitForFunction(() => /\(about\)/.test(document.querySelector(".snackbar-meta")?.textContent ?? ""));
  d = await stored(p);
  ok(d.logs[0].loggedAt - d.logs[0].at === 5 * 60_000 && d.logs[0].approx === true && d.logs[0].loggedAt === made.loggedAt, "5 min ago stores at five minutes before loggedAt and approx true");
  ok(d.changes.length === 1 && d.changes[0].action === "edit" && d.changes[0].from.at === made.loggedAt && d.changes[0].to.at === made.loggedAt - 5 * 60_000, "5 min ago writes one change-history entry with the old and new time");
  ok(JSON.stringify(await pressed()) === JSON.stringify(["5 min ago"]), "5 min ago is now the one selected, and the time reads (about)");
  await chip("15 min ago").click();
  await p.waitForFunction((t) => document.querySelector(".snackbar [aria-pressed=true]")?.textContent === t, "15 min ago");
  d = await stored(p);
  ok(d.logs[0].loggedAt - d.logs[0].at === 15 * 60_000, "15 min ago after 5 min ago is 15 minutes before loggedAt, not 20");
  await chip("Just now").click();
  await p.waitForFunction((t) => document.querySelector(".snackbar [aria-pressed=true]")?.textContent === t, "Just now");
  d = await stored(p);
  ok(d.logs[0].at === d.logs[0].loggedAt && !d.logs[0].approx, "Just now after another chip puts at back to loggedAt and clears approx");
  ok(!/\(about\)/.test(await p.locator(".snackbar-meta").textContent()), "and the time no longer reads (about)");
  // Two taps before the first save returns: the last tap is the one that stays, and the chip shows at once.
  await p.evaluate(() => { const bs = [...document.querySelectorAll(".snackbar [aria-pressed]")]; bs.find((x) => x.textContent === "5 min ago").click(); bs.find((x) => x.textContent === "Just now").click(); });
  await p.waitForTimeout(800);
  d = await stored(p);
  ok(d.logs[0].at === d.logs[0].loggedAt && !d.logs[0].approx, "5 min ago then Just now at once: the log ends at the time of the tap, not approximate");
  ok(JSON.stringify(await pressed()) === JSON.stringify(["Just now"]) && !/\(about\)/.test(await p.locator(".snackbar-meta").textContent()), "and Just now is the chip shown");
  // At large text the chips wrap, and at 360 px nothing runs off the side.
  const fit = () => p.evaluate(() => {
    const box = document.querySelector(".snackbar").getBoundingClientRect();
    const chips = [...document.querySelectorAll(".snackbar [aria-pressed]")].map((x) => x.getBoundingClientRect());
    return { page: document.documentElement.scrollWidth - innerWidth, off: box.right - innerWidth, left: Math.min(box.left, ...chips.map((c) => c.left)), right: Math.max(box.right - innerWidth, ...chips.map((c) => c.right - box.right)), rows: new Set(chips.map((c) => Math.round(c.top))).size };
  });
  await p.setViewportSize({ width: 360, height: 740 }); await p.waitForTimeout(300);
  let f = await fit();
  ok(f.page <= 0 && f.left >= 0 && f.right <= 0, "360 px wide: the chips and the confirmation stay on screen " + JSON.stringify(f));
  await p.screenshot({ path: `${OUT}/flow-when-360.png` });
  const FS = { "--fs-xs": "22px", "--fs-sm": "26px", "--fs-md": "30px", "--fs-lg": "34px", "--fs-xl": "40px" }; // what the larger text sizes come to
  await p.evaluate((fs) => Object.entries(fs).forEach(([k, v]) => document.documentElement.style.setProperty(k, v)), FS); await p.waitForTimeout(300);
  f = await fit();
  ok(f.rows > 1 && f.off <= 0 && f.left >= 0 && f.right <= 0, "360 px wide, large text: the chips wrap and the confirmation stays on screen (the page itself is not measured: tile names overflow at this size with or without it) " + JSON.stringify(f));
  await p.screenshot({ path: `${OUT}/flow-when-360-large.png` });
  await p.evaluate((fs) => Object.keys(fs).forEach((k) => document.documentElement.style.removeProperty(k)), FS); await p.setViewportSize({ width: 390, height: 844 });
  // The reader's own text size (F-69, design note 033): type grows with the root font size, stops at
  // one and a half times, and the tiles give a name the room by going two across.
  const type = (px) => p.evaluate((px) => {
    document.documentElement.style.fontSize = px;
    const cols = getComputedStyle(document.querySelector(".tile-grid")).gridTemplateColumns.split(" ").length;
    // The text itself, not its box: a range around the name's characters, against the tile it sits in.
    const all = [...document.querySelectorAll(".tile-name")];
    const names = all.filter((n) => {
      const r = document.createRange(); r.selectNodeContents(n);
      const t = r.getBoundingClientRect(), tile = n.closest(".tile").getBoundingClientRect();
      return t.right > tile.right + 1 || t.left < tile.left - 1 || t.bottom > tile.bottom + 1 || t.top < tile.top - 1;
    }).length;
    return { body: parseFloat(getComputedStyle(document.body).fontSize), cols, tiles: all.length, names, page: document.documentElement.scrollWidth - innerWidth };
  }, px);
  await p.setViewportSize({ width: 360, height: 740 }); await p.waitForTimeout(300);
  let ty = await type("");
  ok(ty.body === 17 && ty.cols === 3 && ty.tiles >= 29 && ty.names === 0 && ty.page <= 0, "usual text size at 360 px: 17px body, tiles three across, every name in its tile " + JSON.stringify(ty));
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(300);
  ty = await type("");
  ok(ty.cols === 3 && ty.names === 0 && ty.page <= 0, "usual text size at 390 px: tiles three across " + JSON.stringify(ty));
  await p.setViewportSize({ width: 360, height: 740 }); await p.waitForTimeout(300);
  await type("20px"); await p.waitForTimeout(200); ty = await type("20px");
  ok(Math.abs(ty.body - 21.25) < 0.1 && ty.names === 0 && ty.page <= 0, "larger text (root 20px): body text grows to 21.25px, every tile name stays in its tile, nothing runs off the side " + JSON.stringify(ty));
  await type("24px"); await p.waitForTimeout(200); ty = await type("24px");
  ok(ty.body === 25.5 && ty.cols === 2 && ty.tiles >= 29 && ty.names === 0 && ty.page <= 0, "largest followed (root 24px): 25.5px body, tiles two across, every name in its tile, nothing off the side " + JSON.stringify(ty));
  await p.screenshot({ path: `${OUT}/flow-text-size-largest.png` });
  await type("40px"); await p.waitForTimeout(200); ty = await type("40px");
  ok(ty.body === 25.5 && ty.page <= 0, "past that (root 40px) the text stays at one and a half times " + JSON.stringify(ty));
  await type(""); await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(300);
  // timer pauses while the confirmation is in use
  await snack.hover(); await p.waitForTimeout(9000);
  ok(await snack.isVisible(), "confirmation stays past 8 s while in use");
  // Edit opens the log details sheet; back-date 15 min, approximate, before = Mealtime
  await snack.getByRole("button", { name: "Edit" }).click();
  const sheet = p.getByRole("dialog", { name: /^Hitting/ });
  await sheet.waitFor();
  ok(!(await snack.isVisible()), "confirmation gives way to the sheet");
  ok(await p.evaluate(() => document.activeElement?.tagName === "DIALOG"), "opened by tap: no focus ring inside the sheet");
  await sheet.getByRole("button", { name: "15 min before" }).click();
  await sheet.getByLabel("Time is approximate").check();
  await sheet.getByRole("button", { name: "Mealtime" }).click();
  ok((await sheet.getByRole("button", { name: "Mealtime" }).getAttribute("aria-pressed")) === "true", "before chip selected");
  await p.screenshot({ path: `${OUT}/flow-02-log-sheet.png` });
  // P-07 was added today, so a clock time later than now means yesterday: before the patient's first day (F-32)
  const timeBefore = await sheet.locator('input[type="time"]').inputValue();
  await sheet.locator('input[type="time"]').fill("23:59");
  await sheet.getByRole("alert").filter({ hasText: "first day in the app is" }).waitFor({ timeout: 5000 });
  ok(true, "a time before the patient's first day is refused with a message");
  ok((await sheet.locator('input[type="time"]').inputValue()) === timeBefore, "the old time stays");
  await sheet.getByRole("button", { name: "Done" }).click();
  ok(!(await sheet.isVisible()), "Done closes the sheet");
  // Today (F-27): its tab carries today's count (F-65); each behavior opens to its logs, which are fixed here.
  ok((await p.getByRole("button", { name: /^Today \d+ so far$/ }).count()) === 1 && (await p.locator(".tab-badge").count()) === 1, "the Today tab carries today's count, in words too");
  await p.locator("nav.tabs button", { hasText: "Today" }).click();
  ok(p.url().endsWith("#/today"), "the Today tab opens Today");
  await p.locator(".acc-head", { hasText: "Hitting" }).click();
  const recent = p.locator(".acc-body li").first();
  ok((await recent.textContent()).includes("(about)") && (await recent.textContent()).includes("Mealtime"), "today's log shows approx and before");
  await recent.scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${OUT}/flow-03-recent.png` });
  // Edit on Today opens the same sheet with the saved details
  await recent.getByRole("button", { name: /Edit/ }).click();
  await sheet.waitFor();
  ok(await sheet.getByLabel("Time is approximate").isChecked() && (await sheet.getByRole("button", { name: "15 min before" }).getAttribute("aria-pressed")) === "true", "Today opens the same sheet with the saved details");
  await sheet.getByRole("button", { name: "Mealtime" }).click();
  ok((await sheet.getByRole("button", { name: "Mealtime" }).getAttribute("aria-pressed")) === "false", "tapping the chosen chip clears it");
  await sheet.getByRole("button", { name: "Mealtime" }).click();
  await p.screenshot({ path: `${OUT}/flow-04-recent-edit.png` });
  await sheet.getByRole("button", { name: "Delete log" }).click();
  const del = p.getByRole("dialog", { name: "Delete this log?" });
  await del.waitFor(); ok(true, "Delete asks for a reason first");
  ok(await del.getByRole("button", { name: "Delete log" }).isDisabled(), "Delete stays off until a reason is picked");
  await del.getByRole("button", { name: "Other" }).click();
  ok(await del.getByRole("button", { name: "Delete log" }).isDisabled(), "Other needs a note");
  await del.getByRole("button", { name: "Keep log" }).click();
  await sheet.waitFor(); ok(await sheet.getByLabel("Time is approximate").isVisible(), "Keep log goes back to the details");
  await sheet.getByRole("button", { name: "Delete log" }).click();
  await del.getByRole("button", { name: "Tapped by mistake" }).click();
  await p.screenshot({ path: `${OUT}/flow-04b-delete-reason.png` });
  await del.getByRole("button", { name: "Delete log" }).click();
  await p.locator(".snackbar", { hasText: "Deleted" }).waitFor();
  // The snackbar can show a frame before the list re-renders from the database; give it a moment.
  await p.waitForFunction(() => document.querySelectorAll(".acc-body li").length === 0, null, { timeout: 3000 }).catch(() => {});
  ok((await p.locator(".acc-body li").count()) === 0, "delete removes the log");
  ok((await p.locator(".snackbar").getByRole("button").count()) === 1, "deleted confirmation offers Undo only");
  await p.getByRole("button", { name: "Undo" }).click();
  await p.locator(".acc-body li").first().waitFor();
  ok((await p.locator(".acc-body li").first().textContent()).includes("Mealtime"), "undo delete brings back the log with its details");
  // keyboard: Edit on Today starts on the time field
  await p.locator(".acc-body li").first().getByRole("button", { name: /Edit/ }).focus();
  await p.keyboard.press("Enter"); await sheet.waitFor();
  ok(await p.evaluate(() => document.activeElement?.getAttribute("type") === "time"), "opened by keyboard: focus on the time field");
  await p.keyboard.press("Escape");
  ok(!(await sheet.isVisible()), "Esc closes the sheet");
  await p.mouse.click(10, 300);
  await p.locator("nav.tabs button", { hasText: "Log" }).click();
  // A real patient with logs and no export: Log stays clear, and the Settings tab carries a dot that says so in words (F-36, F-65)
  const settingsTab = p.locator("nav.tabs button", { hasText: "Settings" });
  await settingsTab.locator(".tab-dot").waitFor();
  ok((await p.getByRole("button", { name: "Settings backup due", exact: true }).count()) === 1 && !(await p.locator(".log").innerText()).includes("Last backup"), "backup due: a dot on Settings, nothing on Log");
  await settingsTab.click();
  ok(/Backup due\. Never exported/.test(await p.getByRole("link", { name: /Backup and export/ }).innerText()), "Settings says in words that a backup is due and was never made");
  await p.getByRole("link", { name: /Backup and export/ }).click();
  await p.getByRole("button", { name: "Download backup" }).waitFor(); ok(true, "and the row opens the backup page");
  // A spreadsheet cannot be restored, so saving one is not a backup: the reminder stays (F-73)
  const csvOnly = p.waitForEvent("download"); await p.getByRole("button", { name: "Scores CSV" }).click(); await csvOnly;
  await p.getByText("CSV saved.").waitFor();
  ok(/Last export: never/.test(await p.locator("main").innerText()) && (await p.getByRole("button", { name: "Settings backup due", exact: true }).count()) === 1, "a CSV alone does not clear the backup reminder");
  await p.locator("nav.tabs button", { hasText: "Log" }).click();
  // data: demo, export, restore, delete patient
  await p.locator("nav.tabs button", { hasText: "Settings" }).click();
  await p.getByRole("link", { name: /^Demo data/ }).click();
  await p.getByRole("button", { name: "Load demo data" }).click();
  await p.getByRole("heading", { name: /^Log a behavior/ }).waitFor();
  await p.locator("nav.tabs button", { hasText: "Settings" }).click();
  await p.getByRole("link", { name: /^Backup and export/ }).click();
  const dl = p.waitForEvent("download");
  await p.getByRole("button", { name: "Download backup" }).click();
  const file = await dl; const path = `${OUT}/backup.json`; await file.saveAs(path);
  ok(file.suggestedFilename().startsWith("cmai-backup-"), "backup downloads as " + file.suggestedFilename());
  await p.getByText(/Last export: today/).waitFor(); ok(true, "last export shown");
  const dl2 = p.waitForEvent("download"); await p.getByRole("button", { name: "Logs CSV" }).click(); ok((await dl2).suggestedFilename().endsWith(".csv"), "logs CSV downloads");
  const before = JSON.parse(fs.readFileSync(path, "utf8")).observations.length;
  await p.locator("nav.tabs button", { hasText: "Settings" }).click();
  await p.getByRole("link", { name: /Last export today/ }).waitFor(); ok(true, "hub row shows last export");
  const rows = await p.locator(".patient-list li").count();
  await p.getByRole("button", { name: "Delete P-07" }).click();
  const confirm = p.getByRole("dialog", { name: "Delete P-07?" });
  await confirm.waitFor(); await p.waitForTimeout(300);
  ok(await p.evaluate(() => document.activeElement?.tagName === "DIALOG"), "delete opened by tap: no focus ring on Cancel");
  ok(!(await confirm.textContent()).includes("is the patient open now"), "no open-patient warning when P-07 is not the open patient");
  await p.screenshot({ path: `${OUT}/flow-05-confirm-delete.png` });
  await confirm.getByRole("button", { name: "Cancel" }).click();
  ok(!(await confirm.isVisible()) && (await p.locator(".patient-list li").count()) === rows, "Cancel keeps the patient");
  // Cancel, then Delete again before the browser delivers the first closing's "close" event:
  // the late event must not shut the reopened sheet (it did, and timed out the keyboard step in CI).
  const stillOpen = await p.evaluate(async () => {
    const tick = () => new Promise((r) => queueMicrotask(r));
    const del = () => document.querySelector('.patient-list button[aria-label="Delete P-07"]');
    del().click(); await new Promise((r) => setTimeout(r, 300));
    document.querySelector(".confirm-cancel").click(); for (let i = 0; i < 5; i++) await tick();
    del().click(); for (let i = 0; i < 5; i++) await tick();
    await new Promise((r) => setTimeout(r, 300));
    const open = document.querySelector("dialog.confirm-sheet").open;
    document.querySelector(".confirm-cancel")?.click(); await new Promise((r) => setTimeout(r, 300));
    return open;
  });
  ok(stillOpen, "a sheet reopened right after Cancel stays open");
  await p.getByRole("button", { name: "Delete P-07" }).focus(); await p.keyboard.press("Enter"); await confirm.waitFor();
  ok(await p.evaluate(() => document.activeElement?.classList.contains("confirm-cancel")), "delete opened by keyboard: focus starts on Cancel, the safe choice");
  await confirm.getByRole("button", { name: "Delete P-07" }).click();
  await p.getByText("Deleted P-07").waitFor(); ok(true, "patient deleted after confirm");
  await p.getByRole("link", { name: /^Demo data/ }).click();
  await p.getByRole("button", { name: "Remove demo data" }).click();
  await p.getByText("Removed the demo patients and their logs.").waitFor();
  await p.goBack();
  await p.getByRole("heading", { name: "Welcome to CMAI Tracker" }).waitFor(); ok(true, "removing everything, then Back, shows the welcome");
  await p.getByRole("link", { name: /^Backup and export/ }).click();
  await p.locator('input[type="file"]').setInputFiles(path);
  await p.getByText(/Restored 3 new patients and \d+ new logs/).waitFor();
  const msg = await p.locator(".msg").textContent(); ok(msg.includes(`${before} new logs`), "restore brings back all " + before + " logs");
  await p.locator('input[type="file"]').setInputFiles(path);
  await p.getByText(/Restored 0 new patients and 0 new logs/).waitFor(); ok(true, "second restore adds nothing");
  fs.writeFileSync(`${OUT}/bad.json`, "{}");
  await p.locator('input[type="file"]').setInputFiles(`${OUT}/bad.json`);
  await p.getByRole("alert").filter({ hasText: "not a CMAI Tracker backup" }).waitFor(); ok(true, "bad file refused with message");
  await p.getByRole("button", { name: /Choose patient$/ }).click();
  await p.getByRole("dialog", { name: "Choose patient" }).getByRole("button", { name: /^P-07/ }).click();
  await p.locator("nav.tabs button", { hasText: "Today" }).click();
  await p.locator(".acc-head", { hasText: "Hitting" }).click();
  ok((await p.locator(".acc-body li").first().textContent()).includes("Mealtime"), "restored P-07 log keeps details");
  // offline reload
  await p.locator("nav.tabs button", { hasText: "Two weeks" }).click();
  await p.reload(); await p.waitForTimeout(1500);
  await ctx.setOffline(true); await p.reload(); await p.locator(".pnav-label", { hasText: /Period \d+ ·/ }).waitFor({ timeout: 8000 });
  ok(true, "reload offline works, and stays on Two weeks");
  await ctx.setOffline(false);
  // A chip may not put a log before the resident's first day (F-32). The first day starts at local midnight,
  // so a log made at 00:02 on a new resident's first day is refused for 5 min ago and 15 min ago.
  const early = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "America/New_York" });
  const e = await early.newPage();
  await e.clock.install({ time: new Date("2026-05-12T00:02:00-04:00") });
  await e.goto(URL);
  await e.getByRole("button", { name: "Add a patient" }).click();
  await e.getByLabel("New patient code").fill("P-09"); await e.keyboard.press("Enter");
  await e.getByRole("group", { name: "All behaviors" }).getByRole("button", { name: /^Hitting/ }).click();
  const esnack = e.locator(".snackbar"); await esnack.waitFor();
  await esnack.getByRole("button", { name: "5 min ago", exact: true }).click();
  await esnack.getByRole("alert").filter({ hasText: "first day in the app is" }).waitFor({ timeout: 5000 });
  ok(true, "a chip before the resident's first day shows the first-day message on the confirmation");
  const refused = await stored(e);
  ok(refused.logs[0].at === refused.logs[0].loggedAt && !refused.logs[0].approx && refused.changes.length === 0, "and stores nothing");
  ok((await esnack.getByRole("button", { name: "Just now", exact: true }).getAttribute("aria-pressed")) === "true" && !/\(about\)/.test(await esnack.locator(".snackbar-meta").textContent()), "the selected chip and the time stay as they were");
  await esnack.getByRole("button", { name: "15 min ago", exact: true }).click();
  await e.waitForTimeout(800); // the first alert is already up, so wait for the second save to settle, then read
  const refused2 = await stored(e);
  ok(refused2.logs[0].at === refused2.logs[0].loggedAt && !refused2.logs[0].approx && refused2.changes.length === 0, "15 min ago is refused as well and stores nothing");
  ok((await esnack.getByRole("alert").filter({ hasText: "first day in the app is" }).count()) === 1 && (await esnack.getByRole("button", { name: "Just now", exact: true }).getAttribute("aria-pressed")) === "true" && (await esnack.getByRole("button", { name: "15 min ago", exact: true }).getAttribute("aria-pressed")) === "false", "the message is showing and Just now is still the chip shown");
  await esnack.getByRole("button", { name: "Undo" }).click(); // a refused chip leaves the confirmation working
  await early.close();
  ok(errs.length === 0, "no console errors " + JSON.stringify(errs));
  await b.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
