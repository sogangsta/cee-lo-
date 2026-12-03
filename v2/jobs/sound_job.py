# Music (MusicGen-large), SFX + ambience (Stable Audio Open if accessible, else AudioLDM2).
import os, json, traceback, numpy as np, torch, soundfile as sf
from huggingface_hub import HfApi
OUT="/tmp/snd"; [os.makedirs(f"{OUT}/{d}",exist_ok=True) for d in ("music","sfx","ambience")]
dev="cuda"
SFX={
 "dice_cardboard_1":("three small plastic dice tossed onto a flattened cardboard box, dull thuddy tumbling and rattling, close-up foley, no music",2.0),
 "dice_cardboard_2":("dice thrown onto cardboard, two quick bounces and a short tumble, close foley, dry",1.8),
 "dice_concrete":("small plastic dice bouncing and clacking on a concrete sidewalk, crisp sharp clicks, close foley",2.0),
 "dice_shake":("dice rattling inside a closed cupped hand, rhythmic shaking, close foley",2.5),
 "bill_whoosh":("a single paper banknote flicked through the air, soft flutter whoosh",1.0),
 "cash_count":("fast counting of a stack of paper money, bills flipping",2.0),
 "pot_sweep":("hands sweeping a pile of paper bills across cardboard",1.5),
 "money_rain":("lots of paper money falling and fluttering down",2.5),
 "crowd_ohh":("small group of friends at a backyard party reacting loudly 'ohhh' in shock",2.5),
 "crowd_cheer":("small crowd at a backyard party cheering, whooping and clapping",3.0),
 "crowd_groan":("small group of people groaning in disappointment",2.0),
 "crowd_laugh":("group of friends laughing hard outdoors",3.0),
 "grill_sizzle":("meat sizzling on a hot barbecue grill, crackling fat",5.0),
 "broom_swipe":("a straw broom swiping fast across a surface",1.0),
 "keys_jingle":("a big ring of metal keys jingling and shaking",1.5),
 "record_scratch":("vinyl record scratch, DJ scratch stop",1.0),
 "airhorn":("loud party air horn, three short blasts",2.0),
 "whistle":("referee whistle, one sharp loud blast",1.0),
 "fan_snap":("a folding paper hand fan snapping shut",0.7),
 "chip_crunch":("loud crunching of potato chips, bag crinkle",1.5),
 "dog_bark_run":("small dog barking and running past on concrete",2.5),
 "sprinkler":("lawn sprinkler ticking and spraying water",4.0),
 "train_rumble":("elevated subway train passing by overhead, rumbling and rattling",6.0),
 "bus_pass":("city bus driving past with air brake hiss",4.0),
 "pigeon_flap":("pigeons flapping their wings and taking off",2.0),
 "basketball_bounce":("basketball bouncing on an asphalt court several times",2.0),
 "hydraulics":("lowrider car hydraulics hopping, pneumatic thump and squeak",2.5),
 "splash":("small object splashing into swimming pool water",1.2),
 "cannonball":("person doing a cannonball dive into a pool, huge splash, people cheering",3.0),
 "camera_flash":("instant camera shutter click and flash whine",1.0),
 "glitch":("digital glitch stutter sound effect, data corruption",1.0),
 "jinx":("spooky magical sparkle swirl curse",1.5),
 "stamp_slam":("heavy rubber stamp slam, comic impact thud",0.7),
 "coin_purse":("metal clasp coin purse snapping open, coins jingling",1.0),
 "wind_gust":("strong gust of wind on a rooftop",3.0),
 "blessed":("magical chime sparkle, angelic shimmer",1.5),
 "fire_whoosh":("flame igniting whoosh",1.0),
 "ice_cream_truck":("ice cream truck music box jingle playing from a loudspeaker in the distance",5.0),
 "lighter_click":("zippo lighter flick open",0.6),
}
AMB={
 "bbq_yard":"summer afternoon backyard barbecue ambience, birds chirping, distant relaxed chatter, grill sizzling, a distant elevated train rumbling, no music",
 "driveway":"suburban driveway on a summer afternoon, kids splashing in a kiddie pool, distant lawnmower, sprinkler, birds, no music",
 "sidewalk":"city sidewalk ambience on a sunny afternoon, light traffic passing, distant chatter, a shop door bell, a bus passing, no music",
 "blacktop":"outdoor park basketball court ambience, distant ball bouncing, sneakers squeaking, kids yelling far away, birds, no music",
 "rooftop":"rooftop ambience at golden hour, steady wind, distant city traffic below, pigeons cooing, no music",
 "carshow":"outdoor lowrider car show ambience, crowd chatter, engines idling, distant bass from car speakers",
 "poolparty":"backyard pool party ambience, water splashing and lapping, people laughing, distant chatter, no music",
}
MUSIC={
 "lofi_day_1":("lo-fi hip hop instrumental beat, 85 bpm, dusty vinyl crackle, warm rhodes electric piano chords, laid-back boom bap drums, deep bass, summer backyard barbecue vibe, no vocals",30),
 "lofi_day_2":("chill lo-fi hip hop instrumental, 90 bpm, jazzy guitar licks, mellow keys, swung boom bap drums, warm bass, sunny afternoon, no vocals",30),
 "lofi_tension":("tense lo-fi hip hop instrumental, 95 bpm, minor key piano stabs, heavy kick, ticking hi-hats, suspenseful but groovy, no vocals",30),
 "lofi_sunset":("dreamy lo-fi hip hop instrumental at sunset, 80 bpm, lush rhodes, soft saxophone, vinyl crackle, slow head-nod drums, no vocals",30),
 "sting_win":("short triumphant funky hip hop victory sting with horns and scratch, celebratory, no vocals",8),
 "sting_broke":("short sad trombone wah wah comedic failure sting, no vocals",6),
}
def norm(x):
    x=np.asarray(x,dtype=np.float32); 
    if x.ndim>1: x=x.mean(0) if x.shape[0]<x.shape[-1] else x.mean(-1)
    p=np.abs(x).max()+1e-9; return x/p*0.89
meta={"music":[],"sfx":[],"ambience":[]}
# ---------- SFX & ambience
pipe=None; kind=None
try:
    from diffusers import StableAudioPipeline
    pipe=StableAudioPipeline.from_pretrained("stabilityai/stable-audio-open-1.0",torch_dtype=torch.float16).to(dev); kind="sao"
except Exception as e:
    print("SAO unavailable:",e,flush=True)
    from diffusers import AudioLDM2Pipeline
    pipe=AudioLDM2Pipeline.from_pretrained("cvssp/audioldm2-large",torch_dtype=torch.float16).to(dev); kind="ldm2"
print("sfx model:",kind,flush=True)
def gen(prompt,dur,seed):
    g=torch.Generator(dev).manual_seed(seed)
    if kind=="sao":
        a=pipe(prompt,negative_prompt="low quality, music",num_inference_steps=100,audio_end_in_s=max(dur,1.0),num_waveforms_per_prompt=1,generator=g).audios[0]
        sr=pipe.vae.sampling_rate; a=a.float().cpu().numpy()
    else:
        a=pipe(prompt,negative_prompt="low quality, music",num_inference_steps=150,audio_length_in_s=max(dur,2.5),num_waveforms_per_prompt=1,generator=g).audios[0]; sr=16000
    return norm(a),sr
for name,(p,d) in SFX.items():
    for k in range(2):
        try:
            a,sr=gen(p,d,100+k); a=a[:int(sr*d*1.15)]
            fn=f"sfx/{name}_{k+1}.wav"; sf.write(f"{OUT}/{fn}",a,sr); meta["sfx"].append({"name":name,"file":fn,"variant":k+1})
            print("sfx",fn,flush=True)
        except Exception: traceback.print_exc()
for name,p in AMB.items():
    try:
        a,sr=gen(p,22 if kind=="sao" else 20,7)
        n=len(a); fade=int(sr*2.0); out=a[:n-fade].copy(); out[:fade]=out[:fade]*np.linspace(0,1,fade)+a[n-fade:]*np.linspace(1,0,fade)
        fn=f"ambience/{name}.wav"; sf.write(f"{OUT}/{fn}",norm(out)*0.7,sr); meta["ambience"].append({"level":name,"file":fn})
        print("amb",fn,flush=True)
    except Exception: traceback.print_exc()
del pipe; torch.cuda.empty_cache()
# ---------- Music
from transformers import AutoProcessor, MusicgenForConditionalGeneration
import librosa
proc=AutoProcessor.from_pretrained("facebook/musicgen-large"); mg=MusicgenForConditionalGeneration.from_pretrained("facebook/musicgen-large",torch_dtype=torch.float16).to(dev)
msr=mg.config.audio_encoder.sampling_rate
for name,(p,d) in MUSIC.items():
    try:
        inp=proc(text=[p],padding=True,return_tensors="pt").to(dev)
        with torch.no_grad(): out=mg.generate(**inp,do_sample=True,guidance_scale=3.0,max_new_tokens=int(d*50)+4)
        a=norm(out[0,0].float().cpu().numpy())
        tempo,beats=librosa.beat.beat_track(y=a,sr=msr); tempo=float(np.atleast_1d(tempo)[0]); bt=librosa.frames_to_time(beats,sr=msr)
        info={"id":name,"bpm":round(tempo,2),"beat_offset_s":float(bt[0]) if len(bt) else 0.0,"mood":name}
        if not name.startswith("sting") and len(bt)>17:
            spb=60.0/tempo; start=float(bt[1]); bars=int(((len(a)/msr)-start-0.5)/(4*spb)); end=start+bars*4*spb
            info.update({"loop_start_s":round(start,4),"loop_end_s":round(end,4)})
        fn=f"music/{name}.wav"; sf.write(f"{OUT}/{fn}",a,msr); info["file"]=fn; meta["music"].append(info); print("music",info,flush=True)
    except Exception: traceback.print_exc()
json.dump({"sfx_model":kind,**meta},open(f"{OUT}/meta.json","w"),indent=1)
HfApi().upload_folder(folder_path=OUT,path_in_repo="sound",repo_id="kylenb/ceelo-fi-audio",repo_type="dataset",commit_message="music sfx ambience")
print("UPLOADED",flush=True)
