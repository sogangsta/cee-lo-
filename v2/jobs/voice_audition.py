# Voice audition: Qwen3-TTS VoiceDesign, 3 designed voices per character, 2 lines each.
import os, json, traceback, torch, soundfile as sf
from huggingface_hub import HfApi
OUT = "/tmp/audition"; os.makedirs(OUT, exist_ok=True)
CH = {
 "boxcars": ("A deep, slow, gravelly voice of a Black man in his late 50s from South Central Los Angeles. Cocky old-school dice hustler swagger, unhurried drawl, chuckles under his breath, relaxed street cadence.",
   ["[chuckles] Youngblood, you ain't got shit. Run it.", "Four, five, six, make me rich! Pay me, nephew."]),
 "hot_hand": ("A warm but sharp-tongued Black woman in her late 40s from Los Angeles. Big cookout-auntie energy, sassy, quick and expressive, playful attitude that turns fierce.",
   ["Mm-mm. Baby, get the fuck outta here with that bullshit.", "Don't make me get this broom. Put your money down, sugar."]),
 "glitch": ("A hyper, fast-talking young Black man around 20 from Los Angeles. Hype livestreamer energy, very excited, breaks into laughter, loud and slangy.",
   ["Chat! Chat, is this real? He's cooked! He's so cooked!", "Four-five-six! Clip that! Clip that right now!"]),
 "snake_eyes": ("A raspy, scratchy voice of a wiry punk-rock guy in his late 20s from Southern California. Manic, chaotic and sarcastic, yells and cackles.",
   ["Up the punx! I'll tattoo a one on your forehead, poser!", "No future! No refunds! Gimme that money!"]),
 "professor": ("An older Black man in his late 60s, educated, smug, slightly creaky, over-enunciates every word with a professorial cadence and a dry street edge.",
   ["Statistically speaking, young man, you are a dumbass.", "Pop quiz. What's the probability you go home broke? One hundred percent."]),
 "big_sauce": ("A big booming bass voice of a jolly heavyset Black man in his 50s from Los Angeles. Boastful grill-master, rowdy, with a huge belly laugh.",
   ["[laughs] These ribs been in my family forty years, and so is your money now!", "You undercooked, boy. I'ma baste your ass."]),
 "payday": ("A young Black woman in her early 20s from Los Angeles. Bubbly, flexing and confident, quick sassy delivery, playful.",
   ["Check cleared, bitch! I'm outside!", "Don't touch the kicks. The tags still on, they still worth more than you."]),
 "cloud": ("A slow, sleepy, mellow voice of a laid-back young man in his late 20s from Los Angeles. Drawn-out words, hazy relaxed delivery, lazy chuckles.",
   ["Duuude... who ate my chips? ...Oh. It was me.", "That's deep, bro. You still broke though."]),
 "coach_mac": ("A loud, gruff, hoarse voice of an intense 1970s-style gym coach in his late 40s. Barking like a sportscaster and drill sergeant.",
   ["Hustle! Hustle! That's a penalty, you sorry sack of shit!", "Drop and give me twenty! Dollars! Right now!"]),
 "miss_lucille": ("An older Black grandmother in her 70s, originally from the South, living in Los Angeles. Sweet slow church-lady voice with a slight rasp that turns sharp and cutting.",
   ["Baby, I'ma pray for you... right after I take all your money.", "Hush. I've buried three husbands. I'm not scared of you."]),
}
VARIANTS = ["", " Slightly deeper and rougher.", " More energetic and theatrical."]
from qwen_tts import Qwen3TTSModel
m = Qwen3TTSModel.from_pretrained("Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign", device_map="cuda:0", dtype=torch.bfloat16, attn_implementation="sdpa")
print("methods:", [x for x in dir(m) if x.startswith("generate")], flush=True)
index = []
for ch, (desc, lines) in CH.items():
    for vi, var in enumerate(VARIANTS):
        for li, line in enumerate(lines):
            try:
                wavs, sr = m.generate_voice_design(text=line, language="English", instruct=desc + var)
                fn = f"{ch}_v{vi+1}_l{li+1}.wav"; sf.write(f"{OUT}/{fn}", wavs[0], sr)
                index.append({"char": ch, "variant": vi+1, "line": line, "file": fn, "instruct": desc + var})
                print("ok", fn, flush=True)
            except Exception as e:
                traceback.print_exc(); print("fail", ch, vi, li, e, flush=True)
json.dump(index, open(f"{OUT}/index.json", "w"), indent=1)
HfApi().upload_folder(folder_path=OUT, path_in_repo="audition", repo_id="kylenb/ceelo-fi-audio", repo_type="dataset", commit_message="voice audition")
print("UPLOADED", len(index), flush=True)
