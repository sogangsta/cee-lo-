import json, os, requests, traceback
from huggingface_hub import HfApi
OUT="/tmp/d3"; os.makedirs(OUT,exist_ok=True)
B="https://huggingface.co/datasets/kylenb/ceelo-fi-audio/resolve/main/audition/"
aud=requests.get(B+"index.json").json()
ref={}
for x in aud:
    if x["variant"]==2: ref.setdefault(x["char"],[]).append({"audio_path":B+x["file"],"text":x["line"].replace("[chuckles] ","").replace("[laughs] ","")})
LINES={
 "boxcars":["[chuckles] Youngblood. You ain't got SHIT. I been rollin' bones since before your mama was born.","Four, five, six! Make me RICH, nephew! [laughs]","Get the fuck outta here with that bullshit."],
 "hot_hand":["Mm-mm. [sighs] Baby, you ate MY food and now you want MY money? Get the fuck outta here.","Don't make me get this BROOM.","[laughs] Who made the potato salad? Not you, broke ass."],
 "glitch":["CHAT! Chat, is this REAL? He's COOKED! [laughs] Clip that!","Four-five-six! W! Massive W!","That's a skill issue, bro. Straight up."],
 "snake_eyes":["[laughs] Up the punx! That's a POSER roll! I'll tattoo a one on your forehead!","No future! No refunds!","Mosh pit rules, baby! Raise it!"],
 "professor":["Statistically speaking, young man... you are a dumbass. [sighs] Class dismissed.","Pop quiz. Probability you go home broke? One hundred percent.","Q.E.D., motherfucker."],
 "big_sauce":["[laughs] These ribs been in my family forty years, and so is your money now!","You undercooked, boy. I'ma baste your ass.","Sauce BOSS, baby!"],
 "payday":["Check cleared, bitch! I'm OUTSIDE! [laughs]","Don't touch the kicks. The tags still on.","Ew. Twenty dollars? Cute."],
 "cloud":["Duuude... [sighs] who ate my chips? ...Oh. It was me. [laughs]","That's deep, bro. You still broke though.","Vibes, man. Gimme the money."],
 "coach_mac":["HUSTLE! That's a PENALTY, you sorry sack of shit!","Drop and give me twenty! DOLLARS! RIGHT NOW!","Walk it OFF, sweetheart!"],
 "miss_lucille":["Baby... I'ma pray for you. [laughs] Right after I take ALL your money.","Hush. I've buried three husbands. You think I'm scared of you?","Don't you sass me, motherfucker."],
}
ok=0
for ch,lines in LINES.items():
    for i,t in enumerate(lines):
        for ep,field in (("/v1/audio/speech","input"),("/v1/tts","text")):
            try:
                r=requests.post("http://localhost:8000"+ep,json={field:t,"references":ref[ch]},timeout=300)
                if r.ok and len(r.content)>2000:
                    open(f"{OUT}/{ch}_d3_c{i+1}.wav","wb").write(r.content); ok+=1; print("ok",ch,i,ep,flush=True); break
                else: print("bad",ep,r.status_code,r.text[:200],flush=True)
            except Exception: traceback.print_exc()
json.dump(LINES,open(f"{OUT}/index.json","w"),indent=1)
HfApi().upload_folder(folder_path=OUT,path_in_repo="audition_d3",repo_id="kylenb/ceelo-fi-audio",repo_type="dataset",commit_message="drama3 audition")
print("UPLOADED",ok,flush=True)
