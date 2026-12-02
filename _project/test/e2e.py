# Headless smoke test: serve site/, open at 390x844, drive the game (quick game or story), collect console errors, screenshots.
# usage: python3 test/e2e.py [quick|story] [rounds] [port]
import sys, time, random, subprocess, os, json
from playwright.sync_api import sync_playwright
MODE = sys.argv[1] if len(sys.argv) > 1 else 'quick'
ROUNDS = int(sys.argv[2]) if len(sys.argv) > 2 else 2
PORT = int(sys.argv[3]) if len(sys.argv) > 3 else 8765
SITE = os.path.join(os.path.dirname(__file__), '..', 'site')
SHOTS = os.path.join(os.path.dirname(__file__), '..', 'shots')
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT)], cwd=SITE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(0.8)
errors, logs, missing = [], [], []
shot_n = [0]
def sclick(page, sel):
    try: page.click(sel, timeout=1500)
    except Exception: pass
def shot(page, name):
    shot_n[0] += 1
    page.screenshot(path=os.path.join(SHOTS, f'{MODE}_{shot_n[0]:02d}_{name}.png'))
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'])
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=1, has_touch=False)
        page = ctx.new_page()
        page.on('console', lambda m: (errors if m.type == 'error' else logs).append(f'{m.type}: {m.text}'))
        page.on('response', lambda r: missing.append(r.url.split(str(PORT))[-1]) if r.status == 404 else None)
        page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        page.goto(f'http://localhost:{PORT}/index.html' + ('?rounds=1' if MODE == 'story' else ''))
        page.wait_for_selector('#title.on', timeout=20000)
        time.sleep(1.5)
        shot(page, 'title')
        page.click('button[data-go="%s"]' % ('quick' if MODE == 'quick' else 'new'))
        seen = set(); rounds_seen = 0; t0 = time.time(); last_round = None
        while time.time() - t0 < 840:
            time.sleep(0.25)
            st = page.evaluate("""() => {
              const m = document.querySelector('#modals .modal.in');
              const sc = document.querySelector('#scene.on');
              const pn = document.querySelector('#panel');
              const t = window.__app && window.__app.tableUI.table;
              return { modal: m ? [...m.querySelectorAll('.btns button')].map(b => [b.textContent, b.disabled]) : null,
                       title: m ? (m.querySelector('h2')||{}).textContent : null,
                       scene: !!sc, panel: pn ? pn.className : '', round: t ? t.round : 0,
                       titleScreen: document.querySelector('#title.on') != null,
                       throwcard: !!document.querySelector('#throwcard.in'), react: !!document.querySelector('.rv.react'),
                       vids: document.querySelectorAll('.rv-video.ready').length };
            }""")
            if st['titleScreen'] and time.time() - t0 > 5: break
            if st['round'] != last_round:
                last_round = st['round']
                if st['round']: rounds_seen += 1
                if rounds_seen > ROUNDS:
                    break
            if st.get('throwcard') and 'throwcard' not in seen: seen.add('throwcard'); shot(page, 'throwcard')
            if st.get('react') and 'react' not in seen: seen.add('react'); time.sleep(0.6); shot(page, 'react')
            if st.get('vids'): seen.add('videos')
            if st['scene']:
                if 'scene' not in seen: seen.add('scene'); time.sleep(1.2); shot(page, 'scene')
                sclick(page, '.scene-skip'); continue
            if st['modal']:
                key = 'modal_' + str(st['title'])
                if key not in seen: seen.add(key); time.sleep(0.4); shot(page, 'modal_' + ''.join(c for c in str(st['title']) if c.isalnum())[:20])
                btns = page.query_selector_all('#modals .modal.in .btns button')
                classes = [b.get_attribute('class') or '' for b in btns]
                pick = None
                for i, (lbl, dis) in enumerate(st['modal']):
                    if not dis and ('I KNOW' in lbl or 'BACK TO' in lbl or 'GIVE HIM' in lbl or 'PAY PART' in lbl or 'I HEAR' in lbl or lbl.startswith('PAY $')): pick = i; break
                if pick is None:
                    for i, c in enumerate(classes):
                        if ' go' in c and not st['modal'][i][1]: pick = i; break
                if pick is None:
                    cards = page.query_selector_all('#modals .modal.in .itemcard')
                    cards = [c for c in cards if c.is_enabled()]
                    if cards and len(st['modal']) == 1:
                        try: cards[0].click(timeout=1500); seen.add('item_ante')
                        except Exception: pass
                        continue
                if pick is None:
                    for i, (lbl, dis) in enumerate(st['modal']):
                        if not dis and 'PAWN' not in lbl: pick = i; break
                if pick is not None:
                    try: btns[pick].click(timeout=1500)
                    except Exception: pass
                continue
            pn = st['panel']
            if 'between' in pn:
                if 'between' not in seen: seen.add('between'); shot(page, 'between')
                sclick(page, '#panel .btn.go'); continue
            if 'bet' in pn:
                if 'bet' not in seen: seen.add('bet'); shot(page, 'betting')
                r = random.random()
                sel = '#panel .btn.raise' if r < 0.3 else '#panel .btn.item' if r < 0.45 else '#panel .btn.call'
                el = page.query_selector(sel)
                try:
                    if el and el.is_enabled(): el.click(timeout=1500)
                    else: page.query_selector('#panel .btn').click(timeout=1500)
                except Exception: pass
                continue
            if 'talkback' in pn:
                if 'talk' not in seen: seen.add('talk'); shot(page, 'talkback')
                bs = page.query_selector_all('#panel .btn.talk')
                if bs:
                    try: random.choice(bs).click(timeout=1500)
                    except Exception: pass
                continue
            if 'throw' in pn:
                btn = page.query_selector('#throwBtn')
                if btn and btn.is_visible():
                    bb = btn.bounding_box()
                    x, y = bb['x'] + bb['width']/2, bb['y'] + bb['height']/2
                    page.mouse.move(x, y); page.mouse.down()
                    for k in range(14):
                        page.mouse.move(x + (12 if k % 2 else -12), y + (k % 3) * 3); time.sleep(0.06)
                    if 'throw' not in seen: seen.add('throw'); shot(page, 'shaking')
                    page.mouse.move(x + 30, y); page.mouse.up()
                    time.sleep(1.2)
                    if 'thrown' not in seen: seen.add('thrown'); shot(page, 'thrown')
                continue
            if 'between' in pn:
                if 'between' not in seen: seen.add('between'); shot(page, 'between')
                sclick(page, '#panel .btn.go'); continue
            if 'rolling' not in seen and st['round'] >= 1:
                seen.add('rolling'); shot(page, 'table')
        shot(page, 'final')
        fps = page.evaluate("() => { const a = window.__app; return a ? a.stage.quality : null }")
        print('elapsed', int(time.time()-t0), 'quality', fps, 'rounds', rounds_seen, 'seen', sorted(seen))
        b.close()
finally:
    srv.terminate()
errors = [e for e in errors if 'status of 404' not in e]
print('ERRORS', len(errors))
for e in errors[:40]: print(' ', e[:300])
import collections
print('MISSING (404)', len(missing), collections.Counter(m.split('/')[1] + '/' + (m.split('/')[2] if m.count('/')>1 else '') for m in missing).most_common(12))
warn = [l for l in logs if l.startswith('warning')]
print('WARNINGS', len(warn))
for w in warn[:10]: print(' ', w[:200])
