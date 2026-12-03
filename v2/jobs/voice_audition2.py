# Audition round 2: attitude-boosted Voice 2 designs + Base-model clones of real in-game lines.
import os, json, inspect, traceback, torch, soundfile as sf
from huggingface_hub import HfApi
OUT="/tmp/aud2"; os.makedirs(OUT,exist_ok=True)
ATT=(" Slightly deeper and rougher. Huge attitude and swagger: loud, emphatic, cocky trash talk with big dynamic range,"
     " punchy rhythm, leaning hard on key words, dramatic pauses, real laughter and scoffs, like roasting friends at a cookout. Very expressive, not polite, not flat.")
CH={
 "boxcars":("A deep, slow, gravelly voice of a Black man in his late 50s from South Central Los Angeles. Cocky old-school dice hustler swagger, unhurried drawl, chuckles under his breath, relaxed street cadence.",
   "Heh heh heh. Youngblood. YOUNGblood. You ain't got SHIT. I been rollin' bones since before your mama was BORN. Now put that money down and watch me work.",
   ["Four, five, six! Make me RICH, nephew!","Get the fuck outta here with that bullshit.","Scared money don't make money. Pay me."]),
 "hot_hand":("A warm but sharp-tongued Black woman in her late 40s from Los Angeles. Big cookout-auntie energy, sassy, quick and expressive, playful attitude that turns fierce.",
   "Mm-MM. No ma'am. No SIR. Baby, you came to MY cookout, ate MY food, and now you wanna take MY money? Boy, get the fuck outta here with that bullshit!",
   ["Don't make me get this BROOM.","Who made the potato salad? Not you, broke ass.","Put your money DOWN, sugar."]),
 "glitch":("A hyper, fast-talking young Black man around 20 from Los Angeles. Hype livestreamer energy, very excited, breaks into laughter, loud and slangy.",
   "CHAT! Chat chat chat, is this REAL? Bro is COOKED! He is SO cooked! Ha ha ha! Clip that! Somebody clip that RIGHT NOW!",
   ["Four-five-six! W! Massive W!","That's a skill issue, bro. Straight up.","Fanum tax! Gimme that!"]),
 "snake_eyes":("A raspy, scratchy voice of a wiry punk-rock guy in his late 20s from Southern California. Manic, chaotic and sarcastic, yells and cackles.",
   "AHAHA! Up the punx! You call that a roll? That's a POSER roll! I'll tattoo a big fat one on your forehead, for FREE, you sellout!",
   ["No future! No refunds!","Mosh pit rules, baby! Raise it!","That's so punk. I hate it."]),
 "professor":("An older Black man in his late 60s, educated, smug, slightly creaky, over-enunciates every word with a professorial cadence and a dry street edge.",
   "Statistically speaking, young man... you are a DUMBASS. I've run the numbers. Twice. Peer review it if you like. Class. Dismissed.",
   ["Pop quiz. What's the probability you go home broke? One. Hundred. Percent.","See me after class. Bring my money.","Q.E.D., motherfucker."]),
 "big_sauce":("A big booming bass voice of a jolly heavyset Black man in his 50s from Los Angeles. Boastful grill-master, rowdy, with a huge belly laugh.",
   "HA HA HA HA! These ribs been in my family FORTY years, and so is your money now! You undercooked, boy! I'ma baste your ass!",
   ["Sauce BOSS, baby!","Fall off the bone! Just like your bankroll!","Somebody get this man a plate, he crying."]),
 "payday":("A young Black woman in her early 20s from Los Angeles. Bubbly, flexing and confident, quick sassy delivery, playful.",
   "Check cleared, bitch! I'm OUTSIDE! Don't touch the kicks, the tags still on and they STILL worth more than you!",
   ["It's giving... broke. On you.","Run it back, I'm rich today!","Ew. Twenty dollars? Cute."]),
 "cloud":("A slow, sleepy, mellow voice of a laid-back young man in his late 20s from Los Angeles. Drawn-out words, hazy relaxed delivery, lazy chuckles.",
   "Duuude... who ate my chips? ...Oh. It was me. Heh heh. That's deep, bro. You still broke though. Like... SO broke.",
   ["Vibes, man. Gimme the money.","Whoa. Four, five, six. That's... beautiful, bro.","I'm not even mad. I'm just... rich now."]),
 "coach_mac":("A loud, gruff, hoarse voice of an intense 1970s-style gym coach in his late 40s. Barking like a sportscaster and drill sergeant.",
   "HUSTLE! HUSTLE! That's a PENALTY, you sorry sack of shit! Drop and give me twenty! DOLLARS! RIGHT NOW!",
   ["Walk it OFF, sweetheart!","In my day we rolled UPHILL!","That's a five-alarm FUMBLE!"]),
 "miss_lucille":("An older Black grandmother in her 70s, originally from the South, living in Los Angeles. Sweet slow church-lady voice with a slight rasp that turns sharp and cutting.",
   "Baby... I'ma pray for you. Right after I take ALL your money. Hush. I've buried three husbands. You think I'm scared of YOU?",
   ["Don't you sass me, motherfucker.","The Lord is my shepherd... and you are my sheep.","Mm. Bless your broke little heart."]),
}
from qwen_tts import Qwen3TTSModel
d=Qwen3TTSModel.from_pretrained("Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign",device_map="cuda:0",dtype=torch.bfloat16,attn_implementation="sdpa")
refs={}
for ch,(desc,mono,_) in CH.items():
    for k in range(2):
        try:
            torch.manual_seed(1000+k)
            w,sr=d.generate_voice_design(text=mono,language="English",instruct=desc+ATT)
            fn=f"{ch}_ref{k+1}.wav"; sf.write(f"{OUT}/{fn}",w[0],sr); refs.setdefault(ch,[]).append((fn,mono)); print("ref",fn,flush=True)
        except Exception: traceback.print_exc()
del d; torch.cuda.empty_cache()
b=Qwen3TTSModel.from_pretrained("Qwen/Qwen3-TTS-12Hz-1.7B-Base",device_map="cuda:0",dtype=torch.bfloat16,attn_implementation="sdpa")
sig=inspect.signature(b.generate_voice_clone); print("CLONE SIG",sig,flush=True)
for ch,(desc,mono,lines) in CH.items():
    for k,(fn,rt) in enumerate(refs.get(ch,[])):
        for li,line in enumerate(lines):
            try:
                kw=dict(text=line,language="English",ref_audio=f"{OUT}/{fn}",ref_text=rt)
                w,sr=b.generate_voice_clone(**{x:y for x,y in kw.items() if x in sig.parameters})
                f2=f"{ch}_ref{k+1}_c{li+1}.wav"; sf.write(f"{OUT}/{f2}",w[0],sr); print("clone",f2,flush=True)
            except Exception: traceback.print_exc()
json.dump({ch:{"mono":v[1],"lines":v[2]} for ch,v in CH.items()},open(f"{OUT}/index.json","w"),indent=1)
HfApi().upload_folder(folder_path=OUT,path_in_repo="audition2",repo_id="kylenb/ceelo-fi-audio",repo_type="dataset",commit_message="audition 2")
print("UPLOADED",flush=True)
