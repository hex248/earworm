// makes public/favicon.png and public/favicon.ico from the worm itself. needs the dev server and imagemagick.
// usage: bun scripts/favicon.ts [url]
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { $ } from "bun";
import { chromium } from "playwright-core";

const url = process.argv[2] ?? "http://localhost:5173";
const out = `${import.meta.dir}/../public`;
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? "/usr/lib/chromium/chromium",
  headless: true,
  args: ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--enable-gpu"],
});
const page = await browser.newPage();
page.on("pageerror", (e) => console.log("error:", e.message));
// the first page after launch can lose its gpu context
await page.goto(`${url}/dev-favicon.html`);
await page.waitForTimeout(1500);
await page.reload();
const { picture, outline } = await page.evaluate<{ picture: string; outline: string }>("draw()");
await browser.close();

const work = await mkdtemp(join(tmpdir(), "favicon-"));
const save = (name: string, data: string) =>
  Bun.write(`${work}/${name}`, Buffer.from(data.split(",")[1], "base64"));
await save("picture.png", picture);
await save("outline.png", outline);
// the outline is shrunk a little, so no dark edge is left around the head
await $`magick ${work}/picture.png "(" ${work}/outline.png -alpha off -channel R -separate +channel -morphology Erode Disk:2 ")" -alpha off -compose CopyOpacity -composite -compose Copy -trim +repage -background none -gravity center -extent "%[fx:max(w,h)]x%[fx:max(w,h)]" ${work}/head.png`;
await $`magick ${work}/head.png -resize 192x192 -strip ${out}/favicon.png`;
await $`magick ${work}/head.png -define icon:auto-resize=48,32,16 -strip ${out}/favicon.ico`;
await rm(work, { recursive: true });
