// takes a row of stills one pose apart, to see what moves between them.
// usage: bun scripts/motion.ts <url> <out-prefix> <x,y,w,h>
import { chromium } from "playwright-core";

const [url, out, area] = process.argv.slice(2);
if (!url || !out || !area) throw Error("usage: bun scripts/motion.ts <url> <out-prefix> <x,y,w,h>");
const [x, y, width, height] = area.split(",").map(Number);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? "/usr/lib/chromium/chromium",
  headless: true,
  args: [
    "--mute-audio",
    "--use-angle=vulkan",
    "--enable-features=Vulkan",
    "--ignore-gpu-blocklist",
    "--enable-gpu",
  ],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
page.on("pageerror", (e) => console.log("error:", e.message));
await page.goto(url);
await page.waitForTimeout(2500);
for (let i = 0; i < 4; i++) {
  await page.evaluate(`window.probe.show(${60 + i})`);
  await page.screenshot({ path: `${out}-${i}.png`, clip: { x, y, width, height } });
}
await browser.close();
