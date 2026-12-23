// takes a headless, muted screenshot of a page. never opens a window.
// usage: bun scripts/shot.ts <url> <out.png> [--size 1440x810] [--wait 2500] [--eval "js"]
import { parseArgs } from "node:util";
import { chromium } from "playwright-core";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    size: { type: "string", default: "1440x810" },
    wait: { type: "string", default: "2500" },
    eval: { type: "string" },
  },
});
const [url, out] = positionals;
if (!url || !out)
  throw Error("usage: bun scripts/shot.ts <url> <out.png> [--size WxH] [--wait ms] [--eval js]");
const [width, height] = values.size.split("x").map(Number);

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
const page = await browser.newPage({ viewport: { width, height } });
page.on("pageerror", (e) => console.log("error:", e.message));
page.on("console", (m) => {
  if (m.type() !== "debug") console.log(`${m.type()}:`, m.text().slice(0, 1500));
});
await page.goto(url);
await page.waitForTimeout(Number(values.wait));
if (values.eval) console.log(JSON.stringify(await page.evaluate(values.eval)));
await page.screenshot({ path: out });
await browser.close();
