#!/usr/bin/env python3
"""DEAD MONEY asset queue. Usage:
  q.py init                      load/refresh tasks.jsonl (keeps states) + import status/*.json + seeds + files on disk
  q.py claim W [nb|kl] [N]       claim up to N ready tasks for worker W -> JSON payloads to run in Weave
  q.py started ID RUN            record the Weave prediction id
  q.py result ID URL             download + process output -> done
  q.py bad ID "note"             QC reject: one automatic re-roll (within 10% budget), else marked bad
  q.py fail ID "note"            run error: back to pending (max 2 retries)
  q.py mine W                    this worker's claimed/running tasks (resume after restart)
  q.py adopt W [N]               take over running tasks of dead workers (>20 min stale) to poll
  q.py stats                     progress summary
"""
import json, os, re, sqlite3, subprocess, sys, time, glob
ROOT = "/home/claude/ceelo"; SITE = f"{ROOT}/site/assets"; RAW = f"{ROOT}/raw/q"; MASTER = f"{ROOT}/masters"
DB = f"{ROOT}/queue/q.db"
MODELS = {"nb": ("af5a6789-c7af-4c46-9a42-70222654e55b", 11), "kl": ("85caf705-a459-48dd-96cd-953a04b4c08e", 55)}
EXT = lambda post: ".mp4" if post.startswith("video") else (".png" if post.startswith(("cut", "luma")) else ".jpg")

def db():
    c = sqlite3.connect(DB, timeout=60, isolation_level=None)
    c.execute("PRAGMA journal_mode=WAL")
    c.execute("""CREATE TABLE IF NOT EXISTS t(id TEXT PRIMARY KEY, model TEXT, prompt TEXT, aspect TEXT, refs TEXT, post TEXT, prio INT, neg TEXT,
        state TEXT DEFAULT 'pending', worker TEXT, run TEXT, url TEXT, file TEXT, retries INT DEFAULT 0, note TEXT, updated REAL)""")
    return c

def now(): return time.time()

def init():
    c = db()
    for line in open(f"{ROOT}/queue/tasks.jsonl"):
        t = json.loads(line)
        c.execute("""INSERT INTO t(id,model,prompt,aspect,refs,post,prio,neg,updated) VALUES(?,?,?,?,?,?,?,?,?)
            ON CONFLICT(id) DO UPDATE SET model=excluded.model,prompt=excluded.prompt,aspect=excluded.aspect,refs=excluded.refs,post=excluded.post,prio=excluded.prio,neg=excluded.neg""",
            (t["id"], t["model"], t["prompt"], t["aspect"], json.dumps(t["refs"]), t["post"], t["prio"], t.get("neg"), now()))
    ids = {r[0] for r in c.execute("SELECT id FROM t")}
    base = {}
    for i in ids: base.setdefault(i.split("/")[-1], []).append(i)
    def mark(tid, url=None, run=None, f=None):
        if tid not in ids:
            c.execute("INSERT OR IGNORE INTO t(id,model,prompt,aspect,refs,post,prio,state,updated) VALUES(?,?,?,?,?,?,?,?,?)", (tid, "seed", "", "", "{}", "", 0, "pending", now())); ids.add(tid)
        st, cur = c.execute("SELECT state,url FROM t WHERE id=?", (tid,)).fetchone()
        if st == "done" and cur: return
        exists = f and os.path.exists(f)
        if url and exists: c.execute("UPDATE t SET state='done',url=?,run=COALESCE(?,run),file=?,updated=? WHERE id=?", (url, run, f, now(), tid))
        elif url: c.execute("UPDATE t SET state='running',url=?,run=COALESCE(?,run),worker='import',updated=? WHERE id=? AND state!='done'", (url, run, 0, tid))
        elif run: c.execute("UPDATE t SET state='running',run=?,worker='import',updated=? WHERE id=? AND state NOT IN ('done')", (run, 0, tid))
    def fid(path):
        m = re.search(r"assets/(.+)\.(jpg|png|mp4)", path or "")
        return m.group(1) if m else None
    # seeds from the very first renders
    src = open(f"{ROOT}/site/tools/fetch_images.py").read()
    B = re.search(r'B = "([^"]+)"', src).group(1); Q = re.search(r'Q = "([^"]+)"', src).group(1)
    for name, path, sig in re.findall(r'"(\w+)":\s*\(B \+ "([^"]+)" \+ Q \+ "(\w+)"', src):
        tid = {"title": "story/title_wide", "ground": "loc/alley_floor"}.get(name, f"chars/{name}")
        f = {"story/title_wide": f"{SITE}/story/title_wide.jpg", "loc/alley_floor": f"{SITE}/loc/alley_floor.jpg"}.get(tid, f"{SITE}/{tid}.jpg")
        mark(tid, B + path + Q + sig, None, f)
    # status files from earlier agents
    for sf in glob.glob(f"{ROOT}/status/*.json"):
        try: d = json.load(open(sf))
        except Exception: continue
        hero = "exp_hero" in sf
        for k, v in d.items():
            if not isinstance(v, dict) or k.startswith("_"): continue
            pre = {p.rsplit("_", 1)[0] for p in v if p.endswith(("_url", "_run", "_file")) and p.split("_")[0] in ("neutral", "win", "lose", "throw", "grudge")}
            if pre:
                for p in pre:
                    if hero: tid = "hero/hero" if (k == "hero" or (k == "t2" and p == "neutral")) else (f"hero/{k}" if p == "neutral" else f"hero/{k}_{p}")
                    else: tid = f"chars/{k}" if p == "neutral" else f"chars/{k}_{p}"
                    f = v.get(f"{p}_file"); f = (f if f and f.startswith("/") else (f"{ROOT}/site/{f}" if f else f"{SITE}/{tid}.jpg"))
                    mark(tid, v.get(f"{p}_url"), v.get(f"{p}_run"), f.split(";")[0])
                continue
            f = (v.get("file") or "").split(";")[-1].strip()
            tid = fid(f) or (k if "/" in k and k in ids else None)
            if not tid:
                cands = base.get(k, [])
                if "anim" in sf: cands = [x for x in cands if x.startswith("anim/")] or [f"anim/{k}"]
                if "grudge" in sf: cands = [f"chars/{k}_grudge"]
                if "circle" in sf: cands = [f"circle/{k}"]
                tid = cands[0] if len(cands) == 1 else None
            if not tid: continue
            ff = f if f.startswith("/") else (f"{ROOT}/site/{f}" if f.startswith(("assets", "site")) else f"{SITE}/{tid}{EXT(c.execute('SELECT post FROM t WHERE id=?',(tid,)).fetchone()[0] or '')}")
            ff = ff.replace("/site/site/", "/site/")
            mark(tid, v.get("url"), v.get("run"), ff)
    # files already on disk with no record: count as done (url unknown)
    for (tid, post) in c.execute("SELECT id,post FROM t WHERE state='pending'").fetchall():
        f = f"{SITE}/{tid}{EXT(post or '')}"
        if os.path.exists(f): c.execute("UPDATE t SET state='done',file=?,note='on disk, url unknown',updated=? WHERE id=?", (f, now(), tid))
    stats()

def resolve(c, refs):
    out = {}
    for slot, rid in json.loads(refs).items():
        r = c.execute("SELECT state,url FROM t WHERE id=?", (rid,)).fetchone()
        if not r: continue                       # unknown ref -> just drop it
        if r[0] in ("bad", "failed"): continue   # ref failed for good -> drop it
        if r[0] == "done" and r[1]: out[slot] = r[1]; continue
        if r[0] == "done" and not r[1]: continue # on disk but url unknown -> drop
        return None                              # not ready yet
    return out

def claim(w, model=None, n=1):
    c = db(); c.execute("BEGIN IMMEDIATE")
    c.execute("UPDATE t SET state='pending',worker=NULL WHERE state='claimed' AND updated<?", (now() - 900,))
    q = "SELECT id,model,prompt,aspect,refs,neg FROM t WHERE state='pending' AND model IN ('nb','kl')" + (" AND model=?" if model else "") + " ORDER BY prio,id"
    got = []
    for tid, m, prompt, aspect, refs, neg in c.execute(q, (model,) if model else ()).fetchall():
        r = resolve(c, refs)
        if r is None: continue
        mid, cost = MODELS[m]
        if m == "nb":
            inp = {"prompt": prompt, "resolution": "2K", "aspect_ratio": aspect or "1:1"}; inp.update(r)
        else:
            if "image" not in r: continue
            inp = {"prompt": prompt, "negative_prompt": neg or "", "duration": 5}; inp.update(r)
        c.execute("UPDATE t SET state='claimed',worker=?,updated=? WHERE id=?", (w, now(), tid))
        got.append({"id": tid, "model_id": mid, "acknowledgedCost": cost, "input": inp})
        if len(got) >= n: break
    c.execute("COMMIT"); print(json.dumps(got, indent=1))

def started(tid, run):
    db().execute("UPDATE t SET state='running',run=?,updated=? WHERE id=?", (run, now(), tid)); print("ok")

def process(tid, post, url):
    os.makedirs(os.path.dirname(f"{RAW}/{tid}"), exist_ok=True)
    raw = f"{RAW}/{tid}" + (".mp4" if post.startswith("video") else ".png")
    subprocess.run(["curl", "-sfL", "-o", raw, "--", url], check=True, timeout=600)
    out = f"{SITE}/{tid}{EXT(post)}"; os.makedirs(os.path.dirname(out), exist_ok=True)
    if post.startswith("video"):
        W, H = {"video_sq": (480, 480), "video_tall": (540, 960), "video_wide": (960, 540)}[post]
        vf = f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H}"
        if tid.startswith("anim/smokey_"):  # source portrait has a white border + burned-in date stamp bottom-right
            vf = f"crop=in_w*0.82:in_w*0.82:in_w*0.02:in_w*0.02,scale={W}:{H}"
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", raw, "-vf", vf, "-an", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "30", "-preset", "veryfast", "-movflags", "+faststart", out], check=True)
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", out, "-frames:v", "1", "-q:v", "4", out[:-4] + ".jpg"], check=True)
        os.remove(raw)
        return out
    from PIL import Image, ImageOps
    im = Image.open(raw).convert("RGB")
    im = trim_border(im)
    os.makedirs(os.path.dirname(f"{MASTER}/{tid}"), exist_ok=True)
    m = im.copy(); m.thumbnail((2048, 2048)); m.save(f"{MASTER}/{tid}.jpg", "JPEG", quality=90)
    def cover(w, h): return ImageOps.fit(im, (w, h), Image.LANCZOS)
    try: os.remove(raw)
    except OSError: pass
    if post == "portrait": cover(512, 512).save(out, "JPEG", quality=82, optimize=True, progressive=True)
    elif post == "throw": cover(768, 768).save(out, "JPEG", quality=82, optimize=True, progressive=True)
    elif post == "floor": cover(1536, 1536).save(out, "JPEG", quality=86, optimize=True, progressive=True)
    elif post == "intro": cover(1080, 1920).save(out, "JPEG", quality=80, optimize=True, progressive=True)
    elif post == "intro_sq": cover(768, 768).save(out, "JPEG", quality=82, optimize=True, progressive=True)
    elif post == "wide": cover(1920, 1080).save(out, "JPEG", quality=80, optimize=True, progressive=True)
    elif post == "card": t = im.copy(); t.thumbnail((800, 1200)); t.save(out, "JPEG", quality=84, optimize=True)
    elif post == "tex": t = im.copy(); t.thumbnail((2048, 2048)); t.save(out, "JPEG", quality=86, optimize=True)
    elif post.startswith("cut"):
        from rembg import remove, new_session
        import fcntl; _lk = open(f"{ROOT}/queue/.rembg.lock", "w"); fcntl.flock(_lk, fcntl.LOCK_EX)  # one cut-out at a time
        src = im.copy(); src.thumbnail((1024, 1024))   # keep memory well under the shared limit
        rgba = remove(src, session=new_session("u2netp" if os.environ.get("Q_LIGHT") else "isnet-general-use"), alpha_matting=False)
        bb = rgba.getbbox(); rgba = rgba.crop(bb) if bb else rgba
        side = int(post[3:] or 768); rgba.thumbnail((side, side)); rgba.save(out, optimize=True)
    elif post.startswith("luma"):
        g = ImageOps.grayscale(im); a = g.point(lambda v: 0 if v < 18 else min(255, int((v - 18) * 1.6)))
        rgba = im.copy(); rgba.putalpha(a); bb = a.getbbox(); rgba = rgba.crop(bb) if bb else rgba
        rgba.thumbnail((1600 if post == "lumawide" else 1024, 1600)); rgba.save(out, optimize=True)
    return out

def trim_border(im):
    """remove a flat white/light photo border if present"""
    from PIL import ImageStat
    w, h = im.size; g = im.convert("L")
    def flat_light(box):
        s = ImageStat.Stat(g.crop(box)); return s.mean[0] > 185 and s.stddev[0] < 30
    l = t = 0; r, b = w, h; step = 1
    while l < w // 6 and flat_light((l, 0, l + step, h)): l += step
    while r > w - w // 6 and flat_light((r - step, 0, r, h)): r -= step
    while t < h // 6 and flat_light((0, t, w, t + step)): t += step
    while b > h - h // 6 and flat_light((0, b - step, w, b)): b -= step
    return im.crop((l, t, r, b)) if (l or t or r < w or b < h) else im

def result(tid, url):
    c = db(); post = c.execute("SELECT post FROM t WHERE id=?", (tid,)).fetchone()[0]
    c.execute("UPDATE t SET url=?,state='running',updated=? WHERE id=?", (url, now(), tid))
    try:
        f = process(tid, post, url)
        c.execute("UPDATE t SET state='done',file=?,updated=? WHERE id=?", (f, now(), tid)); print(json.dumps({"ok": True, "file": f}))
    except Exception as e:
        c.execute("UPDATE t SET note=?,updated=? WHERE id=?", (f"process error: {e}", now(), tid)); print(json.dumps({"ok": False, "error": str(e)})); sys.exit(1)

def bad(tid, note):
    c = db(); total = c.execute("SELECT COUNT(*) FROM t WHERE model IN ('nb','kl')").fetchone()[0]
    rer = c.execute("SELECT COALESCE(SUM(retries),0) FROM t").fetchone()[0]
    r = c.execute("SELECT retries FROM t WHERE id=?", (tid,)).fetchone()[0]
    if r < 1 and rer < total * 0.10:
        c.execute("UPDATE t SET state='pending',retries=retries+1,run=NULL,url=NULL,worker=NULL,note=?,updated=? WHERE id=?", (f"reroll: {note}", now(), tid)); print("requeued for one re-roll")
    else:
        c.execute("UPDATE t SET state='bad',note=?,updated=? WHERE id=?", (note, now(), tid)); print("marked bad (kept file)")

def fail(tid, note):
    c = db(); r = c.execute("SELECT retries FROM t WHERE id=?", (tid,)).fetchone()[0]
    st = "pending" if r < 2 else "failed"
    c.execute("UPDATE t SET state=?,retries=retries+1,run=NULL,worker=NULL,note=?,updated=? WHERE id=?", (st, note, now(), tid)); print(st)

def stuck(tid, url=None):
    db().execute("UPDATE t SET state='stuck',url=COALESCE(?,url),worker=NULL,note='output only on s3-alpha-sig (blocked); retry download later',updated=? WHERE id=?", (url, now(), tid)); print("parked as stuck")

def mine(w):
    rows = db().execute("SELECT id,state,run,url FROM t WHERE worker=? AND state IN ('claimed','running')", (w,)).fetchall()
    print(json.dumps([dict(zip(["id", "state", "run", "url"], r)) for r in rows], indent=1))

def adopt(w, n=10):
    c = db(); c.execute("BEGIN IMMEDIATE")
    rows = c.execute("SELECT id,run,url FROM t WHERE state='running' AND updated<? ORDER BY updated LIMIT ?", (now() - 1200, n)).fetchall()
    for r in rows: c.execute("UPDATE t SET worker=?,updated=? WHERE id=?", (w, now(), r[0]))
    c.execute("COMMIT"); print(json.dumps([dict(zip(["id", "run", "url"], r)) for r in rows], indent=1))

def stats():
    c = db()
    for m in ("nb", "kl"):
        rows = dict(c.execute("SELECT state,COUNT(*) FROM t WHERE model=? GROUP BY state", (m,)).fetchall())
        print(m, rows)

if __name__ == "__main__":
    a = sys.argv[1:]
    {"init": lambda: init(), "claim": lambda: claim(a[1], a[2] if len(a) > 2 and a[2] in MODELS else None, int(a[3]) if len(a) > 3 else 1),
     "started": lambda: started(a[1], a[2]), "result": lambda: result(a[1], a[2]), "bad": lambda: bad(a[1], a[2]), "fail": lambda: fail(a[1], a[2]),
     "mine": lambda: mine(a[1]), "stuck": lambda: stuck(a[1], a[2] if len(a) > 2 else None), "adopt": lambda: adopt(a[1], int(a[2]) if len(a) > 2 else 10), "stats": lambda: stats()}[a[0]]()
