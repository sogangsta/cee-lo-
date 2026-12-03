import os, json, traceback, numpy as np, torch, soundfile as sf, librosa
from huggingface_hub import HfApi
OUT="/tmp/m3"; os.makedirs(OUT,exist_ok=True)
TR={
 "lofi_day_1":("Laid-back lo-fi hip hop instrumental, dusty vinyl crackle, warm Rhodes electric piano chords, boom bap drums with swing, deep round bass, summer backyard cookout vibe, head-nod groove, 85 BPM",120),
 "lofi_day_2":("Chill jazzy lo-fi hip hop instrumental, mellow clean guitar licks, soft keys, crunchy swung drums, warm bass, sunny afternoon, 90 BPM",120),
 "lofi_tension":("Tense lo-fi hip hop instrumental, minor key piano stabs, heavy kick and snare, ticking hi-hats, suspenseful but groovy, high stakes, 95 BPM",120),
 "lofi_sunset":("Dreamy lo-fi hip hop instrumental at sunset, lush Rhodes, soft saxophone melody, vinyl crackle, slow head-nod drums, warm and nostalgic, 80 BPM",120),
 "lofi_lights":("Late-evening lo-fi funk hip hop instrumental under string lights, groovy bassline, wah guitar, smooth organ, crowd party energy, 88 BPM",120),
 "sting_win":("Short triumphant funky hip hop victory fanfare with horns and a record scratch, celebratory, 100 BPM",8),
 "sting_broke":("Short comedic sad trombone wah-wah failure sting",6),
 "sting_456":("Short hype hip hop stinger with air horn and big bass drop, celebration",4),
}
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
for name,(p,d) in TR.items():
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
        info={"id":name,"mood":name}
        if not name.startswith("sting"):
            tempo,beats=librosa.beat.beat_track(y=mono,sr=sr); tempo=float(np.atleast_1d(tempo)[0]); bt=librosa.frames_to_time(beats,sr=sr)
            if tempo>140: tempo/=2
            spb=60/tempo; st=float(bt[0]) if len(bt) else 0.0; bars=int((len(mono)/sr-st-1.0)/(4*spb))
            info.update({"bpm":round(tempo,2),"beat_offset_s":round(st,4),"loop_start_s":round(st,4),"loop_end_s":round(st+bars*4*spb,4)})
        fn=f"{name}.wav"; sf.write(f"{OUT}/{fn}",a,sr); info["file"]="music3/"+fn; meta.append(info); print("ok",info,flush=True)
    except Exception: traceback.print_exc()
json.dump({"tracks":meta,"errors":errors},open(f"{OUT}/meta.json","w"),indent=1)
HfApi().upload_folder(folder_path=OUT,path_in_repo="music3",repo_id="kylenb/ceelo-fi-audio",repo_type="dataset",commit_message="music sa3")
print("UPLOADED",len(meta),flush=True)
