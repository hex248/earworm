// renders every piece in a headless, muted browser and compares each layer with the native render.
// usage: bun scripts/check-audio.ts <folder of native wavs> [url]
import { chromium } from "playwright-core";

const [native, url = "http://localhost:5173"] = process.argv.slice(2);
if (!native) throw Error("usage: bun scripts/check-audio.ts <folder of native wavs> [url]");
const PIECES = ["quarry", "anvil_widow", "lantern_ferry", "two_burglars_one_ladder"];

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? "/usr/lib/chromium/chromium",
  headless: true,
  args: ["--mute-audio"],
});
for (const [i, name] of PIECES.entries()) {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.log("error", e.message));
  await page.goto(`${url}/dev-audio.html`);
  await page.waitForFunction("window.check");
  const result = (await page.evaluate(`check(${JSON.stringify(name)}, ${i})`)) as {
    about: { layers: string[] };
    decodeMs: number;
    renderMs: number;
  };
  console.log(`${name}: decoded in ${result.decodeMs | 0} ms, rendered in ${result.renderMs | 0} ms`);
  for (const [j, layer] of result.about.layers.entries()) {
    const web = new Float32Array(
      Uint8Array.fromBase64((await page.evaluate(`layer(${j})`)) as string).buffer,
    );
    const wav = await decode(`${native}/${name}-${layer}.wav`);
    let signal = 0;
    let error = 0;
    let heard = 0;
    for (let k = 0; k < wav.length; k++) {
      signal += wav[k] ** 2;
      heard += web[k] ** 2;
      error += (wav[k] - web[k]) ** 2;
    }
    const db = (ratio: number) => (10 * Math.log10(ratio)).toFixed(1);
    console.log(`  ${layer}: level ${db(heard / signal)} dB, difference ${db(error / signal)} dB`);
  }
  await page.close();
}
await browser.close();

async function decode(file: string) {
  const args = ["-v", "error", "-i", file, "-f", "f32le", "-ac", "2", "-"];
  return new Float32Array(await new Response(Bun.spawn(["ffmpeg", ...args]).stdout).arrayBuffer());
}
