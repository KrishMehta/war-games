// node scripts/measure.mjs [--desktop|--phone] [--match|--resson] [--seconds 14]
// Set URL to an exact game URL to measure a deployment instead of the current dist.
import assert from 'node:assert/strict';
import { accessSync, mkdirSync, writeFileSync } from 'node:fs';
import { arch, cpus, platform, release, totalmem } from 'node:os';
import { parseArgs } from 'node:util';

import { browserGame } from './browser.mjs';
import { touchControls } from './controls.mjs';

const { values } = parseArgs({
  options: {
    desktop: { type: 'boolean' }, phone: { type: 'boolean' },
    match: { type: 'boolean' }, resson: { type: 'boolean' },
    seconds: { type: 'string', default: '14' }
  }
});
const seconds = Number(values.seconds);
assert.ok(seconds >= 1 && seconds <= 16, 'Choose 1 to 16 seconds to stay within the live battle.');
const url = process.env.URL || undefined;
if (!url) accessSync('dist/war-games.html');
const started = new Date().toISOString();
const out = '.work/perf/' + started.replace(/[:.]/g, '-');
mkdirSync(out, { recursive: true });
console.log('Writing', out);

const profiles = [
  { device: 'desktop', width: 1440, height: 900, scale: 1, goal: 60 },
  { device: 'phone', width: 844, height: 390, scale: 2, goal: 30 }
];
const modes = ['match', 'resson'];
const results = [];
const processors = cpus();
const host = {
  os: platform(), release: release(), arch: arch(), node: process.version,
  cpu: processors[0]?.model, cores: processors.length, memoryGiB: totalmem() / 2 ** 30
};
const arrivalMs = 2000;
const write = (name, data) => writeFileSync(out + '/' + name + '.json', JSON.stringify(data, null, 2) + '\n');
const rounded = x => +x.toFixed(3);

// One passive rAF observer. Sampling and the warm-up share a continuous
// timeline. No clock control, screenshots, layout reads or Playwright polling.
async function observe(page, duration, mode) {
  return page.evaluate(({ duration, mode }) => new Promise((resolve, reject) => {
    const canvas = document.querySelector('#vista');
    const hud = document.querySelector('#hud');
    const stamps = [], resolution = [];
    let width, height;
    const timeout = setTimeout(() => reject(Error('No animation frames received')), duration + 10000);
    const frame = now => {
      if (document.hidden || (mode && (document.body.dataset.screen !== 'flight' || hud?.dataset.mode !== mode))) {
        clearTimeout(timeout);
        return reject(Error('Sampling interrupted on ' + document.body.dataset.screen));
      }
      stamps.push(now);
      const ms = now - stamps[0];
      if (canvas && (width !== canvas.width || height !== canvas.height)) {
        width = canvas.width;
        height = canvas.height;
        resolution.push({ atMs: +ms.toFixed(2), width, height });
      }
      if (ms < duration) return requestAnimationFrame(frame);
      clearTimeout(timeout);
      resolve({ stamps, resolution });
    };
    requestAnimationFrame(frame);
  }), { duration, mode });
}

function intervals(stamps) {
  return stamps.slice(1).map((stamp, i) => rounded(stamp - stamps[i]));
}

function summary(times, refreshMs, goal) {
  assert.ok(times.length > 0, 'No frame intervals');
  const sorted = [...times].sort((a, b) => a - b);
  const percentile = p => sorted[Math.ceil(p * sorted.length) - 1];
  const duration = times.reduce((sum, ms) => sum + ms, 0);
  // rAF measures callback cadence. Missed refreshes are estimates, since
  // the browser cannot tell us when an individual frame reached the panel.
  const missed = period => times.reduce((n, ms) => n + Math.max(0, Math.round(ms / period) - 1), 0);
  return {
    frames: times.length, durationMs: rounded(duration), effectiveFps: rounded(1000 * times.length / duration),
    medianMs: percentile(.5), p95Ms: percentile(.95), p99Ms: percentile(.99), maxMs: sorted.at(-1),
    estimatedDroppedFrames: missed(refreshMs), missedTargetFrames: missed(1000 / goal),
    over50ms: times.filter(ms => ms > 50).length
  };
}

async function measure(profile, mode) {
  const { device, width, height, scale, goal } = profile;
  const phone = device === 'phone';
  const game = await browserGame({ tutorials: false, url, width, height, scale, phone, controlled: false, out });
  const { browser, page, ctx, requests, errors, click, target } = game;
  const failed = [];
  page.on('requestfailed', r => failed.push({ path: new URL(r.url()).pathname, error: r.failure()?.errorText }));
  try {
    // Estimate this Chrome session's refresh cadence on the empty tab.
    const idle = intervals((await observe(page, 650)).stamps);
    const refreshMs = [...idle].sort((a, b) => a - b)[Math.floor(idle.length / 2)];
    assert.ok(refreshMs > 0 && Number.isFinite(refreshMs));
    if (mode === 'resson') {
      const save = { checkpoint: 'choice', lesson: true, victory: true, arrived: true };
      const localStorage = [{ name: 'war-games.v1', value: JSON.stringify(save) }];
      await ctx.setStorageState({ cookies: [], origins: [{ origin: new URL(target).origin, localStorage }] });
    }
    await game.go();
    const environment = await page.evaluate(() => {
      const gl = document.querySelector('#vista').getContext('webgl2');
      const debug = gl.getExtension('WEBGL_debug_renderer_info');
      return {
        gpu: gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
        webgl: gl.getParameter(gl.VERSION), viewport: [innerWidth, innerHeight], dpr: devicePixelRatio,
        touch: matchMedia('(pointer:coarse)').matches, entry: document.querySelector('script[type="module"]').src
      };
    });
    assert.deepEqual(environment.viewport, [width, height]);
    assert.equal(environment.dpr, scale);
    assert.equal(environment.touch, phone);
    const touch = phone && await touchControls(page);
    for (const action of mode === 'resson' ? ['continue', 'defend', 'resson'] : ['brief', 'launch']) {
      await click(action);
    }
    await page.locator('body[data-screen="flight"] #hud[data-mode="' + mode + '"]').waitFor({ timeout: 30000 });
    if (touch) await touch.down('follow');
    else await page.keyboard.down('g');

    const { stamps, resolution } = await observe(page, arrivalMs + seconds * 1000, mode);
    if (touch) await touch.up('follow');
    else await page.keyboard.up('g');
    const area = await page.locator('#area').textContent();
    if (mode === 'resson') assert.match(area, /4 venin/);
    const all = intervals(stamps);
    const split = stamps.findIndex(t => t - stamps[0] >= arrivalMs);
    const arrival = summary(all.slice(0, split), refreshMs, goal);
    const sustained = summary(all.slice(split), refreshMs, goal);
    for (const r of requests) if (r.status() >= 400) failed.push({ path: new URL(r.url()).pathname, status: r.status() });
    const result = {
      device, mode, target, goal, area, chrome: browser.version(), ...environment, resolution, refreshMs,
      arrival, sustained, entireFlight: summary(all, refreshMs, goal), errors: errors.length, failedRequests: failed.length
    };
    write(device + '-' + mode, { ...result, host, idleMs: idle, intervalsMs: all, errorMessages: errors, failed });
    if (errors.length || failed.length) process.exitCode = 1;
    return result;
  } finally {
    await game.close();
  }
}

// Each case runs on its own, with a fresh cache, default adaptive quality and
// the normal soundtrack. Keep the result of a completed case if a later one fails.
for (const profile of profiles) {
  if ((values.desktop || values.phone) && !values[profile.device]) continue;
  for (const mode of modes) {
    if ((values.match || values.resson) && !values[mode]) continue;
    console.log(profile.device, mode);
    const run = await measure(profile, mode);
    results.push(run);
    write('summary', { started, host, arrivalMs, seconds, results });
    const s = run.sustained, canvas = run.resolution.at(-1);
    console.log(`Arrival ${run.arrival.effectiveFps} fps, max ${run.arrival.maxMs} ms. ` +
      `Sustained ${s.effectiveFps} fps, ${s.medianMs}/${s.p95Ms}/${s.p99Ms} ms median/p95/p99, ` +
      `${s.estimatedDroppedFrames} estimated drops, ${canvas.width}x${canvas.height}, ` +
      `${run.errors} errors, ${run.failedRequests} failed requests`);
    assert.equal(new URL(run.entry).pathname, new URL(results[0].entry).pathname, 'The build changed between runs.');
  }
}
