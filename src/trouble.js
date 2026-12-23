/**
 * What the player reads when the game cannot be drawn. Without it a browser
 * that refuses WebGL leaves the loading screen up for good, and a graphics
 * context lost during a race leaves a white view behind a running clock.
 */
const RESTART = 'If that does not help, close every window of the browser and open it again: after a few graphics faults it keeps 3D switched off until then.';

const TROUBLES = {
  refused: ['No 3D graphics', 'The browser would not start WebGL, which the game is drawn with. Close every window of the browser and open it again: after a few graphics faults it keeps 3D switched off until then. If it stays like this, check that graphics acceleration is on in the browser\u2019s settings.'],
  lost: ['The graphics stopped', `The browser lost its connection to the graphics card, so the game cannot go on. Reload to start again. ${RESTART}`],
  failed: ['The game did not start', `Something went wrong while it was loading. Reload to try again. ${RESTART}`],
};

/** @param {'refused' | 'lost' | 'failed'} kind */
export function showTrouble(kind) {
  const screen = document.getElementById('loading');
  if (screen.classList.contains('troubled')) return;      // the first is the cause
  const [title, detail] = TROUBLES[kind];
  document.getElementById('trouble-title').textContent = title;
  document.getElementById('trouble-detail').textContent = detail;
  document.getElementById('trouble').hidden = false;
  const reload = document.getElementById('trouble-reload');
  reload.addEventListener('click', () => location.reload());
  screen.classList.add('troubled');
  reload.focus();
}
