// Automated accessibility check: axe-core (WCAG 2.1 A + AA) on the main buyer pages at phone size.
// Run against a running site: WEB=http://localhost:3000 npm run test:a11y
// Fails (exit 1) on any serious or critical violation.
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const axe = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const WEB = process.env.WEB || "http://localhost:3000";
const pages = (process.env.A11Y_PAGES || "/,/events,/login,/tickets,/organizer/events/new").split(",");
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
let bad = 0;
for (const url of pages) {
  await page.goto(WEB + url, { waitUntil: "networkidle" }).catch(() => {});
  await page.waitForTimeout(500);
  await page.addScriptTag({ content: axe });
  const v = await page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
    return r.violations.map((x) => ({ id: x.id, impact: x.impact, nodes: x.nodes.length, targets: x.nodes.slice(0, 3).map((n) => n.target.join(" ")) }));
  });
  const serious = v.filter((x) => x.impact === "serious" || x.impact === "critical");
  bad += serious.length;
  console.log(`${url.padEnd(28)} ${v.length ? v.map((x) => `${x.id}[${x.impact}](${x.nodes}) ${x.targets.join(" | ")}`).join("; ") : "clean"}`);
}
await browser.close();
if (bad) {
  console.error(`${bad} serious/critical accessibility problem(s)`);
  process.exit(1);
}
