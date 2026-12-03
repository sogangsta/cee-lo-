# CEE-LO-FI: custom replacements for every sound that was still synthesised in the browser.
# Stable Audio Open 1.0, several candidates per sound (picked locally afterwards).
# Uploads WAV candidates to kylenb/ceelo-fi-audio:sfx_custom/
import os, json, traceback, numpy as np, torch, soundfile as sf
from huggingface_hub import HfApi
from diffusers import StableAudioPipeline

OUT = "/tmp/sfxc"; os.makedirs(OUT, exist_ok=True)
ONLY = [x for x in os.environ.get("ONLY", "").split(",") if x]          # subset of names for this job
COUNT = int(os.environ.get("COUNT", "0"))                                # override candidates per sound
TAG = os.environ.get("TAG", "d")                                         # file prefix so parallel jobs never collide
BATCH = 2                                                                # 6 per call ran out of memory on a T4
STEPS = int(os.environ.get("STEPS", "80"))
dev = "cuda"
TAIL = ", close-up foley sound effect, dry, isolated, high quality"
# name: (prompt, seconds, candidates)
SFX = {
 # dice (physics-synced one-shots)
 "dice_tap_cardboard": ("a single small plastic die drops and taps once on a flattened corrugated cardboard box, one short dull knock" + TAIL, 1.0, 12),
 "dice_tap_concrete":  ("a single small plastic die hits a concrete sidewalk once, one short sharp click" + TAIL, 1.0, 8),
 "dice_clack":         ("two small plastic dice knock against each other once, one short bright clack" + TAIL, 1.0, 8),
 "dice_rattle_short":  ("three plastic dice shaken once inside a cupped hand, one short quick rattle" + TAIL, 1.0, 12),
 "dice_throw":         ("a hand quickly throws a few dice, fast short swish of the arm with a light dice rattle" + TAIL, 1.0, 6),
 # gameplay
 "pop":      ("a single cartoon pop, cork pop, short and clean sound effect", 1.0, 6),
 "poof":     ("a cartoon puff of smoke poof, soft airy burst, short sound effect", 1.0, 6),
 "blow":     ("a man blows one short puff of breath onto dice cupped in his hands for luck, close-mic breath, foley", 1.5, 6),
 "beat_tick":("a single dry hip hop rimshot click, one hit, isolated drum one-shot sample", 1.0, 6),
 "on_beat":  ("a single crisp finger snap, close-up, dry, isolated one-shot", 1.0, 6),
 "footstep": ("a single heavy stomping footstep on pavement, big boot thud, foley sound effect", 1.0, 6),
 "zap":      ("a short electric zap, spark crackle and buzz, sound effect", 1.0, 6),
 # HUD / menus
 "ui_tap":     ("a soft short wooden click, mobile game user interface button tap, clean", 1.0, 6),
 "ui_bubble":  ("a cartoon bubble bloop, soft playful pop, mobile game user interface sound", 1.0, 6),
 "ui_point":   ("a bright two-note marimba ding, positive mobile game notification sound", 1.2, 6),
 "ui_ching":   ("an old cash register ching, bell ring and cash drawer sliding open", 1.5, 6),
 "ui_fanfare": ("a short funky brass horn fanfare, celebratory hip hop horn stab, game win jingle", 3.0, 6),
 "ui_sad":     ("a comedic sad trombone, wah wah wah waaah, game over fail sound", 3.5, 6),
 "ui_whoosh":  ("a fast airy swoosh transition sound effect, short", 1.0, 6),
}
NEG = "music, speech, talking, low quality, noise, hiss, distortion, reverb, echo"

pipe = StableAudioPipeline.from_pretrained("stabilityai/stable-audio-open-1.0", torch_dtype=torch.float16).to(dev)
sr = pipe.vae.sampling_rate
print("model ready, sr", sr, flush=True)

def mono(a):
    a = np.asarray(a, dtype=np.float32)
    if a.ndim > 1: a = a.mean(0) if a.shape[0] < a.shape[-1] else a.mean(-1)
    return a

meta = {"sr": sr, "sfx": {}}
api = HfApi()
for name, (prompt, dur, n) in SFX.items():
    if ONLY and name not in ONLY: continue
    if COUNT: n = COUNT
    meta["sfx"][name] = {"prompt": prompt, "files": []}
    done = 0; seed = 1000
    while done < n:
        k = min(BATCH, n - done)
        try:
            g = torch.Generator(dev).manual_seed(seed)
            out = pipe(prompt, negative_prompt=NEG, num_inference_steps=STEPS, audio_end_in_s=max(dur, 1.0),
                       num_waveforms_per_prompt=k, generator=g).audios
            for j in range(k):
                a = mono(out[j].float().cpu().numpy())
                a = a / (np.abs(a).max() + 1e-9) * 0.89
                fn = f"{name}_{TAG}{done + j + 1:02d}.wav"
                sf.write(f"{OUT}/{fn}", a, sr)
                meta["sfx"][name]["files"].append(fn)
            print("ok", name, done + k, flush=True)
        except Exception:
            traceback.print_exc()
        torch.cuda.empty_cache()
        done += k; seed += 1
json.dump(meta, open(f"{OUT}/meta_{TAG}.json", "w"), indent=1)
api.upload_folder(folder_path=OUT, path_in_repo="sfx_custom", repo_id="kylenb/ceelo-fi-audio", repo_type="dataset",
                  commit_message="custom sfx candidates (replace browser synth)")
print("UPLOADED", flush=True)
