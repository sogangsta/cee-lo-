# Mobile emulation: touch hold on the throw button + synthetic devicemotion shakes + tilt; checks vibrate calls, energy, cocked handling.
import sys, time, subprocess, os, math
from playwright.sync_api import sync_playwright
PORT = 8791
SITE = os.path.join(os.path.dirname(__file__), '..', 'site')
SHOTS = os.path.join(os.path.dirname(__file__), '..', 'shots')
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT)], cwd=SITE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8)
errors = []
def tryclick(page, sel):
    try: page.click(sel, timeout=800); return True
    except Exception: return False
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'])
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=2)
        page = ctx.new_page()
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        page.add_init_script("window.__vib = []; navigator.vibrate = (p) => { window.__vib.push(p); return true; };")
        page.goto(f'http://localhost:{PORT}/index.html')
        page.wait_for_selector('#title.on', timeout=20000); time.sleep(0.5)
        page.tap('button[data-go="quick"]')
        throws = 0; t0 = time.time()
        while time.time() - t0 < 240 and throws < 2:
            time.sleep(0.25)
            if page.query_selector('#scene.on'): tryclick(page, '.scene-skip'); continue
            if page.query_selector('#modals .modal.in'):
                tryclick(page, '#modals .modal.in .btns button.go') or tryclick(page, '#modals .modal.in .btns button'); continue
            cls = page.get_attribute('#panel', 'class') or ''
            if 'bet' in cls: tryclick(page, '#panel .btn.call'); continue
            if 'talkback' in cls: tryclick(page, '#panel .btn.ghost'); continue
            if 'between' in cls: tryclick(page, '#panel .btn.go'); continue
            if 'throw' in cls and page.is_visible('#throwBtn'):
                page.evaluate("window.__vib.length = 0")
                page.dispatch_event('#throwBtn', 'pointerdown', {'pointerId': 7, 'pointerType': 'touch', 'isPrimary': True, 'bubbles': True})
                # tilt right a bit, then shake: 2.5 Hz-ish peaks of +-30 m/s2
                page.evaluate("""() => new Promise((res) => {
                  let k = 0;
                  const ori = (g) => window.dispatchEvent(Object.assign(new Event('deviceorientation'), { alpha: 0, beta: 40, gamma: g }));
                  ori(0);
                  const id = setInterval(() => {
                    const ph = Math.sin(k * 0.9) * 30;
                    const e = new Event('devicemotion');
                    Object.defineProperty(e, 'acceleration', { value: { x: ph, y: ph * 0.4, z: 0 } });
                    Object.defineProperty(e, 'accelerationIncludingGravity', { value: { x: ph, y: 9.8, z: 0 } });
                    window.dispatchEvent(e); ori(Math.min(15, k * 0.4));
                    if (++k > 60) { clearInterval(id); res(); }
                  }, 16);
                })""")
                st = page.evaluate("() => ({ e: __app.shake.energy, holding: __app.shake.holding, live: __app.shake.motionLive, aim: __app.currentAim(), hands: document.querySelector('#hands').className, vib: __vib.length })")
                if throws == 0: page.screenshot(path=os.path.join(SHOTS, 'mobile_shaking.png'))
                page.dispatch_event('#throwBtn', 'pointerup', {'pointerId': 7, 'pointerType': 'touch', 'isPrimary': True, 'bubbles': True})
                time.sleep(2.5)
                st2 = page.evaluate("() => ({ vib: __vib.length, sample: __vib.slice(-4) })")
                print('throw', throws, 'held:', st, 'after:', st2)
                if throws == 0: page.screenshot(path=os.path.join(SHOTS, 'mobile_landed.png'))
                throws += 1
        b.close()
finally:
    srv.terminate()
print('ERRORS', len(errors), errors[:5])
