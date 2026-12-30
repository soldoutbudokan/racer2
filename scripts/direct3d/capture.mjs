// Saves every different shader program a circuit links, for check.c to compile.
//   node scripts/direct3d/capture.mjs out.bin <circuit>[:quality[:weather]] …
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const [, , out, ...combos] = process.argv;
const executablePath = process.env.CHROME_EXE || '/opt/pw-browsers/chromium';
const url = process.env.URL || 'http://localhost:5173/';
const seen = new Map();
for (const combo of combos) {
  const [id, quality = 'high', weather = 'dry'] = combo.split(':');
  const browser = await chromium.launch({ executablePath,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 200, height: 112 } });
  page.setDefaultTimeout(300000);
  await page.addInitScript(([q, w]) => {
    localStorage.setItem('racer2.graphics', q);
    localStorage.setItem('racer2.weather', w);
    const source = new WeakMap(), stages = new WeakMap(), gl = WebGL2RenderingContext.prototype;
    const { shaderSource, attachShader, linkProgram } = gl;
    window.__programs = [];
    gl.shaderSource = function (s, text) { source.set(s, text); return shaderSource.call(this, s, text); };
    gl.attachShader = function (p, s) {
      stages.set(p, [...(stages.get(p) || []), source.get(s)]);
      return attachShader.call(this, p, s);
    };
    gl.linkProgram = function (p) {
      const all = stages.get(p), vertex = all.find((t) => /gl_Position/.test(t));
      window.__programs.push([vertex, all.find((t) => t !== vertex)]);
      return linkProgram.call(this, p);
    };
  }, [quality, weather]);
  await page.goto(url);
  await page.waitForFunction(() => window.__ctx?.track);
  await page.evaluate((id) => { if (window.__ctx.track.id !== id) window.__rebuildTrackById(id); }, id);
  // One look from above and two from the road, so everything gets drawn.
  for (const at of [0, 0.3, 0.7]) await page.evaluate((at) => {
    const c = window.__ctx, { frames } = c.track, { pos, tan } = frames[Math.floor(at * frames.length)];
    c.renderGarage = () => {};
    c.camera.position.set(pos.x, at ? 2.2 : 40, pos.z);
    c.camera.lookAt(pos.x + tan.x * 30, 1.5, pos.z + tan.z * 30);
    c.camera.updateMatrixWorld();
    c.updateShadowTarget?.({ x: pos.x, y: 0, z: pos.z });
    c.composer.render();
  }, at);
  for (const pair of await page.evaluate(() => window.__programs)) seen.set(pair.join('\0'), pair);
  console.log(combo, seen.size, 'different programs so far');
  await browser.close();
}
const parts = [];
for (const pair of seen.values()) for (const text of pair) {
  const body = Buffer.from(text), size = Buffer.alloc(4);
  size.writeInt32LE(body.length);
  parts.push(size, body);
}
fs.writeFileSync(out, Buffer.concat(parts));
