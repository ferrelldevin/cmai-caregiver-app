// The smallest phone with the largest text the app follows (F-69): logging, checking what was logged
// and fixing its time must still work (F-90, F-91, F-92).
// usage: node e2e/small-phone.cjs URL OUTDIR
const { engine, onConsoleError } = require("./browser.cjs");
const [URL, OUT] = process.argv.slice(2);
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("  ok", m); };
(async () => {
  const b = await engine.launch({ executablePath: process.env.CHROME || undefined });
  const ctx = await b.newContext({ viewport: { width: 320, height: 568 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  onConsoleError(p, errs);
  await p.goto(URL);
  await p.getByRole("button", { name: "Try demo data" }).click();
  await p.locator(".tile-btn").first().waitFor();
  // Set through the page's own style object, which the CSP allows.
  await p.evaluate(() => { document.documentElement.style.fontSize = "24px"; });
  await p.waitForTimeout(300);

  const bar = await p.locator(".pin").boundingBox();
  ok(bar.height <= 568 / 4, `the resident bar takes no more than a quarter of the screen (${Math.round(bar.height)}px)`);
  const status = await p.locator(".log [role=status]").count();
  ok(status === 1, "the place a confirmation is read from exists before the first log");

  await p.getByRole("group", { name: "All behaviors" }).getByRole("button", { name: /^Repeating/ }).click();
  await p.locator(".snackbar").waitFor();
  const cut = await p.evaluate(() =>
    [...document.querySelectorAll(".snackbar-title, .snackbar-meta")].filter((e) => e.scrollWidth > e.parentElement.clientWidth + 1).map((e) => e.textContent),
  );
  ok(cut.length === 0, "the confirmation shows the behavior and resident in full " + JSON.stringify(cut));
  await p.screenshot({ path: `${OUT}/small-logged.png` });

  await p.locator(".snackbar").getByRole("button", { name: "Edit" }).click();
  await p.locator("dialog[open]").waitFor();
  await p.waitForTimeout(400);
  const wide = await p.evaluate(() => {
    const d = document.querySelector("dialog[open] .sheet-scroll");
    const right = d.getBoundingClientRect().right;
    return [...d.querySelectorAll("button, input, h3")].filter((e) => e.getBoundingClientRect().right > right + 1).map((e) => e.textContent || e.type);
  });
  ok(wide.length === 0, "nothing in the log details runs off the side " + JSON.stringify(wide));
  await p.screenshot({ path: `${OUT}/small-sheet.png` });
  ok(errs.length === 0, "no console errors " + JSON.stringify(errs));
  await b.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
