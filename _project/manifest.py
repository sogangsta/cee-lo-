"""Generate the complete DEAD MONEY asset task list -> queue/tasks.jsonl
Task: {id, model: nb|kl, prompt, aspect, refs{slot: task_id}, post, out, prio, neg}
id == output path relative to site/assets without extension."""
import json, os

STYLE = (" Single full-bleed photograph, no border, no frame, no white edge, no collage, no split panels, no grid. "
         "Gritty documentary realism, not glossy advertising: real skin texture, sweat, grime, worn fabric; practical light only "
         "(sodium streetlight, neon, bare bulbs, headlights); crushed blacks; Kodak Vision 500T film grain. 1994 Los Angeles. "
         "No text, no logos, no brands.")
CUT = (" Isolated on a pure solid black background, warm overhead light, worn and real, photorealistic, sharp detail. "
       "No border, no text, no logos, no brands.")
NEG = "text, logos, extra limbs, morphing face, cartoon, weapons, border, collage"
T = []

def add(id, prompt, aspect="1:1", refs=None, post="portrait", prio=5, model="nb", neg=None, style=True):
    if model == "nb":
        prompt = prompt + (STYLE if style == True else (CUT if style == "cut" else ""))
    T.append(dict(id=id, model=model, prompt=prompt, aspect=aspect, refs=refs or {}, post=post, prio=prio,
                  neg=neg or (NEG if model == "kl" else None)))

# ---------------- characters ----------------
# id: (description, setting, idle action, crew)
C = {
 # originals
 "deuce": ("a weathered Blue set OG in his late 30s, navy blue bandana headband, blue flannel buttoned at the collar, thin gold chain, grey-flecked beard, scar through one eyebrow", "a South Central back alley", "smokes a cigarette", "blueset"),
 "rook": ("a cocky Red set shooter in his early 20s, red bandana across his forehead, plain red satin jacket over a white tank top, toothpick", "a liquor store parking lot", "sips from a brown-paper-bagged bottle", "redset"),
 "pops": ("Pops, a middle-aged loan shark in a worn black leather jacket and black bucket hat, gold tooth, dark sunglasses at night", "his auto garage", "smokes a cigarette and counts cash", "pops"),
 "lau": ("Uncle Lau, a composed Chinese triad boss in his sixties, grey swept-back hair, black silk shirt buttoned to the collar, jade ring", "a smoky Chinatown mahjong back room", "smokes slowly", "lotus"),
 "kenny": ("Kenny, a tough young Chinese triad enforcer in his mid twenties, slicked undercut, black leather jacket over a white shirt, cheek scar, chewing gum", "a rain-wet Chinatown alley", "chews gum and cracks his knuckles", "lotus"),
 "smokey": ("Smokey, a heavyset pitmaster in his fifties, black Pendleton shirt, sunglasses at night, toothpick", "a backyard BBQ by a smoker", "sips from a styrofoam cup", "none"),
 "tray": ("Tray, a wiry 20-year-old with cornrows, oversized white tee and a gold grill", "a projects courtyard", "sips from a bottle and bounces on his feet", "none"),
 "bigmo": ("Big Mo, a huge bodybuilder in his thirties, ribbed tank top, thick gold rope chain", "a handball court", "drinks from a forty in a paper bag", "none"),
 "chuy": ("Chuy, a calm Chicano lowrider builder in his thirties, shaved head, pencil moustache, white tee, creased khakis, rosary", "a garage with a lowrider", "sips a beer", "none"),
 "ree": ("Lady Ree, a woman hustler in her thirties, big door-knocker earrings, black leather blazer, sharp lip liner, unimpressed stare", "outside a nightclub", "smokes a slim cigarette", "none"),
 "professor": ("the Professor, a numbers runner in his sixties, wire glasses, cardigan, pencil behind his ear, notebook", "a barbershop back room", "smokes a pipe and writes in his notebook", "none"),
 "sarge": ("Sarge, a Vietnam veteran in his fifties, olive field jacket, grey beard, dog tags", "under a freeway overpass", "smokes a cigarette", "none"),
 "rico": ("Rico, a smug high roller in his forties, slicked hair, open silk shirt, gold rings", "a motel parking lot", "smokes a cigar", "none"),
 "kat": ("Kat, a fearless young woman in her twenties, box braids, black hoodie, chewing gum", "a laundromat back lot", "sips a soda and blows a gum bubble", "none"),
 "ox": ("Ox, a huge quiet Samoan man in his thirties, black tee, forearm tattoos", "a car wash bay", "drinks from a bottle", "none"),
 "duke": ("Duke, a dapper old gambler in his seventies, fedora, three-piece suit, cane, toothpick", "a rooftop with the downtown skyline", "smokes a cigarette in a holder", "none"),
 "jin": ("Jin, a cool Koreatown card shark in his thirties, slick hair, bomber jacket, cigarette", "a Koreatown alley with neon", "smokes", "ktown"),
 # crews 1-8
 "tank": ("Tank, a biker club president in his sixties, white beard, leather vest with blank patches", "a desert dive-bar clubhouse with motorcycles outside", "drinks a beer", "desertkings"),
 "lizard": ("Lizard, a wiry sunburnt biker road captain in his forties, mirrored shades", "a desert dive-bar clubhouse", "smokes", "desertkings"),
 "bonnie": ("Bonnie, a tough biker woman in her forties, bandana, denim vest", "a desert dive-bar clubhouse", "drinks a beer", "desertkings"),
 "mulroney": ("Detective Mulroney, a crooked vice detective in his fifties, rumpled suit, loosened tie, moustache, badge on his belt", "a precinct parking garage", "smokes and drinks coffee", "vice"),
 "ortiz": ("Detective Ortiz, his crooked partner, a cold woman detective in her forties in a trench coat", "a precinct parking garage", "sips coffee", "vice"),
 "ronnie": ("Ronnie, a twitchy informant in his thirties in a windbreaker", "a precinct parking garage", "smokes nervously", "vice"),
 "contador": ("El Contador, a quiet middleman in his fifties, reading glasses, pressed guayabera, ledger", "a Boyle Heights taco-truck lot under string lights", "sips coffee", "connect"),
 "nacho": ("Nacho, a driver in his thirties in a cowboy hat and boots", "a taco-truck lot", "drinks a soda", "connect"),
 "marisol": ("Marisol, a lieutenant in her thirties, sharp blazer, gold hoops, unreadable", "a taco-truck lot", "smokes", "connect"),
 "sully": ("Sully, a union-boss bookie in his sixties, flat cap, peacoat, cigar", "a Long Beach container yard", "smokes a cigar", "docks"),
 "hook": ("Hook, a longshoreman in his forties, knit beanie, hook-shaped scar on his forearm", "a container yard", "drinks from a flask", "docks"),
 "teeny": ("Teeny, a huge man in his thirties with an ironic nickname", "a container yard", "eats from a takeout box", "docks"),
 "vic": ("Vic, a chop-shop owner in his fifties, greasy coveralls, reading glasses", "a chop-shop bay of stripped cars", "smokes", "family"),
 "sparks": ("Sparks, a welder in his twenties, welding goggles on his forehead, burn-marked gloves", "a chop-shop bay", "drinks a soda", "family"),
 "nina": ("Nina, a fence in her thirties, leather jacket, calculator, sharp", "a chop-shop bay", "smokes", "family"),
 "spider": ("Spider, a skate punk in his twenties, bleached hair, safety pins", "a Venice skatepark at night", "drinks a beer", "venice"),
 "echo": ("Echo, a surfer woman in her twenties, wetsuit half down over a plain tee", "the Venice boardwalk", "sips a beer", "venice"),
 "brick": ("Brick, a bouncer type in his thirties, shaved head, flannel", "the Venice boardwalk", "cracks his neck and drinks", "venice"),
 "deacon": ("the Deacon, a church elder in his sixties, three-piece suit, pocket square, cash ledger", "a church basement bingo hall", "fans himself and sips coffee", "bingo"),
 "mae": ("Sister Mae, a sharp-eyed churchwoman in her sixties, church hat, pearls", "a church basement bingo hall", "fans herself", "bingo"),
 "junior": ("Junior, the Deacon's nervous nephew in his twenties in a too-big suit", "a church basement bingo hall", "fidgets and sips punch", "bingo"),
 "marty": ("Marty, a Hollywood producer in his fifties, tinted glasses, open shirt, gold chain, tan", "a Hollywood Hills pool deck at night", "sips a martini", "hills"),
 "vanessa": ("Vanessa, a bored actress in her thirties, evening dress, diamond earrings", "a Hollywood Hills pool deck", "sips champagne", "hills"),
 "hugo": ("Hugo, a bodyguard in his forties, black suit, earpiece", "a Hollywood Hills pool deck", "stands still, scanning", "hills"),
 "moe": ("Moe, a suspicious pawn shop owner in his sixties, cardigan, jeweller's loupe on a cord", "his barred-window pawn shop", "polishes a watch with a loupe", "none"),
 "earl": ("Old Man Earl, a kind but sly mentor in his seventies, cane, flat cap", "a porch stoop at night", "smokes a pipe", "none"),
 "marcus": ("Marcus, Andre's kid brother, a skinny hopeful 19-year-old in an oversized hoodie", "a porch stoop", "bounces a tennis ball", "none"),
 "tasha": ("Tasha, Andre's girlfriend, 27, nurse's scrubs under a jean jacket, braids, warm but done with his gambling", "an apartment kitchen at night", "sips tea", "none"),
 "jojo": ("Jojo, Andre's best friend, 28, gap-toothed smile, black cap with no logo, track jacket, charming and unreliable", "a corner store at night", "drinks a soda", "none"),
 # round 3 new crews
 "kwon": ("Mr. Kwon, a Koreatown pool hall owner in his fifties, cardigan, gold watch", "a smoky Koreatown pool hall", "smokes and chalks a cue", "ktown"),
 "danny": ("Danny, a pool hustler in his twenties, leather jacket, holding a cue", "a Koreatown pool hall", "chalks his cue", "ktown"),
 "sunny": ("Sunny, a woman card shark in her thirties, silk blouse, cigarette", "a Koreatown pool hall", "smokes", "ktown"),
 "bigpark": ("Big Park, a heavyset man in his forties in a track suit", "a Koreatown pool hall", "drinks soju", "ktown"),
 "minji": ("Minji, a young woman pool shark in her twenties in a bomber jacket", "a Koreatown pool hall", "chews gum and spins a cue ball", "ktown"),
 "tui": ("Tui, a big Samoan bookie boss in his fifties, aloha shirt, gold chain, ledger", "a Carson backyard party under string lights", "drinks a beer", "carson"),
 "sefa": ("Sefa, a powerfully built man in his thirties, black tee", "a Carson backyard", "drinks a beer", "carson"),
 "leilani": ("Leilani, a woman in her thirties, flower behind her ear, denim jacket, counting cash", "a Carson backyard", "sips a drink", "carson"),
 "manu": ("Manu, a young man in his twenties in a flat-brim cap with no logo", "a Carson backyard", "eats from a paper plate", "carson"),
 "aunty": ("Aunty Fai, the matriarch in her sixties, floral dress, reading glasses", "a Carson backyard", "fans herself", "carson"),
 "garo": ("Garo, an East Hollywood car-dealership owner and loan boss in his sixties, sharp suit, heavy watch", "a used-car dealership lot under flags and floodlights", "smokes a cigar", "family"),
 "ani": ("Ani, Garo's daughter in her thirties, runs the loan book, tailored blazer, sharp eyes", "a dealership office", "sips coffee", "family"),
 "sal": ("Sal, a Las Vegas casino fixer in his sixties, tan suit, pinky ring", "a casino back room", "smokes a cigar", "vegas"),
 "trixie": ("Trixie, an ex-showgirl in her forties in a fur stole", "a casino back room", "sips a cocktail", "vegas"),
 "dutch": ("Dutch, a pit boss in his fifties in a dark vest", "a casino back room", "shuffles chips", "vegas"),
 "kidvegas": ("Kid Vegas, a card counter in his twenties with glasses", "a casino back room", "shuffles cards", "vegas"),
 "champ": ("Champ, a retired heavyweight in his sixties, cauliflower ear, gym owner", "a run-down boxing gym", "drinks from a water bottle", "gym"),
 "rocco": ("Rocco, a trainer in his forties with a towel over his shoulder", "a boxing gym", "chews a toothpick", "gym"),
 "lula": ("Lula, an ex-boxer woman in her thirties with taped hands", "a boxing gym", "rolls her shoulders", "gym"),
 "tito": ("Tito, a sparring partner in his twenties", "a boxing gym", "bounces on his toes", "gym"),
 "vance": ("Mr. Vance, a silver-haired financier in his sixties in a cashmere overcoat, the secret boss buying everyone's debt", "a penthouse above downtown", "swirls a glass of whiskey", "vance"),
 "gloria": ("Gloria, a night-shift nurse in her forties in scrubs and a cardigan", "a hospital parking lot", "sips coffee", "none"),
 "bernice": ("Bernice, a city bus driver in her fifties in uniform", "a bus depot at night", "drinks coffee", "none"),
 "dee": ("Dee, a casino card dealer in her thirties in a vest and bow tie", "a bus stop on the Strip", "smokes", "none"),
 "kowalski": ("Officer Kowalski, a beat cop in his forties in a dark uniform with fictional patches", "a street lit by patrol car lights", "chews gum", "police"),
 "reyes": ("Officer Reyes, a woman beat cop in her thirties in a dark uniform with fictional patches", "a street lit by patrol car lights", "writes in a notepad", "police"),
 "briggs": ("Sergeant Briggs, a hard-faced police sergeant in his fifties, fictional patches", "a street lit by patrol car lights", "drinks coffee", "police"),
}
ORIG = ["deuce","rook","pops","lau","kenny"]
SEEDED = set(ORIG)
NEW3 = ["kwon","danny","sunny","bigpark","minji","tui","sefa","leilani","manu","aunty","garo","ani","sal","trixie","dutch","kidvegas","champ","rocco","lula","tito","vance","gloria","bernice","dee","kowalski","reyes","briggs"]
FAMILY = ["marcus","tasha","jojo"]
ALL = list(C.keys())

def same(c): return f"Same person as the reference photo: same face, same clothes, same build ({C[c][0]})."
for c in ALL:
    d, s, idle, crew = C[c]
    n = f"chars/{c}"
    if c not in SEEDED:
        add(n, f"Photorealistic close-up 85mm portrait at night of {d}, in {s}, cold direct look at the camera, harsh practical light.", prio=0)
    if c in FAMILY: pass
    for st, txt in [("win","winning: a smug grin or celebrating, flashing a fold of cash"),
                    ("lose","just lost: furious, shouting or glaring, tense"),
                    ("bluff","raising a bet with a sly bluffing smirk, eyes narrowed"),
                    ("nervous","short on money: nervous, sweating, glancing away"),
                    ("shocked","shocked, mouth open, staring down at dice that just landed 4-5-6"),
                    ("laugh","laughing hard at a trash-talk line, head back")]:
        if c in FAMILY and st in ("win","lose") and c != "jojo": continue
        add(f"chars/{c}_{st}", f"{same(c)} Close-up portrait in {s}, now {txt}.", refs={"image_1": n}, prio=1 if st in ("win","lose") else 3)
    if c not in FAMILY:
        add(f"chars/{c}_throw", f"{same(c)} Full-body three-quarter view crouched low on night asphalt in {s}, arm swinging mid-throw, three white dice tumbling through the air, cash on the ground.", refs={"image_1": n}, post="throw", prio=1)
        add(f"chars/{c}_grudge", f"{same(c)} Close-up portrait, now back for revenge after losing big to the player: a fresh black eye or a bandaged hand or stitched cut, angrier and harder.", refs={"image_1": n}, prio=3)
        add(f"circle/{c}", f"{same(c)} Seen from a low point of view across a street-dice circle, crouched or squatting with knees, hands and shoes visible, face lit from above, looking down at the dice.", refs={"image_1": n}, post="cut768", prio=2, style="cut")
    add(f"chars/{c}_waist", f"{same(c)} Waist-up portrait, 50mm, standing in {s}, hands visible.", refs={"image_1": n}, prio=4)
    add(f"cards/{c}", f"{same(c)} A gritty trading-card style character shot: vertical composition, the person posed with attitude in {s}, rich dramatic light, room at the bottom for a name plate.", aspect="3:4", refs={"image_1": n}, post="card", prio=6)
    add(f"items/sig_{c}", f"A single signature personal object belonging to {d}: the one thing they always carry, chosen to fit them (e.g. a jade ring, dog tags, a cigar case, a pocket watch, a ledger, a lighter).", refs={}, post="cut512", prio=6, style="cut")
    for h, txt in [("xmas","for Christmas: a Santa hat or tinsel, Christmas lights on palm trees behind"),
                   ("july4","on the 4th of July: fireworks bursting in the night sky behind, BBQ smoke"),
                   ("halloween","for Halloween / Dia de Muertos: a costume or respectful marigold-and-face-paint look that fits them, candles behind")]:
        add(f"chars/{c}_{h}", f"{same(c)} Close-up portrait {txt}.", refs={"image_1": n}, prio=8)
    # kling
    if c in NEW3 or c in ("marcus","tasha","jojo"):
        add(f"anim/{c}_idle", f"Subtle loopable idle of the person: {idle}, glances around, breathing, shifts weight; ends exactly matching the starting pose.", model="kl", refs={"image": n, "tail_image_url": n}, post="video_sq", prio=4)
    if c in NEW3 or c == "jojo":
        add(f"anim/{c}_win", "The person erupts celebrating: fist pump, laughing, slapping cash, then settles into the final pose.", model="kl", refs={"image": n, "tail_image_url": f"chars/{c}_win"}, post="video_sq", prio=4)
        add(f"anim/{c}_lose", "The person explodes in anger: kicks the ground, throws something down, shouts and points, then settles into the final pose.", model="kl", refs={"image": n, "tail_image_url": f"chars/{c}_lose"}, post="video_sq", prio=4)
    for st, txt in [("bluff","leans in with a slow sly smirk, raising a bet"),("nervous","gets nervous, wipes sweat, glances away"),
                    ("shocked","freezes, eyes widen, mouth falls open in shock"),("laugh","bursts out laughing, head back")]:
        if c in FAMILY: continue
        add(f"anim/{c}_{st}", f"The person {txt}, then settles into the final pose.", model="kl", refs={"image": n, "tail_image_url": f"chars/{c}_{st}"}, post="video_sq", prio=7)
    if c not in FAMILY:
        add(f"anim/{c}_throw", "The crouched person shakes the dice in a loose fist, blows on them and throws them across the asphalt; the dice tumble away.", model="kl", refs={"image": f"chars/{c}_throw"}, post="video_sq", prio=7)

# family story stills (round 2)
for id_, p in [("story/marcus_leverage","Marcus, a skinny scared 19-year-old in an oversized hoodie, sits in the back seat of a creditor's car at night, a big man's silhouette beside him; implied threat only."),
               ("story/marcus_stepsup","Marcus hands Andre a rolled stack of his own savings on a porch stoop at night."),
               ("story/tasha_bailout","Tasha, in scrubs and a jean jacket, slaps an envelope of cash on a kitchen table in front of Andre."),
               ("story/tasha_leaves","Tasha packing a bag in a dim bedroom, not looking back."),
               ("story/jojo_cosign","Jojo, gap-toothed and charming, vouching for Andre to a crew boss in a dark garage."),
               ("story/jojo_betrayal","Jojo in the shadows taking cash from Pops, the loan shark in a bucket hat.")]:
    add(id_, p, aspect="9:16", refs={"image_1": "hero/hero"}, post="intro", prio=5)
for c, stages in [("marcus",["drawn into a crew, wearing a red bandana, hardened","in too deep, gaunt and paranoid","redeemed, clean-cut, working at a garage"]),
                  ("tasha",["promoted to charge nurse, proud, new badge","moving out, boxes behind her","reunited, softer, a small smile"]),
                  ("jojo",["flashy after a big score, new chain and leather","busted, in cuffs by a patrol car","sober and quiet, older, at a diner counter"])]:
    for i, txt in enumerate(stages, 1):
        add(f"chars/{c}_arc{i}", f"{same(c)} Portrait later in the story: {txt}.", refs={"image_1": f"chars/{c}"}, prio=6)

# ---------------- hero + playable heroes ----------------
TIERS = {"t1":"broke: stained white tee, torn flannel, scuffed shoes","t2":"getting by: canvas work jacket, Dickies, clean tee",
         "t3":"flush: open silk shirt, gold rope chain, new high-tops","t4":"kingpin: tailored dark suit, long black leather coat, rings, gold watch"}
add("hero/hero", "Photorealistic close-up 85mm portrait at night of Andre 'Lucky' Pierce, a lean 28-year-old laid-off mechanic, short fade, light stubble, tired watchful eyes, grease under his nails, canvas work jacket and clean tee, in a South Central alley under a sodium streetlight, looking at the camera.", prio=0)
HEROES = {"hero": "hero/hero", "marcus": "chars/marcus", "jojo": "chars/jojo"}
for who, ref in HEROES.items():
    pre = "" if who == "hero" else f"{who}_"
    base = "hero" if who == "hero" else "playable"
    for t, look in TIERS.items():
        for st, txt in [("", "neutral, looking at the camera"), ("_win", "winning big, a fierce grin, cash in hand"), ("_lose", "just lost, furious, head in hands")]:
            if who == "hero" and t == "t2" and st == "":
                continue
            add(f"{base}/{pre}{t}{st}", f"Same person as the reference photo (same face). Wardrobe tier {look}. Close-up portrait at night, {txt}.", refs={"image_1": ref}, prio=1)
        for h, txt in [("hands_shake","two hands cupped tightly around three white dice, shaking them, motion blur"),
                       ("hands_release","an open hand just releasing three dice into the air, motion blur")]:
            add(f"{base}/{pre}{t}_{h}", f"First-person view of the person's own hands and forearms, sleeves and jewellery of wardrobe tier {look}: {txt}.", refs={"image_1": ref}, post="cut768", prio=1, style="cut")
        for w, txt in [("worn","worn down after weeks of debt: heavy stubble, eye bags, thinner"),("wrecked","wrecked: gaunt, bloodshot eyes, unshaven, defeated")]:
            add(f"{base}/{pre}{t}_{w}", f"Same person as the reference photo (same face), wardrobe tier {look}, {txt}. Close-up portrait at night.", refs={"image_1": ref}, prio=5)
for a, txt in [("bruised","a bruised cheekbone and split lip"),("blackeye","a black eye"),("bandaged","a bandaged head and taped knuckles")]:
    add(f"hero/aftermath_{a}", f"Same man as the reference photo (same face), close-up portrait at night with {txt}, realistic, no blood or gore.", refs={"image_1":"hero/hero"}, prio=3)
for t in TIERS:
    for r, txt in [("blow","bringing cupped hands with three dice up to his mouth to blow on them for luck"),("snap","snapping his fingers over the dice for luck"),("count","counting a thick fan of won cash")]:
        add(f"hero/{t}_{r}", f"First-person view of Andre's own hands, sleeves and jewellery of wardrobe tier {TIERS[t]}: {txt}.", refs={"image_1":"hero/hero"}, post="cut768", prio=4, style="cut")
OUTFITS = {"coveralls":"mechanic coveralls with a name patch","church":"a church suit and tie","tracksuit":"a 90s track suit, no logos","pendleton":"a buttoned Pendleton flannel and creased khakis",
           "trench":"a long leather trench coat","satin":"a plain satin jacket with no logo","allwhite":"all-white tee, white jeans, white sneakers","allblack":"all-black outfit, black beanie"}
for o, look in OUTFITS.items():
    for st, txt in [("", "neutral, looking at the camera"), ("_win","winning, a fierce grin"), ("_lose","just lost, furious")]:
        add(f"hero/outfit_{o}{st}", f"Same man as the reference photo (same face) wearing {look}. Close-up portrait at night, {txt}.", refs={"image_1":"hero/hero"}, prio=6)
    add(f"hero/outfit_{o}_hands_shake", f"First-person view of Andre's hands cupped around three white dice, shaking, wearing the sleeves of {look}, motion blur.", refs={"image_1":"hero/hero"}, post="cut768", prio=6, style="cut")
for who, pre in [("hero",""),("marcus","marcus_"),("jojo","jojo_")]:
    base = "hero" if who=="hero" else "playable"
    for t in TIERS:
        first = "hero/hero" if (who=="hero" and t=="t2") else f"{base}/{pre}{t}"
        if who == "hero": continue  # hero tier clips are in the expansion job (anim/hero_*)
        for st in ["idle","win","lose"]:
            tail = first if st=="idle" else f"{base}/{pre}{t}_{st}"
            add(f"anim/{pre}{t}_{st}", {"idle":"Subtle loopable idle, breathing, glancing around; ends matching the start pose.","win":"Erupts celebrating then settles into the final pose.","lose":"Explodes in anger then settles into the final pose."}[st],
                model="kl", refs={"image": first, "tail_image_url": tail}, post="video_sq", prio=5)
for t in TIERS:
    first = "hero/hero" if t=="t2" else f"hero/{t}"
    for st in ["idle","win","lose"]:
        tail = first if st=="idle" else f"hero/{t}_{st}"
        add(f"anim/hero_{t}_{st}", {"idle":"Andre, subtle loopable idle: breathing, rubbing his jaw, glancing around; ends matching the start pose.","win":"Andre erupts celebrating, then settles into the final pose.","lose":"Andre explodes in frustration, then settles into the final pose."}[st],
            model="kl", refs={"image": first, "tail_image_url": tail}, post="video_sq", prio=2)
# expansion-era creditor/crew clips (idle/win/lose) for originals + crews
for c in ALL:
    if c in NEW3 or c in FAMILY: continue
    for st in ["idle","win","lose"]:
        tail = f"chars/{c}" if st=="idle" else f"chars/{c}_{st}"
        txt = {"idle": f"Subtle loopable idle: the person {C[c][2]}, glances around, breathing; ends exactly matching the starting pose.",
               "win": "The person erupts celebrating, then settles into the final pose.","lose":"The person explodes in anger, then settles into the final pose."}[st]
        add(f"anim/{c}_{st}", txt, model="kl", refs={"image": f"chars/{c}", "tail_image_url": tail}, post="video_sq", prio=2)

# ---------------- locations ----------------
LOC = {
 "alley":("a South Central back alley, cracked stucco wall with faded graffiti, chain-link fence","cracked damp asphalt with a concrete curb"),
 "liquorlot":("a corner liquor store parking lot with barred windows and green and red neon","stained asphalt with a faded parking line and a curb"),
 "chinatown":("a Chinatown basement gambling den under a bare bulb and red neon","chipped hexagonal tiles with a wooden baseboard"),
 "garage":("Pops' cluttered auto garage, a Lincoln on a lift, fluorescent tubes","oil-stained concrete with a steel-edged step"),
 "projects":("a projects courtyard stairwell with chalk marks","concrete with chalk marks and a step"),
 "laundromat":("the back lot of a laundromat by dryer vents","cracked concrete and linoleum by a step"),
 "handball":("a park handball court with chain-link","painted court concrete with lines"),
 "lariver":("the concrete LA River channel under a freeway, graffiti","sloped concrete with a trickle of water"),
 "barbershop":("a barbershop back room, clippers on the counter","worn checkerboard linoleum"),
 "motel":("a motel parking lot with an ice machine glow","asphalt with painted stall numbers"),
 "carwash":("a car wash bay, soap foam, coin box","wet grated concrete with foam"),
 "rooftop":("a tar-and-gravel rooftop with AC units and the downtown skyline","tar and gravel with a parapet edge"),
 "clubhouse":("a desert dive-bar biker clubhouse in the Antelope Valley, bikes outside","a sticky plank floor with peanut shells"),
 "precinct":("a precinct parking garage","oil-stained garage concrete with painted bay lines"),
 "tacolot":("a Boyle Heights taco-truck lot under string lights","cracked asphalt with napkins and bottle caps"),
 "docks":("a Long Beach container yard with cranes and sodium lights","scarred concrete with rust stains and a yellow line"),
 "chopshop":("a chop-shop bay with stripped cars","concrete strewn with metal shavings and a floor drain"),
 "venice":("a Venice boardwalk underpass by a skatepark, ocean haze","sandy concrete with skate wax marks"),
 "bingohall":("a church basement bingo hall after hours","speckled linoleum tiles"),
 "hills":("a Hollywood Hills mansion pool deck with city lights below","travertine pool-deck stone with a wet edge"),
 "poolhall":("a smoky Koreatown pool hall with green-shaded lamps","worn wooden floorboards by a pool table leg"),
 "backyard":("a Carson backyard party under string lights, a smoker grill","patchy grass and concrete patio"),
 "dealership":("an East Hollywood used-car dealership lot with pennant flags and floodlights","clean asphalt with painted price numbers"),
 "casino":("a Las Vegas casino back room, green felt and cigar smoke","patterned casino carpet"),
 "boxinggym":("a run-down boxing gym with a ring and heavy bags","scuffed rubber gym floor with tape marks"),
 "penthouse":("a penthouse above downtown LA, floor-to-ceiling windows","polished black marble"),
}
BASE12 = list(LOC)[:12]; TURF8 = list(LOC)[12:20]; NEW6 = list(LOC)[20:]
def intro(l): return f"loc/{l}_intro"
def floor(l): return f"loc/{l}_floor"
for l, (place, surf) in LOC.items():
    if l == "alley":
        add("loc/alley_intro", "Vertical 9:16 photo: a narrow South Central back alley at night, cracked stucco wall with faded graffiti, chain-link fence, a candy-blue 1964 Impala lowrider with headlights on cutting through haze, two figures in blue flannels and blue bandanas crouched by the wall with dollar bills on the ground, single orange sodium streetlight, palm trees against a smoggy sky.", aspect="9:16", post="intro", prio=0)
        continue
    add(intro(l), f"Vertical establishing photo of {place} at night, with a few people in it.", aspect="9:16", post="intro", prio=0)
    add(floor(l), f"Straight top-down photograph looking directly down at {surf}, a pool of overhead light in the centre, darker corners, the edge (curb/step/baseboard) along the bottom of the frame, centre clear and empty, small debris only near the edges, no people, no dice, no money.", post="floor", prio=0)
for l in LOC:
    add(f"loc/{l}_busy", "Same place, same camera angle as the reference, now crowded: a big street dice game in full swing, onlookers packed around, cash on the ground.", aspect="9:16", refs={"image_1": intro(l)}, post="intro", prio=5)
    add(f"loc/{l}_empty", "Same place, same camera angle as the reference, now abandoned and empty, trash blowing, one flickering light.", aspect="9:16", refs={"image_1": intro(l)}, post="intro", prio=5)
    add(f"loc/{l}_sky", f"Wide background plate of what you'd see beyond {LOC[l][0]} at night: the skyline, rooftops, power lines, palm trees, freeway or hills that fit the place, at eye level, no foreground people.", aspect="16:9", refs={"image_1": intro(l)}, post="wide", prio=5)
    for h, txt in [("xmas","decorated for Christmas: string lights on palm trees, a plastic Santa"),("july4","on the 4th of July: fireworks over the city, BBQ smoke"),("halloween","for Halloween / Dia de Muertos: costumes, jack-o'-lanterns, marigolds and candles where fitting")]:
        add(f"loc/{l}_{h}", f"Same place, same camera angle as the reference, {txt}.", aspect="9:16", refs={"image_1": intro(l)}, post="intro", prio=8)
for l in BASE12 + TURF8:
    for w, txt in [("dusk","at dusk with a purple-orange sky"),("dawn","at dawn in grey-pink light, empty"),("rain","in heavy night rain, reflections everywhere"),("fog","in thick marine-layer fog, lights haloed"),("heat","in a sweltering smoggy heatwave night, orange haze")]:
        add(f"loc/{l}_intro_{w}", f"Same place, same camera angle as the reference, now {txt}.", aspect="9:16", refs={"image_1": intro(l)}, post="intro", prio=4)
    add(f"loc/{l}_floor_rain", "Same surface from the same straight top-down angle as the reference, now soaked in rain: puddles, reflections, raindrop ripples, darker wet surface; centre still clear.", refs={"image_1": floor(l)}, post="floor", prio=4)
CREWTURF = {"blueset":"alley","redset":"liquorlot","lotus":"chinatown","pops":"garage","desertkings":"clubhouse","vice":"precinct","connect":"tacolot","docks":"docks","family":"dealership","venice":"venice","bingo":"bingohall","hills":"hills","ktown":"poolhall","carson":"backyard","vegas":"casino","gym":"boxinggym","vance":"penthouse","chopshop":"chopshop"}
for crew, l in CREWTURF.items():
    add(f"loc/{l}_takeover", "Same place, same camera angle as the reference, but a rival crew has taken it over: fresh spray-painted tags (illegible), different colours on the walls, strangers holding the spot.", aspect="9:16", refs={"image_1": intro(l)}, post="intro", prio=6)

# ---------------- crews: story pieces ----------------
BOSS = {"deuce":"alley","rook":"liquorlot","lau":"chinatown","pops":"garage","tank":"clubhouse","mulroney":"precinct","contador":"tacolot","sully":"docks","vic":"chopshop","spider":"venice","deacon":"bingohall","marty":"hills","kwon":"poolhall","tui":"backyard","garo":"dealership","sal":"casino","champ":"boxinggym","vance":"penthouse"}
AMT = {"deuce":"$500","rook":"$1,000","lau":"$2,500","pops":"$5,000"}
for b, l in BOSS.items():
    amt = AMT.get(b, "$3,000")
    add(f"story/iou_{b}", f"A crumpled handwritten IOU slip on ledger paper reading \"IOU {amt} — {b.upper()}\" in ballpoint, coffee stain, fold creases, lying on a dark table.", style="cut", post="intro_sq", prio=4)
    add(f"story/paid_{b}", "The person from the reference photo pockets a rubber-banded stack of cash and gives a curt nod, at their home turf at night.", aspect="9:16", refs={"image_1": f"chars/{b}"}, post="intro", prio=4)
    add(f"story/ending_bad_{b}", "Menacing night scene, no visible violence or weapons: the crew of the person in the reference photo closes in on the player in their home turf, headlights and silhouettes.", aspect="9:16", refs={"image_1": f"chars/{b}"}, post="intro", prio=4)
    add(f"story/hand_{b}", "Close-up of the reference person's hand reaching down into a street-dice pot to grab cash, rings and sleeves that match them, top-down.", refs={"image_1": f"chars/{b}"}, post="cut768", prio=5, style="cut")

# ---------------- props, world, ui ----------------
ITEMS = {"watch":"a scratched gold wristwatch","wallet":"a worn bulging black leather wallet","chain":"a gold rope chain","carkeys":"car keys on a ring with a small chrome chain-steering-wheel keychain",
 "pager":"a black 90s pager with a blank screen","walkman":"a cassette player with foam headphones","sneakers":"a pair of white leather high-top sneakers with no logos","ring":"a gold nugget ring",
 "jacket":"a folded black satin jacket with no logo","boombox":"a silver boombox","pinkslip":"a folded pink vehicle title paper with no legible text","scratchoff":"a partly scratched lottery ticket with no legible text",
 "grill":"a gold teeth grill","earrings":"diamond stud earrings in a palm","camera":"an instant camera","cigarbox":"a cigar box stuffed with cash",
 "lowrider":"a candy-blue 1964 Impala lowrider, three-quarter view","lease":"apartment lease papers with no legible text","goldwatch":"a heavy gold luxury watch with no brand","minkcoat":"a mink coat on a hanger",
 "cigarettes":"a crushed soft pack of cigarettes with no brand","fortyoz":"a 40oz bottle in a brown paper bag","mixtape":"a cassette with a handwritten label","buspass":"a worn transit pass with no legible text",
 "foodstamps":"a booklet of food coupons with no legible text","cross":"a small gold cross on a thin chain","medal":"an army medal with a faded ribbon","kidphoto":"a faded, creased early-90s wallet snapshot of a small kid at a birthday party, colour-shifted, bent corners"}
for i, d in ITEMS.items():
    add(f"items/{i}", d + ".", post="cut512", prio=3, style="cut")
    add(f"pawn/{i}", f"{d} on display behind scratched glass in a pawn shop case with a small paper price tag, fluorescent light, other junk blurred behind.", post="portrait", prio=6)
DICE = {"casino":"translucent red casino dice with white pips","bone":"carved bone dice with black pips","gold":"polished gold dice with black pips","jail":"hand-carved chipped soap-white dice with uneven pips","jade":"green jade dice with gold pips","evidence":"ivory dice inside a police evidence bag with a blank tag"}
for k, d in DICE.items():
    add(f"ui/dice_{k}_faces", f"Texture sheet: the six faces of {d} photographed perfectly flat and straight-on in a precise 3 columns by 2 rows grid with thin black gaps, first row 1, 2, 3 pips, second row 4, 5, 6 pips, standard pip layout, even soft light, no perspective.", aspect="3:2", post="tex", prio=3, style=False)
    add(f"items/dice_{k}", f"Three {d}.", post="cut512", prio=3, style="cut")
    add(f"pawn/dice_{k}", f"Three {d} on display behind glass in a pawn shop case with a paper price tag.", post="portrait", prio=6)
STAMPS = {"headcrack":("HEAD CRACK","deep red"),"trips":("TRIPS","sodium-orange"),"acedout":("ACED OUT","off-white"),"paid":("PAID","faded green"),"pastdue":("PAST DUE","deep red"),"broke":("BROKE","off-white"),
 "onetwothree":("1-2-3","deep red"),"nodice":("NO DICE","off-white"),"shootoff":("SHOOT OFF","orange"),"cocked":("COCKED","off-white"),"collected":("COLLECTED","red"),"push":("PUSH","off-white"),
 "tappedout":("TAPPED OUT","red"),"fiveoh":("5-0","blue and red"),"point":("POINT","orange"),"payday":("PAYDAY","green"),"houseeats":("HOUSE EATS","red"),"lastchance":("LAST CHANCE","red"),
 "raise":("RAISE","orange"),"call":("CALL","off-white"),"fold":("FOLD","off-white"),"allin":("ALL IN","red"),"pawned":("PAWNED","orange"),"caught":("CAUGHT","red"),"loaded":("LOADED","orange"),
 "jacked":("JACKED","red"),"lucky":("LUCKY","green"),"blackout":("BLACKOUT","off-white"),"vouched":("VOUCHED","green"),"sidebet":("SIDE BET","orange"),"loan":("LOAN","red"),"busted":("BUSTED","blue")}
for s, (w, col) in STAMPS.items():
    add(f"stamps/{s}", f"A grungy distressed rubber-stamp impression reading \"{w}\" in bold condensed capital letters inside a rough rectangular border, {col} ink with uneven coverage, speckles and broken edges, slightly rotated, centered on a pure solid black background, nothing else in frame.", aspect="16:9", post="luma", prio=3, style=False)
EMB = {"blueset":"a blue paisley-bandana shield","redset":"a red paisley shield","lotus":"a gold lotus","pops":"gold dice and a dollar sign","desertkings":"a winged wheel in desert colours","vice":"a cracked badge (fictional)",
 "connect":"scales over a ledger","docks":"an anchor with dice","family":"a car key and a wrench","venice":"a wave and a skull","bingo":"a bingo ball and a cross","hills":"a film reel and a palm",
 "ktown":"a cue ball and a tiger","carson":"a hibiscus and a ledger","vegas":"a playing card and a slot cherry","gym":"a boxing glove and a crown","vance":"a silver fountain pen over a signed contract"}
for e, d in EMB.items():
    add(f"emblems/{e}", f"A fictional embroidered patch showing {d}, worn and frayed, no real gang or club insignia, no text.", post="cut512", prio=3, style="cut")
    add(f"spotlight/{e}", f"Crew spotlight key art: the members of a fictional crew whose emblem is {d}, posed together at their turf at night, cinematic.", aspect="9:16", refs={"image_1": f"emblems/{e}"}, post="intro", prio=7)
PROPS = ["a styrofoam cup","a 40oz bottle in a paper bag","a crushed beer can","a takeout carton of fries","a paper plate of BBQ ribs","a lighter and a crushed cigarette pack","an ashtray made from a can","a bag of sunflower seeds",
         "a cassette tape","a pager","a rolled-up newspaper","a set of car keys","a milk crate","a boombox","a bottle of hot sauce"]
for i, p in enumerate(PROPS, 1):
    add(f"props/p{i:02d}", p + ", photographed from slightly above as if lying on the ground.", post="cut512", prio=5, style="cut")
DECALS = ["a chalk circle on asphalt","a broken rubber band","a spilled soda stain","a scatter of cigarette butts","a flattened bottle cap","a torn lottery ticket","an oil stain","a dropped penny","a wad of gum","a crumpled receipt","a puddle","sunflower seed shells"]
for i, p in enumerate(DECALS, 1):
    add(f"decals/d{i:02d}", f"Top-down view of {p}, flat on the ground.", post="cut512", prio=5, style="cut")
VFX = {"smoke":"wisps and puffs of cigarette smoke","rain":"falling rain streaks","sparks":"flying welding sparks","dust":"kicked-up dust puffs","glint":"small star-shaped light glints","money":"a few banknotes fluttering in mid-air"}
for k, d in VFX.items():
    add(f"vfx/{k}", f"A sprite sheet of {d}, many separate variations arranged in a loose grid on a pure black background, for compositing.", post="luma", prio=5, style=False)
LIGHTS = ["an anamorphic orange lens flare","a green neon glow","a red neon glow","a police light bar flash red and blue","a car headlight flare","a sodium streetlight bloom","a flickering fluorescent glow","a TV screen glow","a fire-barrel glow","a helicopter searchlight beam"]
for i, p in enumerate(LIGHTS, 1):
    add(f"light/l{i:02d}", f"{p} isolated on a pure black background, for screen-blend compositing.", aspect="16:9", post="lumawide", prio=5, style=False)
MAC = {"456":"three dice showing 4, 5 and 6","111":"three dice all showing 1","222":"three dice all showing 2","333":"three dice all showing 3","444":"three dice all showing 4","555":"three dice all showing 5","666":"three dice all showing 6",
       "p2":"a pair of 1s and a 2","p3":"a pair of 1s and a 3","p4":"a pair of 1s and a 4","p5":"a pair of 1s and a 5","p6":"a pair of 1s and a 6","ace":"a pair of 6s and a 1","123":"three dice showing 1, 2 and 3"}
for k, d in MAC.items():
    add(f"macro/{k}", f"Low macro photograph of {d} just landed on wet night asphalt, sodium light glinting, shallow depth of field, the pip counts exactly correct and clearly visible.", aspect="16:9", post="wide", prio=4)
VEH = ["pops","lau","deuce","rook","tank","mulroney","contador","sully","garo","spider","deacon","marty","kwon","tui","sal","champ"]
for b in VEH:
    add(f"cars/{b}", f"The signature car of {C[b][0]}: a period-correct 70s-90s car that fits them, three-quarter view, worn and real.", post="cut768", prio=5, style="cut")
    add(f"cars/{b}_parked", f"That same kind of car parked at night in {C[b][1]}.", aspect="16:9", refs={"image_1": f"cars/{b}"}, post="wide", prio=6)
for i, d in enumerate(["a boxy 80s sedan","a primer-grey Cutlass","a beat-up pickup","a taxi with no markings","a station wagon","a city bus at night"], 1):
    add(f"cars/traffic{i}", d + ", three-quarter view.", post="cut768", prio=6, style="cut")
for i, d in enumerate(["a black-and-white patrol car parked with lights off","a patrol car with lights flashing red and blue on a wet street","a patrol car rolling slowly past, spotlight on"], 1):
    add(f"story/police{i}", d + ", fictional markings, no legible text.", aspect="9:16", post="intro", prio=5)
add("story/mugshot_board", "A police booking height-chart board with a blank placard, harsh flash, empty, no legible text.", aspect="3:4", post="card", prio=5)
add("story/mugshot_andre", "Same man as the reference photo, a police booking photo against a height chart, holding a blank placard, harsh flash.", aspect="3:4", refs={"image_1":"hero/hero"}, post="card", prio=5)
for k, d in {"pitbull":"a scarred brindle pit bull sitting alert","pitbull_bark":"the same pit bull barking","pitbull_calm":"the same pit bull lying down, calm","cat1":"a skinny alley cat","cat2":"a black alley cat on a trash can","cat3":"an orange tabby stretching",
             "pigeons":"pigeons on a power line","crows":"two crows on a rooftop ledge","flock":"a small flock of pigeons taking off"}.items():
    add(f"animals/{k}", d + ".", refs={"image_1":"animals/pitbull"} if k.startswith("pitbull_") else {}, post="cut768", prio=6, style="cut")
add("map/city", "A large worn 1994 Los Angeles street-atlas fold-out map spread flat, coffee stains, creases, hand-drawn coloured circles and arrows marking crew territories, no legible street names.", aspect="16:9", post="tex", prio=4, style=False)
for n in ["southcentral","chinatown","venice","longbeach","boyleheights","glendale","ktown","carson","hollywood","inglewood","antelopevalley","downtown"]:
    add(f"map/{n}", f"A close-up page of a worn street atlas showing the {n} neighbourhood of LA, hand-drawn red circles, folds and stains, no legible text.", aspect="4:3", refs={"image_1":"map/city"}, post="tex", prio=5, style=False)
for t in TIERS:
    for r, txt in [("living","living room"),("kitchen","kitchen"),("bedroom","bedroom")]:
        add(f"apartment/{t}_{r}", f"Andre's apartment {txt} at night, furnished to match wealth tier {TIERS[t].split(':')[0]}.", aspect="9:16", post="intro", prio=6)
for k, d in {"tv":"a CRT TV glowing with static on a milk crate","fridge":"an open fridge, nearly empty, one beer","stash":"a loose floorboard pulled up over a hidden cash stash"}.items():
    add(f"apartment/{k}", d + ", close-up.", post="portrait", prio=6)
for i in range(1, 9):
    add(f"tutorial/step{i}", f"Old Man Earl, in his seventies with a flat cap, demonstrates street dice rule {i} of 8 on a porch stoop at night: dice in his weathered palm, close-up of his hands and face.", aspect="9:16", refs={"image_1":"chars/earl"}, post="intro", prio=5)
for i in range(11, 31):
    add(f"story/loading_{i:02d}", f"An atmospheric 1994 Los Angeles night vignette for a loading screen (number {i}): a small street detail tied to dice, money, cars, pagers, payphones, palms, churches or the freeway.", aspect="9:16", post="intro", prio=6)
for i in range(1, 25):
    add(f"avatars/a{i:02d}", f"Photorealistic close-up portrait of an ordinary Los Angeles adult in 1994 (avatar {i} of 24, vary age, gender and background), night street light, looking at the camera.", prio=7)
EPI = ["deuce","rook","pops","lau","kenny","tank","mulroney","contador","sully","vic","spider","deacon","marty","kwon","tui","garo","sal","champ","marcus","tasha"]
for c in EPI:
    for v, txt in [("good","years later, doing well, at peace"),("bad","years later, ruined or locked up, no gore")]:
        add(f"epilogue/{c}_{v}", f"Same person as the reference photo, aged a few years, {txt}, in a fitting place.", aspect="9:16", refs={"image_1": f"chars/{c}"}, post="intro", prio=7)
add("marketing/keyart_tall", "Movie-poster key art for a street dice game: Andre in the foreground clutching dice, the crews looming behind under sodium light, palms and helicopter light above, room at the top for a title.", aspect="9:16", refs={"image_1":"hero/hero"}, post="intro", prio=6)
add("marketing/keyart_wide", "Wide movie-poster key art: Andre crouched over a dice circle, rival crews around him, LA night skyline behind, room on the left for a title.", aspect="16:9", refs={"image_1":"hero/hero"}, post="wide", prio=6)
for i, d in enumerate(["three dice mid-air over wet asphalt with cash below","Andre's hands releasing dice in sodium light","a crowd around a dice game seen from above"], 1):
    add(f"marketing/thumb{i}", d + ", striking social thumbnail.", aspect="16:9", refs={"image_1":"hero/hero"} if "Andre" in d else {}, post="wide", prio=6)

# ---------------- legacy (rounds 1-2 items, so the queue covers everything) ----------------
H = {"image_1": "hero/hero"}
L = [
 ("ui/logo","The words \"DEAD MONEY\" in large ornate Old English blackletter lettering, chiselled worn gold leaf with chips and grime, warm orange light, centered on a pure solid black background.","16:9","luma",{},False),
 ("ui/hand_release","An open male hand just releasing three dice into the air, motion blur.","1:1","cut768",{},"cut"),
 ("ui/pockets","Two hands pulling out empty trouser pockets, lint falling.","1:1","cut768",{},"cut"),
 ("ui/bill","A single crumpled green banknote of fictional currency, no legible denominations or portraits.","1:1","cut512",{},"cut"),
 ("ui/cash_stack","A rubber-banded stack of worn fictional banknotes.","1:1","cut512",{},"cut"),
 ("ui/pawn_tag","A blank manila pawn tag with string.","1:1","cut512",{},"cut"),
 ("ui/map","A page of a worn 1990s street atlas of South LA with a few hand-drawn red circles, no legible street names.","4:3","tex",{},False),
 ("ui/icon","A single ivory die on wet night asphalt with sodium glow, square app icon composition.","1:1","portrait",{},True),
 ("ui/newspaper","A blank front page of a fictional 1994 newspaper with only the masthead \"LOS ANGELES COURIER\", empty columns and a photo box, flat scan.","3:4","tex",{},False),
 ("ui/flyer_1","A xeroxed street-party flyer texture with a blank centre, photocopy grain, staple holes.","3:4","tex",{},False),
 ("ui/flyer_2","A second xeroxed flyer texture, torn edges, tape marks, blank centre.","3:4","tex",{},False),
 ("ui/paper_torn","A long torn strip of off-white paper.","21:9","cut768",{},"cut"),
 ("ui/xerox_grain","A full-frame photocopy noise texture, grey toner speckle on white.","1:1","tex",{},False),
 ("ui/tape_corner","A torn piece of masking tape.","1:1","cut512",{},"cut"),
 ("ui/diff_easy","Dice on a sunny corner-store stoop.","4:3","wide",{},True),
 ("ui/diff_normal","Dice in a back alley at night.","4:3","wide",{},True),
 ("ui/diff_hard","Dice on a garage floor beside a cash stack and car keys, red light.","4:3","wide",{},True),
 ("ui/pawn_counter","A pawn shop counter with a scratched glass case full of jewellery and watches, fluorescent light.","16:9","wide",{},True),
 ("ui/dominoes","A flat top-down sheet of a full double-six domino set, ivory with black pips, 7 columns by 4 rows, straight-on.","16:9","tex",{},False),
 ("ui/domino_table","Top-down view of a worn laminate card table in a barbershop.","1:1","floor",{},True),
 ("ui/card_table","Top-down view of a folding card table in a church bingo hall.","1:1","floor",{},True),
 ("loc/crapswall_floor","Straight top-down photo of asphalt meeting a brick wall along the top edge, night light, centre clear.","1:1","floor",{},True),
 ("ui/engine_t1","Top-down view of a greasy 1964 Impala engine bay.","4:3","wide",{},True),
 ("ui/engine_t2","Top-down view of a greasy 1978 Cutlass engine bay.","4:3","wide",{},True),
 ("ui/tool_wrench","A greasy combination wrench.","1:1","cut512",{},"cut"),("ui/tool_ratchet","A worn socket ratchet.","1:1","cut512",{},"cut"),
 ("ui/tool_screwdriver","A flathead screwdriver with a cracked handle.","1:1","cut512",{},"cut"),("ui/tool_rag","An oily red shop rag.","1:1","cut512",{},"cut"),
 ("ui/cards/back","A bespoke playing-card back: ornate dice-and-palm-tree engraved pattern, worn, straight-on flat scan with rounded corners.","2:3","card",{},False),
 ("ui/cards/A_s","A bespoke gritty ace of spades with a skull-and-dice motif, engraved style, straight-on flat scan, rounded corners.","2:3","card",{},False),
 ("story/prologue","A pager buzzing on a motel nightstand, a 911 code glow, unpaid bills, dim light.","9:16","intro",{},True),
 ("story/raid","A police spotlight and red-blue lights flooding an alley, players scattering, cash flying.","9:16","intro",{},True),
 ("story/collect","A creditor's hand snatching a fold of cash from another hand, close-up at night.","9:16","intro",{},True),
 ("story/vig","A pen rewriting a bigger number on an IOU slip, the old number crossed out.","9:16","intro",{},True),
 ("story/torn_iou","Two hands tearing an IOU slip in half.","9:16","intro",{},True),
 ("story/pawnshop_intro","A barred-window pawn shop at night with a neon sign with no legible brand.","9:16","intro",{},True),
 ("story/payphone","A lone payphone under a streetlight, the cord dangling.","9:16","intro",{},True),
 ("story/caught_you","A rival grabbing Andre's wrist as loaded dice fall from his sleeve at a street dice game.","9:16","intro",H,True),
 ("story/caught_rival","Andre pointing at a rival's dice split open to show a hidden weight.","9:16","intro",H,True),
 ("story/war_1","Two crews in a tense night standoff across a street, no weapons visible.","9:16","intro",{},True),
 ("story/war_2","A second crew standoff in a parking lot, headlights on, no weapons visible.","9:16","intro",{},True),
 ("story/errand_envelope","Handing a thick envelope through a car window at night.","9:16","intro",{},True),
 ("story/errand_car","Picking up a car from a garage at night.","9:16","intro",{},True),
 ("story/errand_door","Watching a back door under a bare bulb.","9:16","intro",{},True),
 ("story/scuffle_shove","Two men shoving each other over a dice game, no punches landing, no blood.","9:16","intro",{},True),
 ("story/scuffle_flip","A milk crate dice table flipped over, cash flying, men stumbling back.","9:16","intro",{},True),
 ("story/scuffle_dragged","Two men hauling a third man away from a dice game.","9:16","intro",{},True),
 ("story/boarded_1","Boarded-up storefronts with illegible spray paint.","9:16","intro",{},True),
 ("story/burntlot","A burnt-out lot behind a chain-link fence.","9:16","intro",{},True),
 ("story/helicopter","A police helicopter searchlight sweeping rooftops, no legible markings.","9:16","intro",{},True),
 ("story/drive_cruise","Andre cruising in his candy-blue '64 Impala at night, streetlights sliding over the hood.","9:16","intro",H,True),
 ("story/drive_hop","The candy-blue '64 Impala hopping on hydraulics at a night intersection.","9:16","intro",{},True),
 ("story/drive_pulledover","Andre's hands on the steering wheel, police lights in the rear-view mirror.","9:16","intro",{},True),
 ("story/drive_parked","The candy-blue '64 Impala parked under a streetlight.","9:16","intro",{},True),
]
for id_, p, a, post, refs, st in L:
    add(id_, p, aspect=a, refs=refs, post=post, prio=2, style=st)
for k, (title, c) in {"K_s":("King of spades","pops"),"K_h":("King of hearts","lau"),"K_d":("King of diamonds","deuce"),"K_c":("King of clubs","rook"),
                    "Q_s":("Queen of spades","ree"),"Q_h":("Queen of hearts","kat"),"Q_d":("Queen of diamonds","mae"),"Q_c":("Queen of clubs","marisol"),
                    "J_s":("Jack of spades","tray"),"J_h":("Jack of hearts","kenny"),"J_d":("Jack of diamonds","jojo"),"J_c":("Jack of clubs","spider")}.items():
    add(f"ui/cards/{k}", f"A bespoke gritty engraved-style {title} playing card portraying the person in the reference photo, straight-on flat scan, rounded corners, aged.", aspect="2:3", refs={"image_1": f"chars/{c}"}, post="card", prio=4, style=False)
for d in ["1","5","10","20","50","100"]:
    for side in ["front","back"]:
        add(f"ui/bills/{d}_{side}", f"The {side} of a FICTIONAL {d}-unit banknote of an imaginary treasury: green-grey engraving, an invented anonymous figure and a palm-and-dice motif, clearly not a US bill design, no real seals or serials, flat straight-on, worn and creased.", aspect="21:9", post="tex", prio=3, style=False)
for t, d in {"t1":"stock and tired, faded paint, steel wheels","t2":"fresh candy-blue paint","t3":"candy-blue with gold wire rims and whitewalls","t4":"a full show car, hydraulics lifted in a three-wheel stance, murals and chrome"}.items():
    add(f"car/car_{t}", f"Andre's 1964 Impala lowrider, {d}, three-quarter view.", refs={} if t=="t1" else {"image_1":"car/car_t1"}, post="cut768", prio=3, style="cut")
    add(f"story/car_{t}_hop", f"Andre's 1964 Impala, {d}, hopping at night.", aspect="9:16", refs={"image_1":"car/car_t1"}, post="intro", prio=4)
for n, d in {"news_raid":"a police raid","news_bust":"a crew bust with men in cuffs","news_bigwin":"a crowd around a huge street dice win","news_war":"a crew standoff","news_fire":"a burnt-out lot","news_courthouse":"courthouse steps with reporters"}.items():
    add(f"story/{n}", f"A grainy black-and-white 1994 press photo of {d}.", aspect="4:3", post="wide", prio=4)
CROWD = {"bikekid":"a man in his twenties on a BMX bike","curlers":"a woman in her forties in hair curlers and a robe","oldman":"a man in his seventies with a small dog on a leash","homie1":"a young man in a flannel","homie2":"a young man in a white tee and a backwards cap with no logo","boombox":"a young woman carrying a boombox"}
for c, d in CROWD.items():
    add(f"crowd/{c}_neutral", f"Full-body standing {d}, watching something on the ground.", aspect="3:4", post="cut768", prio=3, style="cut")
    for s, txt in [("cheer","cheering wildly"),("groan","groaning, hands on head")]:
        add(f"crowd/{c}_{s}", f"Same person as the reference, full body standing, {txt}.", aspect="3:4", refs={"image_1": f"crowd/{c}_neutral"}, post="cut768", prio=4, style="cut")
for b, d in {"headcrack":"three dice showing 4-5-6","trips":"three matching dice","pinkslip":"a tiny car","survivor":"a police light","allin":"a stack of chips","comeback":"a phoenix","hustler":"a magnifying glass","loaded":"a weighted die",
             "whale":"a money bag","regular":"a milk crate","debtfree":"a broken chain","kingpin":"a crown","broke":"empty pockets","loyal":"a handshake","legend":"a crown of dice"}.items():
    add(f"badges/{b}", f"A chunky gold chain pendant charm shaped like {d}.", post="cut512", prio=4, style="cut")
for e, d in {"jacked":"a masked stick-up crew robbing a dice game, guns not pointed at camera, no violence","rollup":"a rival crew's car rolling up slowly","icecream":"an ice cream truck stopping by a dice game at night","dogs":"loose neighbourhood dogs barking at a dice circle",
             "blackout":"a streetlight dying, flashlights on the dice game","sprinklers":"lawn sprinklers soaking a dice game","foundmoney":"a twenty blowing across asphalt","vouch":"an older man vouching for Andre to a crew","lockedup":"a creditor in cuffs being put in a squad car"}.items():
    add(f"story/event_{e}", d + ".", aspect="9:16", post="intro", prio=4)
for e, d in {"windshield":"Andre's Impala with its windshield smashed","apartment":"his apartment trashed","watch":"a smashed watch on asphalt","tires":"slashed tyres on his Impala","er":"an ER waiting room, an ice pack and hospital bracelet"}.items():
    add(f"story/aftermath_{e}", d + ", no blood or gore.", aspect="9:16", post="intro", prio=4)
for e, (a, b) in {"shark":("Andre in Pops' garage chair counting markers","Andre at a door collecting from a scared man"),"flip":("Andre in an interrogation room with a vice detective","Andre walking out of a precinct, everyone watching"),
                  "skiptown":("Andre at a Greyhound station at dawn with one bag","a bus window, LA receding"),"takeover":("Andre at the head of a crew's table","a crew deferring to Andre at a cookout"),"loseall":("Andre asleep on a bus bench","a pawn shop window holding his whole life")}.items():
    add(f"story/ending_{e}_1", a + ".", aspect="9:16", refs=H, post="intro", prio=5)
    add(f"story/ending_{e}_2", b + ".", aspect="9:16", refs=H if "Andre" in b else {}, post="intro", prio=5)
add("story/ending_good", "A lone young man seen from behind walking away down an empty wet street toward the dawn.", aspect="9:16", post="intro", prio=2)
for i in range(1, 11):
    add(f"story/loading_{i:02d}", f"An atmospheric 1994 Los Angeles night vignette for a loading screen (number {i}).", aspect="9:16", post="intro", prio=6)
for t, d in {"t1":"stripped bare, mattress on the floor","t2":"a modest one-bedroom","t3":"nice, new TV and leather couch","t4":"a lavish penthouse-style apartment"}.items():
    add(f"story/apartment_{t}", f"Andre's apartment, {d}, at night.", aspect="9:16", post="intro", prio=4)

# ---------------- kling: places, story, opener ----------------
for l in LOC:
    add(f"anim/loc_{l}", "Living loop of this place at night: neon flicker, smoke drifting, distant traffic lights moving, subtle camera stillness; ends matching the start.", model="kl", refs={"image": intro(l), "tail_image_url": intro(l)}, post="video_tall", prio=6)
STORY_CLIPS = ["story/prologue","story/raid","story/ending_good","story/ending_bad_pops","story/ending_bad_deuce","story/ending_bad_rook","story/ending_bad_lau","story/marcus_leverage","story/tasha_leaves","story/jojo_betrayal",
               "story/collect","story/vig","story/torn_iou","story/caught_you","story/caught_rival","story/war_1","story/war_2","story/drive_pulledover",
               "story/event_jacked","story/event_rollup","story/event_icecream","story/event_dogs","story/event_blackout","story/event_sprinklers","story/event_foundmoney","story/event_vouch","story/event_lockedup",
               "story/aftermath_windshield","story/aftermath_apartment","story/payphone"]
for s in STORY_CLIPS:
    add(f"anim/{s.split('/')[1]}", "Bring this still to life as a slow cinematic motion-comic shot: subtle movement of people, smoke, rain or lights, slight camera push-in.", model="kl", refs={"image": s}, post="video_tall", prio=6)
for i, s in enumerate(["story/title_wide","story/drive_cruise","macro/456","loc/alley_intro"], 1):
    add(f"anim/opener_{i}", "Slow cinematic title-sequence shot: gentle push-in, drifting haze, flickering light.", model="kl", refs={"image": s}, post="video_wide" if s in ("story/title_wide","macro/456") else "video_tall", prio=5)

with open(os.path.join(os.path.dirname(__file__), "tasks.jsonl"), "w") as f:
    seen = set()
    for t in T:
        if t["id"] in seen: continue
        seen.add(t["id"]); f.write(json.dumps(t) + "\n")
print(len(seen), "tasks;", sum(1 for t in T if t["model"]=="nb"), "stills,", sum(1 for t in T if t["model"]=="kl"), "clips")
