import os, json, traceback, numpy as np, torch, soundfile as sf, librosa
from huggingface_hub import HfApi
OUT="/tmp/m4"; os.makedirs(OUT,exist_ok=True)
TR={
 "lofi_day_1":("90s West Coast jazz hip hop instrumental, sample-based boom bap, dusty swung MPC drums with crisp snare and shaker, warm walking upright bass, mellow vibraphone and Rhodes chords, muted jazz trumpet licks, vinyl crackle, playful sunny backyard cookout feel, 90 BPM",120),
 "lofi_day_2":("Laid-back 90s underground hip hop instrumental, chopped jazz record samples, loose swung drums, fat kick, rimshot snare, funky upright bass, breezy flute riff, Rhodes stabs, carefree summer afternoon, 92 BPM",120),
 "lofi_tension":("Tense 90s jazzy boom bap instrumental, dark minor key piano sample loop, stabbing horn hits, hard kick and snare, nervous upright bass line, ticking hi-hats, high stakes dice game, 94 BPM",120),
 "lofi_sunset":("Mellow golden hour 90s jazz rap instrumental, soft Rhodes and vibraphone, warm upright bass, brushed swung drums, gentle saxophone phrase, vinyl crackle, nostalgic and warm, 86 BPM",120),
 "lofi_lights":("Funky night-time 90s West Coast hip hop instrumental, bouncy bassline, clavinet and organ stabs, wah guitar, swung breakbeat drums, party under string lights, 95 BPM",120),
 "sting_win":("Short jazzy 90s hip hop victory fanfare, bright muted trumpet and saxophone horn stab, record scratch, upright bass slide, celebratory, 95 BPM",8),
 "sting_456":("Short hype jazzy hip hop stinger, big brass horn hit, record scratch and drum fill, celebration",4),
}
TAKES=2
model=None; sr=None; errors=[]; sat=None
try:
    from stable_audio_3 import StableAudioModel
    try: model=StableAudioModel.from_pretrained("small-music")
    except Exception: model=StableAudioModel.from_pretrained("stabilityai/stable-audio-3-small-music")
    print("model ok", type(model), flush=True)
except Exception as e:
    errors.append("sa3: "+traceback.format_exc()[-1500:]); traceback.print_exc()
if model is None:
    try:
        from stable_audio_tools import get_pretrained_model
        from stable_audio_tools.inference.generation import generate_diffusion_cond_inpaint
        from einops import rearrange
        m2,cfg=get_pretrained_model("stabilityai/stable-audio-3-small-music"); m2=m2.to("cuda").half(); sr=cfg["sample_rate"]
        class W:
            def generate(self,prompt,duration):
                o=generate_diffusion_cond_inpaint(m2,steps=8,cfg_scale=1.0,conditioning=[{"prompt":prompt,"seconds_total":duration}],sample_size=cfg["sample_size"],sampler_type="pingpong",device="cuda")
                o=rearrange(o,"b d n -> d (b n)").float().cpu().numpy(); return o[:, :int(duration*sr)]
        model=W(); print("tools model ok",flush=True)
    except Exception as e:
        errors.append("tools: "+traceback.format_exc()[-1500:]); traceback.print_exc()
meta=[]
JOBS=[(f"{n}_t{k}",n,p,d) for n,(p,d) in TR.items() for k in range(1,(1 if n.startswith("sting") else TAKES)+1)]
for name,base,p,d in JOBS:
    try:
        out=model.generate(prompt=p,duration=d)
        if isinstance(out,(tuple,list)): a=out[0]; sr=out[1] if len(out)>1 and isinstance(out[1],int) else sr
        else: a=out
        if hasattr(a,"detach"): a=a.detach().float().cpu().numpy()
        a=np.squeeze(np.asarray(a,dtype=np.float32))
        if sr is None: sr=getattr(model,"sample_rate",None) or getattr(getattr(model,"config",None),"sample_rate",44100)
        if a.ndim==2 and a.shape[0]<=2: a=a.T
        a=a/ (np.abs(a).max()+1e-9)*0.9
        mono=a.mean(1) if a.ndim==2 else a
        info={"id":name,"base":base,"mood":base}
        if not base.startswith("sting"):
            tempo,beats=librosa.beat.beat_track(y=mono,sr=sr); tempo=float(np.atleast_1d(tempo)[0]); bt=librosa.frames_to_time(beats,sr=sr)
            if tempo>140: tempo/=2
            spb=60/tempo; st=float(bt[0]) if len(bt) else 0.0; bars=int((len(mono)/sr-st-1.0)/(4*spb))
            info.update({"bpm":round(tempo,2),"beat_offset_s":round(st,4),"loop_start_s":round(st,4),"loop_end_s":round(st+bars*4*spb,4)})
        fn=f"{name}.wav"; sf.write(f"{OUT}/{fn}",a,sr); info["file"]="music4/"+fn; meta.append(info); print("ok",info,flush=True)
    except Exception: traceback.print_exc()
json.dump({"tracks":meta,"errors":errors},open(f"{OUT}/meta.json","w"),indent=1)
HfApi().upload_folder(folder_path=OUT,path_in_repo="music4",repo_id="kylenb/ceelo-fi-audio",repo_type="dataset",commit_message="music sa3 v2: 90s jazzy west coast boom bap")
print("UPLOADED",len(meta),flush=True)
