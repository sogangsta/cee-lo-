# Story collection PAY path: load a save sitting at the Deuce collection with enough cash, pay, and reach chapter 2.
import sys, time, subprocess, os, json
from playwright.sync_api import sync_playwright
PORT = 8790
SITE = os.path.join(os.path.dirname(__file__), '..', 'site')
SHOTS = os.path.join(os.path.dirname(__file__), '..', 'shots')
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT)], cwd=SITE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8)
errors = []
save = {"mode": "story", "v": 1, "beat": 6, "diff": "normal", "hardcore": False, "cash": 900, "items": ["watch", "chain"],
        "debts": {"deuce": 500, "rook": 1000, "lau": 2500, "pops": 5000}, "strikes": {}, "flags": {"tutorialSeen": True}, "pawned": [],
        "grudges": {}, "rep": 0, "nights": 2, "stats": {"won": 0, "lost": 0, "headcracks": 0, "trips": 0, "biggestPot": 0, "raids": 0}}
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        page = b.new_page(viewport={'width': 390, 'height': 844})
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        page.add_init_script("localStorage.setItem('deadmoney.save.v1', %s)" % json.dumps(json.dumps(save)))
        page.goto(f'http://localhost:{PORT}/index.html')
        page.wait_for_selector('#title.on', timeout=20000); time.sleep(0.8)
        page.click('#t-continue')
        page.wait_for_selector('#modals .modal.in h2', timeout=20000)
        print('modal:', page.inner_text('#modals .modal.in h2'))
        page.click('#modals .modal.in .btns button:has-text("PAY $500")')
        t0 = time.time(); seen = []
        while time.time() - t0 < 60:
            time.sleep(0.3)
            if page.query_selector('#scene.on .scene-chapter'):
                seen.append(page.inner_text('#scene.on .scene-chapter')); break
            if page.query_selector('#scene.on'):
                try: page.click('#scene .scene-skip', timeout=800)
                except Exception: pass
        page.screenshot(path=os.path.join(SHOTS, 'pay_chapter2.png'))
        st = page.evaluate("() => JSON.parse(localStorage.getItem('deadmoney.save.v1'))")
        print('next chapter:', seen, 'cash', st['cash'], 'debts', st['debts'], 'beat', st['beat'])
        b.close()
finally:
    srv.terminate()
print('ERRORS', len(errors), errors[:5])
