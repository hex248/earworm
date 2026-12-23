// plays every piece in a headless, muted browser. checks that layers arrive in time with the full mix,
// that every setting renders at its extremes, and that clicking the worm fades a layer. writes stills to showcase/shots.
// usage: bun scripts/check-player.ts [url]
import { chromium } from "playwright-core";

const url = process.argv[2] ?? "http://localhost:5173";
const READY = "probe.player.state === 'ready'";
const shots = `${import.meta.dir}/../../shots`;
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
page.on("console", (m) => m.type() === "error" && console.log("error:", m.text()));
await page.goto(url);
await page.waitForTimeout(1500);
const first = await page.locator("#controls").innerText();

for (const name of ["Mossback Quarry", "Anvil Widow", "Lantern Ferry", "Two Burglars, One Ladder"]) {
  const began = performance.now();
  await page.getByRole("button", { name, exact: true }).click();
  await page.waitForFunction((n) => probe.player.piece?.title === n, name);
  const heard = performance.now() - began;
  await page.waitForFunction(READY, undefined, { timeout: 60000 });
  const ready = performance.now() - began;
  const late = await page.evaluate(lateness);
  console.log(`${name}: heard after ${heard | 0} ms, layers after ${ready | 0} ms, ${late}`);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${shots}/${name.split(" ")[0].toLowerCase()}.png` });

  for (const end of [0, -1]) {
    for (const setting of ["Tempo", "Key", "Room"]) {
      const picker = page.getByLabel(setting);
      const values = await picker
        .locator("option")
        .evaluateAll((all) => all.map((o) => o.getAttribute("value")));
      await picker.selectOption(values.at(end) ?? null);
    }
    const asked = performance.now();
    await page.waitForFunction(READY, undefined, { timeout: 60000 });
    const took = (performance.now() - asked) | 0;
    console.log(`  ${await page.locator("mark").innerText()}: ${took} ms, ${await page.evaluate(loudness)}`);
  }
  await page.screenshot({ path: `${shots}/settings.png` });
  console.log(`  ${await page.evaluate(landing)}`);
}

const layers = () =>
  page.evaluate("Object.keys(probe.player.piece.parts).filter((l) => !probe.player.isOn(l))");
await page.mouse.click(625, 525);
console.log("off after clicking a segment:", await layers());
await page.waitForTimeout(700);
await page.screenshot({ path: `${shots}/offended.png` });
await page.mouse.click(625, 525);
console.log("off after clicking it again:", await layers());

const text = () => page.locator("#controls").innerText();
await page.mouse.click(625, 525);
await page.getByRole("button", { name: "Two Burglars, One Ladder", exact: true }).click();
console.log("back to how it began after stopping:", (await text()) === first);
await page.screenshot({ path: `${shots}/stopped.png` });
await page.getByRole("button", { name: "Two Burglars, One Ladder", exact: true }).click();
await page.waitForFunction(READY, undefined, { timeout: 60000 });
console.log("off after starting again:", await layers());
await browser.close();

/** Records where the music is just before and after a change of tempo, which should land on a bar. */
async function landing() {
  const { player } = probe;
  const { began: before, seconds } = player.now.take;
  const { beats, meter } = player.piece;
  await player.change({ tempo: 1, up: 0, room: 1 });
  const { began, seconds: after } = player.now.take;
  // both takes agree on the bar at only one moment, where their positions match
  const turned = (time: number, start: number, length: number) => (time - start) / ((length * meter) / beats);
  const now = player.context.currentTime;
  let best = [9, 0];
  for (let time = now - 1; time < now + 1; time += 0.0005) {
    const [a, b] = [turned(time, before, seconds), turned(time, began, after)];
    const bars = beats / meter;
    const gap = Math.abs(((a - b + bars * 1.5) % bars) - bars / 2);
    if (gap < best[0]) best = [gap, a];
  }
  const off = Math.abs(best[1] - Math.round(best[1]));
  return `changed ${off.toFixed(3)} of a bar from a bar line`;
}

/** The loop's length and highest peak. */
function loudness() {
  const { sources, seconds } = probe.player.now.take;
  const layers = sources.map((s: AudioBufferSourceNode) => s.buffer?.getChannelData(0));
  let peak = 0;
  for (let i = 0; i < layers[0].length; i++) {
    let sum = 0;
    for (const l of layers) sum += l[i];
    peak = Math.max(peak, Math.abs(sum));
  }
  return `${seconds.toFixed(1)} s, peak ${(20 * Math.log10(peak)).toFixed(1)} dB`;
}

/** How many frames the mp3 of the full mix is behind the sum of the layers. */
async function lateness() {
  const { file } = probe.player.piece;
  const manifest = await (await fetch(`/pieces/${file}.json`)).json();
  const bytes = await (await fetch(`/pieces/${file}.mp3`)).arrayBuffer();
  const mp3 = (await new OfflineAudioContext(2, 1, 44100).decodeAudioData(bytes)).getChannelData(0);
  const layers = probe.player.now.take.sources.map((s: AudioBufferSourceNode) => s.buffer?.getChannelData(0));
  const from = 44100 * 20;
  const start = Math.round(manifest.loop_start * 44100);
  let best = [0, -1];
  for (let lag = -2500; lag <= 2500; lag++) {
    let [both, a, b] = [0, 0, 0];
    for (let i = from; i < from + 44100; i += 5) {
      let sum = 0;
      for (const l of layers) sum += l[i];
      const m = mp3[start + i + lag];
      both += sum * m;
      a += sum * sum;
      b += m * m;
    }
    const match = both / Math.sqrt(a * b);
    if (match > best[1]) best = [lag, match];
  }
  return `full mix ${best[0]} frames late, ${(best[1] * 100).toFixed(1)}% alike`;
}

// the page's own probe, which only exists in development
declare const probe: {
  // biome-ignore lint/suspicious/noExplicitAny: reaches into private playback state
  player: any;
};
