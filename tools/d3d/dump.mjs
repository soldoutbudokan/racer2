/**
 * Writes out every shader the game links, for draw.c to try on Direct3D: Chrome
 * on Windows can refuse at the first draw what every other browser takes.
 *   node tools/d3d/dump.mjs <directory> [track]     (needs `npm run dev`; GAME_URL, CHROME_EXE)
 * Then, with wine, mingw-w64, Xvfb, and libEGL.dll, libGLESv2.dll and
 * D3DCompiler_47.dll out of a Windows build of Chrome beside draw.exe:
 *   x86_64-w64-mingw32-gcc -O1 -o draw.exe tools/d3d/draw.c
 *   WINEDLLOVERRIDES="d3dcompiler_47=n" wine64 draw.exe <directory> 0 <how many>
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
const [dir, track = 'gp'] = process.argv.slice(2); mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_EXE, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 480, height: 270 } }); page.setDefaultTimeout(240000);
await page.addInitScript(() => {
  const seen = window.__programs = new Map(), GL = WebGL2RenderingContext.prototype, { shaderSource, attachShader, linkProgram } = GL;
  GL.shaderSource = function (shader, text) { shader.text = text; return shaderSource.call(this, shader, text); };
  GL.attachShader = function (program, shader) { (program.parts ??= {})[this.getShaderParameter(shader, this.SHADER_TYPE) === this.VERTEX_SHADER ? 'vs' : 'fs'] = shader.text; return attachShader.call(this, program, shader); };
  GL.linkProgram = function (program) { const { vs, fs } = program.parts; seen.set(vs + fs, { vs, fs }); return linkProgram.call(this, program); };
});
const settled = () => page.waitForFunction((id) => window.__ctx.track?.id === id && !document.querySelector('button.mode[data-mode="quick-race"]').disabled, track);
await page.goto(process.env.GAME_URL || 'http://localhost:5173/');
await page.waitForFunction(() => window.__ctx?.track && getComputedStyle(document.getElementById('loading')).opacity === '0');
await page.evaluate((id) => { if (window.__ctx.track.id !== id) document.querySelector(`.track-card[data-track="${id}"]`).click(); }, track); await settled();
for (const weather of ['dry', 'rain']) {
  await page.evaluate((w) => { const radio = document.querySelector(`input[name="weather"][value="${w}"]`); if (!radio.checked) radio.click(); }, weather); await settled();
  await page.evaluate(async () => {
    const cars = await import('/src/carModels/index.js'); await cars.loadCars?.();
    const c = window.__ctx, level = document.getElementById('graphics-quality'), press = (code) => { for (const kind of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(kind, { code })); };
    for (const mode of ['quick-race', 'two-player']) {
      document.querySelector(`button.mode[data-mode="${mode}"]`).click();
      for (const preset of mode === 'two-player' ? ['performance'] : ['performance', 'balanced', 'high']) {
        c.graphics.select(preset);
        for (let camera = 0; camera < (mode === 'two-player' ? 1 : 4); camera++) { for (let i = 0; i < 2; i++) window.__tick(1 / 60); if (mode !== 'two-player') press('KeyC'); }
      }
      press('Escape');
    }
  });
}
const programs = await page.evaluate(() => [...window.__programs.values()]);
programs.forEach(({ vs, fs }, i) => { writeFileSync(`${dir}/${i}.vs`, vs); writeFileSync(`${dir}/${i}.fs`, fs); });
console.log(`${programs.length} shaders`);
await browser.close();
