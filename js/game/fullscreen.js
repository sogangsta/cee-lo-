// Full screen: asked for on the first tap of the title screen, available any time from the ⛶ button in the HUD,
// and automatic when the game is installed to the home screen (manifest.json: display "fullscreen", landscape).
const root = document.documentElement;
const req = root.requestFullscreen || root.webkitRequestFullscreen;
const exit = document.exitFullscreen || document.webkitExitFullscreen;

export const fullscreenSupported = !!req;
// launched from the home screen: already full screen, no button needed. Checked once at load — later on,
// (display-mode: fullscreen) also matches plain browser full screen, which must not hide the button.
const launchedAsApp = (matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches && !document.fullscreenElement) || navigator.standalone === true;
export const installed = () => launchedAsApp;
export const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);

function lockLandscape() {
  try { const o = screen.orientation; if (o && o.lock) o.lock('landscape').catch(() => {}); } catch (_) {}
}

// must be called from a tap (browsers only allow full screen from a user gesture)
export async function enterFull() {
  if (req && !isFull()) {
    try { await req.call(root, { navigationUI: 'hide' }); } catch (_) {}
  }
  if (isFull()) lockLandscape();
}

export async function exitFull() {
  if (exit && isFull()) { try { await exit.call(document); } catch (_) {} }
}

export function toggleFull() { return isFull() ? exitFull() : enterFull(); }

export function onFullChange(fn) {
  document.addEventListener('fullscreenchange', fn);
  document.addEventListener('webkitfullscreenchange', fn);
}
