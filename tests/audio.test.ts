import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { clips, decoderLead } from '../src/audio/clips';
import { downstroke, durations, placement, score, windAt } from '../src/audio/motion';

test('every score and effect has a complete 32 kHz MP3 and non-overlapping cues', () => {
  assert.equal(score.title, score.flight);
  assert.notEqual(score.battle, score.night);
  for (const [track, seconds] of Object.entries(durations)) {
    const mp3 = readFileSync('src/audio/' + track + '.mp3');
    const start = mp3.indexOf(Buffer.from([0xff, 0xfb]));
    assert.ok(start >= 0);
    assert.equal((mp3[start + 2] >> 2) & 3, 2, track);
    const mono = mp3[start + 3] >> 6 === 3;
    assert.equal(mono, track === 'field');
    // The first MPEG-1 frame records the stream's size and sample count.
    const info = start + (mono ? 21 : 36);
    assert.match(mp3.toString('ascii', info, info + 4), /^(Xing|Info)$/);
    assert.equal(mp3.readUInt32BE(info + 12), mp3.length - start, track);
    const duration = (mp3.readUInt32BE(info + 8) * 1152) / 32000;
    assert.ok(Math.abs(duration - seconds) < 0.1, track);
  }
  let end = 0;
  for (const [name, [at, seconds]] of Object.entries(clips)) {
    assert.ok(at - end >= 0.06 && seconds > 0, name);
    end = at + seconds;
  }
  assert.ok(end <= durations.field);
});

test('the pressure peak follows one downstroke per beat across wrapped phases', () => {
  const circle = 2 * Math.PI;
  for (const steps of [12, 20, 43, 60, 144]) {
    let beats = 0;
    for (let i = 0; i < steps * 3; i++) {
      const phase = (circle * i) / steps;
      if (downstroke(phase % circle, (phase + circle / steps) % circle)) beats++;
    }
    assert.equal(beats, 3);
  }
  assert.equal(downstroke(2.1, 2), false);
  assert.equal(downstroke(1.9, 1.9), false);
});

test('distance softens calls and removes treble, airspeed and bank affect wind', () => {
  const near = placement(1.3, 0),
    far = placement(-1.6, 200);
  assert.equal(near.pan, 1);
  assert.equal(far.pan, -1);
  assert.ok(near.level > far.level && near.cutoff > far.cutoff);
  const frame = { mood: 'flight' as const, airborne: true, speed: 24, bank: 1 };
  const cruise = windAt(frame);
  const dive = windAt({ ...frame, speed: 57, bank: -1 });
  assert.ok(dive.rate > cruise.rate && dive.gain > cruise.gain);
  assert.equal(dive.pan, -cruise.pan);
  assert.ok(windAt({ ...frame, airborne: false }).pan === 0);
});

test('padding on a decoded sound sprite does not delay every subsequent action', () => {
  for (const rate of [24000, 32000]) {
    const pcm = new Float32Array(rate / 5);
    assert.equal(decoderLead(pcm, rate), 0);
    pcm[Math.round(rate * 0.1395)] = -0.017;
    assert.ok(Math.abs(decoderLead(pcm, rate) - 0.018) < 1 / rate);
    pcm[Math.round(rate * 0.1215)] = 0.018;
    assert.ok(decoderLead(pcm, rate) < 1 / rate);
  }
});

// Optional because the Vercel build host has no browser or audio device.
if (process.env.WAR_AUDIO_BROWSER === '1') {
  test('Web Audio waits for input, recovers short downloads and silences the valley', async t => {
    const { chromium } = await import('playwright');
    const { createServer } = await import('vite');
    const server = await createServer({
      configFile: false,
      cacheDir: '.work/audio-test',
      server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
      optimizeDeps: { noDiscovery: true }
    });
    await server.listen();
    t.after(() => server.close());
    const browser = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=user-gesture-required'] });
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
    const errors: string[] = [],
      requests: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', r => {
      if (r.url().endsWith('.mp3')) requests.push(new URL(r.url()).pathname.split('/').pop()!);
    });
    await page.route('**/field.mp3', route => route.abort(), { times: 1 });
    await page.route(
      '**/pursuit.mp3',
      async route => {
        const response = await route.fetch();
        await route.fulfill({ body: (await response.body()).subarray(0, 80000), contentType: 'audio/mpeg' });
      },
      { times: 1 }
    );
    await page.route('**/mixer', route =>
      route.fulfill({
        contentType: 'text/html',
        body: `<button>Enable sound</button><script type="module">
        import { Soundscape } from '/src/audio/index.ts';
        const sound = new Soundscape();
        sound.setVolumes({ muted: true });
        const frame = { mood: 'title' };
        const update = () => { sound.update(1 / 60, { ...frame }); requestAnimationFrame(update); };
        update();
        document.querySelector('button').onclick = () => {
          sound.unlock();
          if (!sound.ctx) return;
          const meter = sound.ctx.createAnalyser();
          sound.bus.master.connect(meter);
          const samples = new Float32Array(meter.fftSize);
          window.rms = () => {
            meter.getFloatTimeDomainData(samples);
            return Math.sqrt(samples.reduce((sum, x) => sum + x*x, 0) / samples.length);
          };
        };
        window.lab = { sound, frame };
      </script>`
      })
    );
    await page.goto(server.resolvedUrls!.local[0] + 'mixer');
    await page.waitForFunction('window.lab');
    await page.tap('button');
    assert.deepEqual(requests, []);
    await page.evaluate(
      "document.addEventListener('click', () => lab.sound.setVolumes({muted:false}), {capture:true, once:true})"
    );
    await page.tap('button');
    await page.waitForFunction('lab.sound.buffers.size === 3 && rms() > 0.002');
    assert.equal(requests.filter(name => name === 'field.mp3').length, 2);
    await page.evaluate("Object.assign(lab.frame, {mood:'battle', airborne:true, speed:40})");
    await page.waitForFunction("lab.sound.theme?.track === 'pursuit' && rms() > 0.002");
    assert.equal(requests.filter(name => name === 'pursuit.mp3').length, 2);
    await page.evaluate('lab.sound.setVolumes({effects:0}); lab.frame.stopped = true');
    await page.waitForTimeout(550);
    assert.ok(await page.evaluate('rms() < 0.0001'));
    await page.evaluate("Object.assign(lab.frame, {stopped:false, mood:'night'})");
    await page.waitForFunction("lab.sound.theme?.track === 'vigil' && rms() > 0.002");
    await page.evaluate('lab.frame.paused = true');
    await page.waitForTimeout(550);
    assert.ok(await page.evaluate('rms() < 0.0001'));
    await page.evaluate('lab.sound.dispose()');
    assert.deepEqual(errors, []);
  });
}
