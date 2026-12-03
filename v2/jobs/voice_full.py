# Full voice pass: VoiceDesign reference per character (picked variant) -> Base voice clone for every line.
import os, re, json, hashlib, inspect, subprocess, traceback, torch, soundfile as sf
from huggingface_hub import HfApi, hf_hub_download
CHARS = os.environ.get("CHARS","").split(",")
PICKS = json.load(open("/tmp/picks.json"))       # {char: {"instruct":..., "ref_text":...}}
LINES = [l for l in json.load(open("/tmp/voice_lines.json")) if l["char"] in CHARS]
OUT="/tmp/voice"; os.makedirs(OUT,exist_ok=True)
from qwen_tts import Qwen3TTSModel
design = Qwen3TTSModel.from_pretrained("Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign", device_map="cuda:0", dtype=torch.bfloat16, attn_implementation="sdpa")
refs={}
for ch in CHARS:
    p=PICKS[ch]
    if p.get("files"):
        import numpy as np
        parts=[];srr=None
        for f in p["files"]:
            a,srr=sf.read(hf_hub_download("kylenb/ceelo-fi-audio","audition/"+f,repo_type="dataset"),dtype="float32")
            if a.ndim>1: a=a.mean(1)
            parts+= [a, np.zeros(int(srr*0.35),dtype="float32")]
        fn=f"/tmp/ref_{ch}.wav"; sf.write(fn,np.concatenate(parts[:-1]),srr)
    elif p.get("file"):
        fn=hf_hub_download("kylenb/ceelo-fi-audio","audition/"+p["file"],repo_type="dataset")
    else:
        w,sr=design.generate_voice_design(text=p["ref_text"],language="English",instruct=p["instruct"])
        fn=f"/tmp/ref_{ch}.wav"; sf.write(fn,w[0],sr)
    refs[ch]=(fn,p["ref_text"]); print("ref",ch,fn,flush=True)
del design; torch.cuda.empty_cache()
base = Qwen3TTSModel.from_pretrained("Qwen/Qwen3-TTS-12Hz-1.7B-Base", device_map="cuda:0", dtype=torch.bfloat16, attn_implementation="sdpa")
sig = inspect.signature(base.generate_voice_clone); print("clone sig:", sig, flush=True)
CUE=re.compile(r"\[(\w[\w ]*)\]")
def tts_text(t):
    t=CUE.sub(lambda m: {"laughs":"Ha ha!","chuckles":"Heh.","scoffs":"Psh.","sighs":"Haah...","sucks teeth":"Tch.","whistle":""}.get(m.group(1).lower(),""), t)
    t=re.sub(r"\$(\d+)", lambda m: f"{m.group(1)} dollar" + ("" if m.group(1)=="1" else "s"), t)
    return re.sub(r"\s+"," ",t).strip()
index={}
import requests
try:
    tree=requests.get("https://huggingface.co/api/datasets/kylenb/ceelo-fi-audio/tree/main/voice",timeout=30).json()
    for t in tree if isinstance(tree,list) else []:
        if t.get("path","").endswith(".json") and "index_" in t["path"]:
            ix=requests.get("https://huggingface.co/datasets/kylenb/ceelo-fi-audio/resolve/main/"+t["path"],timeout=30).json()
            for c,v in ix.items():
                if c in CHARS: index.setdefault(c,{}).update(v)
except Exception: traceback.print_exc()
print("already done:",{c:len(v) for c,v in index.items()},flush=True)
api=HfApi(); TAG="_".join(CHARS)
def push(msg):
    json.dump(index,open(f"{OUT}/index_{TAG}.json","w"),indent=0)
    api.upload_folder(folder_path=OUT,path_in_repo="voice",repo_id="kylenb/ceelo-fi-audio",repo_type="dataset",commit_message=msg)
n_new=0
for i,l in enumerate(LINES):
    if l["caption"] in index.get(l["char"],{}): continue
    ch=l["char"]; ref,rt=refs[ch]; txt=tts_text(l["text_tts"])
    if not txt: continue
    h=hashlib.sha1((ch+"|"+l["caption"]).encode()).hexdigest()[:12]
    os.makedirs(f"{OUT}/{ch}",exist_ok=True); wav=f"/tmp/{h}.wav"; mp3=f"{OUT}/{ch}/{h}.mp3"
    try:
        kw=dict(text=txt,language="English",ref_audio=ref,ref_text=rt)
        w,sr=base.generate_voice_clone(**{k:v for k,v in kw.items() if k in sig.parameters} )
        sf.write(wav,w[0],sr)
        subprocess.run(["ffmpeg","-y","-loglevel","error","-i",wav,"-af","silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,loudnorm=I=-16:TP=-1.5","-ac","1","-b:a","64k",mp3],check=True)
        index.setdefault(ch,{})[l["caption"]]=f"assets/audio/voice/{ch}/{h}.mp3"; n_new+=1
        if i%25==0: print(i,len(LINES),ch,txt[:40],flush=True)
        if n_new%50==0: push(f"voice {TAG} partial {n_new}")
    except Exception: traceback.print_exc()
push(f"voice {TAG} final")
print("UPLOADED",sum(len(v) for v in index.values()),flush=True)
