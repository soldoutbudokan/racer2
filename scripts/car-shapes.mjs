// Compare the road-car shapes in identical paint, lighting and camera views.
// Start Vite first. The contact sheet joins the other CI visual artifacts.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const out = process.env.QA_DIR || 'qa';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_EXE || chromium.executablePath(),
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1600 } });
  page.setDefaultTimeout(120000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(process.env.GAME_URL || 'http://localhost:5173/');
  await page.waitForFunction(() => window.__ctx?.selectedCar, null, { timeout: 120000 });
  const reviewedCars = await page.evaluate(async () => {
    const THREE = window.__THREE;
    const { buildVisualCar, ARCHETYPE_KEYS, showroomStance, loadCars } = await import('/src/carModels/index.js'); await loadCars?.();
    const { CAR_CHOICES } = await import('/src/carSelection.js');
    const { WHEEL_RADIUS } = await import('/src/stance.js');
    const { renderer, scene: gameScene } = window.__ctx;
    renderer.setPixelRatio(1);
    renderer.setSize(640, 360, false);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x101a20);
    scene.environment = gameScene.environment;
    scene.add(new THREE.HemisphereLight(0xdbeaff, 0x1c2a30, 1.1));
    const key = new THREE.DirectionalLight(0xfff0dc, 2.4);
    key.position.set(4, 7, 5); scene.add(key);
    const rim = new THREE.DirectionalLight(0x9fd4ff, 1.6);
    rim.position.set(-5, 3.5, -5); scene.add(rim);
    const camera = new THREE.OrthographicCamera(-3.2, 3.2, 1.8, -1.8, 0.1, 40);
    const sheet = document.createElement('div');
    sheet.id = 'car-shape-review';
    sheet.style.cssText = 'position:absolute;inset:0 auto auto 0;z-index:1000;width:1280px;display:grid;grid-template-columns:1fr 1fr;background:#101a20;color:#eef3f1;font:16px system-ui';
    document.body.appendChild(sheet);
    const silhouette = new THREE.MeshBasicMaterial({ color: 0xd9e1e6 });
    const views = [['Silhouette', [9, 1.0, 0]], ['Side', [9, 1.0, 0]], ['Front quarter', [6, 2.8, 7]], ['Rear quarter', [6, 2.8, -7]]];
    // Use the page's registry, not the current checkout's new ids: CI also
    // runs this harness against the base revision, which has only four models.
    const ids = [...CAR_CHOICES.map(choice => choice.id), ...ARCHETYPE_KEYS]
      .filter((id, index, all) => ARCHETYPE_KEYS.includes(id) && all.indexOf(id) === index);
    const labels = ids.map(id => (CAR_CHOICES.find(choice => choice.id === id)?.name || id.replaceAll('-', ' ')).toUpperCase());
    // Older revisions export no showroomStance; CI also runs this harness
    // against the base revision, so fall back to the shared stance there.
    const stances = ids.map(id => showroomStance?.(id)
      ?? { chassisHeight: 0.677, hubLocalY: -0.317, halfWheelbase: 1.45, halfTrack: 0.86 });
    const cars = ids.map((id, i) => buildVisualCar(id, 0x71828b, { hubLocalY: stances[i].hubLocalY }));
    for (const [label, position] of views) {
      scene.overrideMaterial = label === 'Silhouette' ? silhouette : null;
      for (const [index, car] of cars.entries()) {
        car.shadow.visible = label !== 'Silhouette';
        const stance = stances[index];
        car.root.position.y = stance.chassisHeight;
        car.shadow.position.y = -stance.chassisHeight + 0.012;
        scene.add(car.root, ...car.wheels);
        car.wheels.forEach((wheel, i) => wheel.position.set((i % 2 ? -1 : 1) * ((stance.halfTrack ?? 0.86) + 0.02), WHEEL_RADIUS,
          i < 2 ? stance.halfWheelbase : -stance.halfWheelbase));
        camera.position.set(...position);
        camera.lookAt(0, 0.85, 0);
        renderer.render(scene, camera);
        const cell = document.createElement('div');
        const title = document.createElement('div');
        title.textContent = `${labels[index]} · ${label} · ${label === 'Silhouette' ? 'Outline only' : 'Same paint'}`;
        title.style.cssText = 'padding:12px 20px 0';
        const canvas = document.createElement('canvas');
        canvas.width = 640; canvas.height = 360;
        canvas.getContext('2d').drawImage(renderer.domElement, 0, 0);
        cell.append(title, canvas); sheet.appendChild(cell);
        scene.remove(car.root, ...car.wheels);
      }
    }
    cars.forEach(car => car.dispose());
    silhouette.dispose();
    return ids;
  });
  await page.locator('#car-shape-review').screenshot({ path: `${out}/car-shapes-same-paint.png` });
  assert.deepEqual(errors, [], 'shape comparison renders without browser errors');
  console.log(`PASS: all ${reviewedCars.length} cars rendered in identical paint from side, front and rear (${reviewedCars.join(', ')})`);
} finally {
  await browser.close();
}
