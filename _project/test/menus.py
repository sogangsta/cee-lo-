# Title -> settings -> back; how to play; quick game -> pause menu -> quit to title. Screenshots + console errors.
import sys, time, subprocess, os
from playwright.sync_api import sync_playwright
PORT = 8792
SITE = os.path.join(os.path.dirname(__file__), '..', 'site'); SHOTS = os.path.join(os.path.dirname(__file__), '..', 'shots')
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT)], cwd=SITE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8); errors = []
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        page = b.new_page(viewport={'width': 390, 'height': 844})
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        page.goto(f'http://localhost:{PORT}/index.html'); page.wait_for_selector('#title.on', timeout=20000); time.sleep(0.5)
        page.click('button[data-go="settings"]'); time.sleep(0.8)
        page.screenshot(path=os.path.join(SHOTS, 'menu_settings.png'))
        print('settings modal:', page.inner_text('#modals .modal.in h2') if page.query_selector('#modals .modal.in h2') else None)
        btns = page.query_selector_all('#modals .modal.in .btns button'); print('settings buttons', [x.inner_text() for x in btns])
        btns[-1].click(); time.sleep(0.6)
        page.click('button[data-go="how"]'); time.sleep(0.8)
        page.screenshot(path=os.path.join(SHOTS, 'menu_how.png'))
        print('how btn box:', page.evaluate("() => { const b = document.querySelector('#modals .modal.in .btns button'); const r = b.getBoundingClientRect(); return [r.top, r.bottom, innerHeight, getComputedStyle(document.querySelector('#modals .modal.in .card')).overflowY]; }"))
        print('how:', page.inner_text('#modals .modal.in h2') if page.query_selector('#modals .modal.in h2') else page.query_selector('#scene.on') is not None)
        try: page.click('#modals .modal.in .btns button', timeout=3000)
        except Exception as ex: print('GOTIT click failed:', str(ex).split('Call log')[1][:600] if 'Call log' in str(ex) else str(ex)[:300])
        for _ in range(12):
            if page.query_selector('#title.on') and not page.query_selector('#modals .modal.in') and not page.query_selector('#scene.on'): break
            try: page.click('#modals .modal.in .btns button >> nth=-1', timeout=600)
            except Exception:
                try: page.click('.scene-skip', timeout=600)
                except Exception: pass
            time.sleep(0.4)
        print("title state:", page.evaluate("() => [document.querySelector('#modals').innerText.slice(0,200), document.querySelector('#title').className, getComputedStyle(document.querySelector('button[data-go=quick]')).display, document.querySelectorAll('#modals .modal').length]"))
        page.click('button[data-go="quick"]', force=True); time.sleep(1)
        for _ in range(40):
            if page.query_selector('#hud:not(.off)') and not page.query_selector('#scene.on'): break
            try: page.click('.scene-skip', timeout=500)
            except Exception: pass
            try: page.click('#modals .modal.in .btns button.go', timeout=300)
            except Exception: pass
            time.sleep(0.3)
        time.sleep(1); page.click('#menuBtn'); time.sleep(0.6)
        page.screenshot(path=os.path.join(SHOTS, 'menu_pause.png'))
        btns = page.query_selector_all('#modals .modal.in .btns button'); print('pause buttons', [x.inner_text() for x in btns])
        b.close()
finally:
    srv.terminate()
print('ERRORS', len(errors), errors[:5])
