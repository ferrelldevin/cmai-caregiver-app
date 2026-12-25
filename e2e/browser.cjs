// Which browser engine the checks drive. Default: Chromium. BROWSER=webkit runs the same checks in
// WebKit, the engine under every browser on an iPhone. `npm run checks:webkit` sets it for you.
// CHROME (a path to an installed Chromium) applies to Chromium only.
const pw = require("playwright");

const name = process.env.BROWSER === "webkit" ? "webkit" : "chromium";
const type = pw[name];

// Collects the page's console errors into `errs`.
// In WebKit, Playwright adds and removes an empty <style> before every screenshot to settle animations.
// The app's Content-Security-Policy refuses it, as it should, and WebKit logs that as an error. Only that
// message, and only while a screenshot is being taken, is left out.
const REFUSED_STYLE = /^Refused to apply a stylesheet because .*style-src/;
function onConsoleError(page, errs) {
  let shooting = 0;
  const screenshot = page.screenshot.bind(page);
  page.screenshot = async (options) => {
    shooting++;
    try {
      return await screenshot(options);
    } finally {
      shooting--;
    }
  };
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    if (name === "webkit" && shooting && REFUSED_STYLE.test(m.text())) return;
    errs.push(m.text());
  });
}

module.exports = {
  name,
  onConsoleError,
  engine: {
    launch: (options = {}) =>
      type.launch(name === "chromium" ? options : { ...options, executablePath: undefined }),
  },
};
