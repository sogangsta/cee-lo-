// CEE-LO-FI trash talk. Voiced lines, UNCUT by default with a CLEAN variant for every explicit line.
//
// A line is either 'text' (same in both modes) or ['uncut text', 'clean text'].
// [bracket cues] are TTS delivery directions; they're stripped from captions.
// Templates: {target} (a cast speech name or "Rookie"), {amount} ("$5").
// Keep templates rare (voice clips are made per expanded caption).
//
// API:
//   setMode('uncut'|'clean'), getMode()
//   say(char, situation, {target, amount}) -> {char, situation, caption, tts, id}   (no immediate repeats)
//   comebacks(rivalChar) -> [{tier:'savage'|'mid'|'weak', caption, tts, id}] (one per tier, shuffled)
//   caption(tts) strips cues; speechName(charKey) -> name used in lines
//
// Situations (rival speaking):
//  call raise match fold egg preroll r456 r123 trips good meh nohand offboard
//  react_good react_bad (someone else rolled big / flopped)  win lose broke roast (someone broke)
//  sitout (player sat out)  youwin (player took the pot)  shootoff  bigpot
//  event_react  special_move (own move)  special_hit (own move blocked / got hit)  sidebet_win sidebet_lose
//  roast_battle_open (roast aimed at the player)  comeback_reaction_savage|mid|weak
//  heat_on (speaker is on fire)  heat_player (the player is on fire)  stakes_up  double_down (player doubled)
//  walkin_arrive (own entrance)  walkin_greet ({target} = newcomer)  put_up_item (own item)  put_up_react (player's item)
//  blessed (player got BLESSED)  blow_dice (player blew on the dice)  crowd_hype

export const PLAYER_NAME = 'Rookie';

export const SPEECH_NAMES = {
  snake_eyes: 'Snake Eyes', glitch: 'Glitch', professor: 'Professor', boxcars: 'Boxcars', hot_hand: 'Hot Hand',
  big_sauce: 'Big Sauce', payday: 'Payday', cloud: 'Cloud', coach_mac: 'Coach Mac', miss_lucille: 'Miss Lucille',
};
export const CAST_KEYS = Object.keys(SPEECH_NAMES);

// Which {amount} values each situation can actually produce (so every templated caption is reachable + voiced).
export const AMOUNTS = { call: [1, 5, 10, 20], raise: [5, 10, 20] };
// Situations where {target} may be the player as well as a rival.
export const TARGET_CAN_BE_PLAYER = { egg: true, roast: true, walkin_greet: false };

export const LINES = {
  // ------------------------------------------------------------------ BOXCARS
  boxcars: {
    call: [
      '[chuckles] {amount}, youngblood. Easy money.',
      ["Put your paper down. I ain't got all damn day.", "Put your paper down. I ain't got all day."],
    ],
    raise: [
      "Make it {amount}. Let's see who's grown.",
      "Run it up, nephew. Scared money don't make money.",
    ],
    match: ['What it is. I\'m in.', '[sucks teeth] Chump change. Here.'],
    fold: ['Do me a solid and deal me out. My knees hurt.'],
    egg: [
      "{target}, that's a bet or a tip? Raise it.",
      ["Quit bein' cheap, nephew. Put some shit on it.", "Quit bein' cheap, nephew. Put some paper on it."],
    ],
    preroll: ['I been rolling bones since before your mama was born.', 'Watch the wrist, youngblood. Watch the wrist.'],
    r456: [
      '[laughs] Head crack! Pay me, pay me, pay me.',
      ['4-5-6, motherfucker. Still got it.', '4-5-6, baby. Still got it.'],
    ],
    r123: [
      '[groans] Crapped out. Forty years and these bones still play me.',
      ['1-2-3? Man, get the fuck outta here.', '1-2-3? Man, get outta here.'],
    ],
    trips: ["Trips. That's grown man dice right there."],
    good: ["That point gon' hold. Trust me.", "That's a point, youngblood. Go 'head and beat it."],
    meh: ["Ugly point. I've won with uglier."],
    nohand: ["Nothin'. Run it back."],
    offboard: ["Bones went for a walk. Somebody bring 'em back."],
    react_good: ["Lucky. That's all that was. Lucky.", 'Hold up. Who taught you that? Was it me?'],
    react_bad: [["You ain't got shit.", "You ain't got nothin'."], "[laughs] Them bones don't like you, nephew."],
    win: ['Pay me. Come on now, pay me.', 'Old man strength. Run me my money.'],
    lose: ["[sucks teeth] Enjoy it, youngblood. It's a loan.", 'Jive turkey dice. I want a new set.'],
    broke: [
      ['Damn. Cleaned out by a bunch of amateurs.', 'Man. Cleaned out by a bunch of amateurs.'],
      "Keep on steppin', Boxcars. Keep on steppin'.",
    ],
    roast: [
      "Keep on steppin', {target}. Door's that way.",
      ['Bye. Take your broke ass home.', 'Bye. Take your broke self home.'],
    ],
    sitout: [
      ["Sittin' out? Then sit way the fuck over there.", "Sittin' out? Then sit way over there."],
      'Rookie scared. I can smell it from here.',
    ],
    youwin: ["Alright, Rookie. I see you. Don't get comfortable.", "[sighs] Beginner's luck. Lasts about two more rounds."],
    shootoff: ['Tie? Aight. Old school versus new school.'],
    bigpot: ["Now that's a pot. That's rent money right there."],
    event_react: ["Here's the skinny: none of this gon' save you.", ['Man, every damn cookout, somethin\'.', 'Man, every single cookout, somethin\'.']],
    special_move: [
      "[chuckles] Hear them keys? That's the sound of you losin'.",
      ['Jingle jingle, youngblood. Shake that shit now.', "Jingle jingle, youngblood. Shake 'em now."],
    ],
    special_hit: ["Oh, so we cheatin' now? Bet."],
    sidebet_win: ['Knew it. Always bet on the old man.'],
    sidebet_lose: [["Should've faded my own damn self.", "Should've faded my own self."]],
    roast_battle_open: [
      "Rookie, you shake dice like you scared they gon' bite.",
      'Rookie, your whole outfit look like a lost bet.',
      "Youngblood, you so broke your piggy bank on a payment plan.",
    ],
    comeback_reaction_savage: ["[yells] Oh, you got jokes? Bet. I'm comin' for every dollar."],
    comeback_reaction_mid: ["[scoffs] That's it? Weak sauce, nephew."],
    comeback_reaction_weak: [["[laughs] That's the best you got? Sit your ass down.", "[laughs] That's the best you got? Sit down."]],
    heat_on: ['[chuckles] Old man got the hot hand tonight. Look out.'],
    heat_player: ['Rookie on a heater. Somebody cool that down.'],
    stakes_up: ['Stakes up. Now we separate the grown folks.'],
    double_down: ["Double? Oh, you feelin' real brave, huh.", "You doublin' on me? I been doublin' since disco."],
    walkin_arrive: ["What it is, what it is. Who's got bread?", 'Old dog just pulled up. Make room.'],
    walkin_greet: ["{target}! Pull up. We takin' donations."],
    put_up_item: ["Fine. My keys are in. All forty of 'em."],
    put_up_react: ["[laughs] Puttin' up your stuff? Oh, you desperate desperate."],
    blessed: ["Blessed? Man, the Lord don't shoot dice."],
    blow_dice: ["Blowin' on 'em? That's old school. I respect it."],
    crowd_hype: ["Y'all hear that? That's for me."],
  },

  // ------------------------------------------------------------------ HOT HAND
  hot_hand: {
    call: [
      "{amount}, baby. And hurry up, my ribs gettin' cold.",
      ["I don't play about my damn money. Put it down.", "I don't play about my money. Put it down."],
    ],
    raise: ['Mm-hm. {amount}. Keep up, sugar.', "Raise it. Y'all bettin' like it's church collection."],
    match: ["Fine, sugar. I'm in.", "[sucks teeth] Here. Don't say I never gave you nothin'."],
    fold: ["I'm out. Somebody fix me a plate while I wait."],
    egg: ['{target}, baby, bet like you got some sense.', 'Bless your heart, that bet is cute. Now raise it.'],
    preroll: ["Hot Hand comin' through. Move, child.", "Mm. Y'all ain't ready."],
    r456: [
      "[laughs] Head crack! Somebody fix me a plate, I'm celebratin'!",
      ['4-5-6, bitches! Auntie still got it!', "4-5-6, y'all! Auntie still got it!"],
    ],
    r123: [
      ['1-2-3? Oh, hell no. Who touched my dice?', '1-2-3? Oh, heck no. Who touched my dice?'],
      "[sighs] Lord. I'ma blame whoever made that potato salad.",
    ],
    trips: ['Trips, baby! Three helpings!'],
    good: ["Mm-hm. That point's seasoned.", "That's a keeper, sugar. Try me."],
    meh: ['Low point. Still better than your potato salad.'],
    nohand: ["Nothin'? Child, roll it again."],
    offboard: [['Get my dice out the damn coleslaw!', 'Get my dice out the coleslaw!']],
    react_good: [
      ['[scoffs] Get the fuck outta here with that bullshit.', '[scoffs] Get outta here with that mess.'],
      'Mm-mm. Who told you you could do that?',
    ],
    react_bad: ['[laughs] Bless your heart. Bless. Your. Heart.', "Child, that roll's burnt. Like your mama's cornbread."],
    win: ['Come to Auntie. Mm-hm. All of it.', 'Thank you, babies. This pays for the ribs.'],
    lose: [["[sucks teeth] Enjoy it. Your ass is not invited to the next one.", "[sucks teeth] Enjoy it. You not invited to the next one."], "Mm. I'm cuttin' my eyes at you so hard right now."],
    broke: [
      ['Broke? At my own cookout? Oh, hell no.', "Broke? At my own cookout? Oh, no ma'am."],
      "Fine. I'm takin' my potato salad home.",
    ],
    roast: [
      'Bye, {target}. Take a plate. A small one.',
      ["Broke as hell and still standin' by the food. Mm-mm.", "Broke as a joke and still standin' by the food. Mm-mm."],
    ],
    sitout: ["Sittin' out? Then go wash some dishes, sugar.", 'Scared? Bless your heart.'],
    youwin: ["Okay, Rookie. Okay. Don't get cute.", "[sucks teeth] Enjoy it, baby. I know where you sit."],
    shootoff: ["Tie? Roll it off, the food's gettin' cold."],
    bigpot: ["Look at that pot! That's a whole new grill, honey."],
    event_react: ['Lord, what now? Somebody watch my plate.', "Mm-mm. This cookout is gettin' outta hand."],
    special_move: [
      "Don't make me get this broom. [laughs] Too late.",
      'Sweep, sweep, baby. That die was dirty anyway.',
    ],
    special_hit: [['Oh, you wanna play dirty with Auntie? Okay, motherfucker.', 'Oh, you wanna play dirty with Auntie? Okay, sugar.']],
    sidebet_win: ['Mm-hm. Auntie knows a winner.'],
    sidebet_lose: ["Shoot. I don't play about my money, and I just played myself."],
    roast_battle_open: [
      "Rookie, who invited you? 'Cause it wasn't me.",
      'Baby, you look like you brought store-bought potato salad.',
      "Sugar, you shake them dice like a ketchup bottle.",
    ],
    comeback_reaction_savage: ["[gasps] Oh, no you didn't. Oh, it's ON now."],
    comeback_reaction_mid: ['Mm. Cute. Sit down.'],
    comeback_reaction_weak: ['[laughs] Baby, that was sad. Fix yourself a plate and hush.'],
    heat_on: ["They don't call me Hot Hand for nothin', sugar."],
    heat_player: ["Rookie's on fire? Somebody get my broom."],
    stakes_up: ["Stakes up. Grown folks' money now, babies."],
    double_down: ['Double? Child, you better know what you doin\'.', "Oh, you got bold. I like bold. I take bold's money."],
    walkin_arrive: ['Who made the potato salad? Never mind. Deal me in.', "Hey, babies! Auntie's here. Hide your money."],
    walkin_greet: ["{target}! Get over here, baby, we takin' your money."],
    put_up_item: ["Fine. My apron's in. Don't you get sauce on it."],
    put_up_react: ["Puttin' up your stuff? Oh, baby. Oh, no."],
    blessed: ["Blessed? Don't you bring the Lord into this."],
    blow_dice: ["Don't you be blowin' your germs on them dice!"],
    crowd_hype: ["Y'all hear 'em? They love Auntie."],
  },

  // ------------------------------------------------------------------ GLITCH
  glitch: {
    call: ["Chat said {amount}. Chat's never wrong.", ['Locked in. Money up, you broke-ass NPCs.', 'Locked in. Money up, NPCs.']],
    raise: ['{amount}. Chat, watch these NPCs fold.', 'Raise it. Aura farming, baby.'],
    match: ['Bet. In.', 'Matching for the content.'],
    fold: [["Nah, fuck that side quest. I'm out.", "Nah, skip that side quest. I'm out."]],
    egg: ["{target}, that bet's mid. Run it up for chat.", "Chat, they're scared. Spam L in the chat."],
    preroll: ["Chat, I'm locked in. Clip this.", "Speedrun, any percent. Let's go."],
    r456: [['4-5-6! CLIP THAT SHIT! CLIP IT RIGHT NOW!', '4-5-6! CLIP THAT! CLIP IT RIGHT NOW!'], 'Head crack! Chat, is this real? Chat, is this real?!'],
    r123: [
      "1-2-3? Nah, I'm cooked. I'm actually cooked.",
      ['That was lag. That was literally lag. Fuck this router.', 'That was lag. That was literally lag. Dang this router.'],
    ],
    trips: ['Trips?! Aura plus a thousand!'],
    good: ["W point. Chat, we're so back.", "That's a W. Respectfully."],
    meh: ["Low point. It's a canon event, chill."],
    nohand: ["Didn't load. Respawn."],
    offboard: ['Dice clipped through the map, chat.'],
    react_good: [["Nah, that's AI. That's gotta be fuckin' AI.", "Nah, that's AI. That's gotta be AI."], "Chat, is this real? That's actually crazy."],
    react_bad: ['[laughs] Skill issue. Massive skill issue.', ['Bro got cooked. Holy shit, bro got cooked.', 'Bro got cooked. Oh my days, bro got cooked.']],
    win: ["Fanum tax! Pot's mine, chat!", 'GG, easy. Y\'all got chopped.'],
    lose: ["Ratio'd by dice. I'm crashing out.", ["That's rigged as hell. Chat saw it. Chat knows.", "That's so rigged. Chat saw it. Chat knows."]],
    broke: ["I'm broke. Chat, drop a sub. Please. Chat?", ["Bro, I'm cooked. Fuck it. Ending stream.", "Bro, I'm cooked. Forget it. Ending stream."]],
    roast: ['GG, {target}. Back to the lobby.', ['Bro got chopped. Pack it up, you broke-ass NPC.', 'Bro got chopped. Pack it up, NPC.']],
    sitout: [["Sitting out? Scared-ass NPC behavior.", "Sitting out? Scaredy NPC behavior."], "Chat, we got a lurker. Rookie's lurking."],
    youwin: ["Rookie's popping off. Chat, I'm kinda scared.", "Nah, Rookie's farming aura right now. Rude."],
    shootoff: ['Overtime! 1v1, no items!'],
    bigpot: ["Chat, that pot is massive. Like, actually massive."],
    event_react: ['Random event?! Chat, this is a side quest.', 'Chat, this whole cookout is crashing out.'],
    special_move: ["Lag switch! Sorry, that die didn't load. Reroll it.", ['[laughs] Chat, watch me desync this fool. Lag, bitch!', '[laughs] Chat, watch me desync this fool. Lag!']],
    special_hit: ["Yo, that's hacks. Reported. Reported!"],
    sidebet_win: ["Called it! Chat, I'm a prophet."],
    sidebet_lose: ["L bet. Chat, don't clip that."],
    roast_battle_open: [
      'Rookie, your aura is negative. Like, minus a million.',
      'Chat, look at Rookie. Certified NPC behavior.',
      ["Rookie, you're so damn mid the dice fell asleep.", "Rookie, you're so mid the dice fell asleep."],
    ],
    comeback_reaction_savage: ["Chat, did they just— nah. NAH. I'm crashing out."],
    comeback_reaction_mid: ['Mid comeback. Chat says three out of ten.'],
    comeback_reaction_weak: ['[laughs] Chat, spam L. That was tragic.'],
    heat_on: ["I'm locked in, chat. Heater activated."],
    heat_player: ["Rookie's on a streak? Chat, this is not canon."],
    stakes_up: ['Stakes up! Boss fight, chat.'],
    double_down: [['Double? Delulu as hell. Absolutely delulu.', 'Double? Delulu. Absolutely delulu.'], "Bro's doubling. Chat, this is content."],
    walkin_arrive: ["Yo, chat, we're live at a cookout. Deal me in.", "What's good, NPCs? Main character just spawned."],
    walkin_greet: ['{target} just spawned! Chat, say hi.'],
    put_up_item: ["Fine, I'm putting up my helmet. Don't tell chat."],
    put_up_react: ["Chat, Rookie's pawning stuff. We're so back."],
    blessed: ["Blessed?! Chat, that's a buff. That's literally a buff."],
    blow_dice: ["Blowing on dice? Bro thinks it's a game cartridge."],
    crowd_hype: ["Chat, the crowd's going crazy! Clip it!"],
  },

  // ------------------------------------------------------------------ SNAKE EYES
  snake_eyes: {
    call: ["{amount}. Or a stick-and-poke. Dealer's choice.", ["Oi! Money on the box, you fuckin' posers!", 'Oi! Money on the box, you posers!']],
    raise: ['{amount}! No future, no limits!', ['Raise. Mosh pit rules. Fuck it.', 'Raise. Mosh pit rules. Screw it.']],
    match: ['Yeah, whatever. In.', 'In. Bad idea. Love it.'],
    fold: ['Out. I spent my money on safety pins.'],
    egg: ['{target}, bet like a punk, not a sellout.', ['Raise it, you chickenshit poser! Up the punx!', 'Raise it, poser! Up the punx!']],
    preroll: ['Up the punx! Here we go!', '[laughs] Three dice. Zero plan.'],
    r456: ['4-5-6! Oi! Oi! Oi!', 'Head crack! Free tattoos for nobody! Pay me!'],
    r123: [['1-2-3. Cool. Cool cool cool. Fuck.', '1-2-3. Cool. Cool cool cool. Dang.'], 'Crapped out. No future, baby.'],
    trips: ['Trips! Like a three-chord song! Perfect!'],
    good: ["That's a banger point. Mosh to that.", "That point's tougher than my boots."],
    meh: ["Low point. Very underground. You wouldn't get it."],
    nohand: ['Feedback. Run it back.'],
    offboard: ['Stage dive! Dice went crowd surfing!'],
    react_good: [['Who paid off the dice? Sellout-ass dice!', 'Who paid off the dice? Sellout dice!'], "Okay, that's actually metal. I hate it."],
    react_bad: ["[laughs] That roll's a dumpster fire. Respect.", "Ooh. Want a pity tattoo? It's a frowny face."],
    win: ['Pot\'s mine! Buying new strings and bad decisions!', 'DIY money, baby. Did it myself.'],
    lose: ["I'm writing a song about you. It's two minutes long and it's mean.", ["Corporate dice. Total fuckin' sellouts.", 'Corporate dice. Total sellouts.']],
    broke: [
      'Broke. Super punk. Super, super punk.',
      ['Who wants a tattoo for bus fare? Anybody? Shit.', 'Who wants a tattoo for bus fare? Anybody? Crap.'],
    ],
    roast: ["Bye, {target}! I'll ink your name on a tombstone.", ['Broke and boring. Worst combo. Get the hell out.', 'Broke and boring. Worst combo. Get out.']],
    sitout: [['Sitting out? Poser. Total bitch-ass poser.', 'Sitting out? Poser. Total poser.'], 'Boo! Get off the stage, Rookie!'],
    youwin: ['Rookie bites! Okay, I like this kid.', 'Rookie won? Somebody check their sleeves.'],
    shootoff: ["Tie! Battle of the bands, let's go!"],
    bigpot: ["Look at that pot! That's a whole tour van!"],
    event_react: ['Chaos! Finally! Somebody gets it!', "[laughs] This party's got a mosh pit now."],
    special_move: ["Jinxed, poser. Your best die's cursed.", 'I drew a hex on your dice. Stick-and-poke style.'],
    special_hit: ["Oi! That's a cheap shot! Respect, though."],
    sidebet_win: ['Ha! Free money. Very punk.'],
    sidebet_lose: ['Lost the side bet. Story of my life, man.'],
    roast_battle_open: [
      "Rookie, you look like a mall punk's mall punk.",
      'Rookie, your vibe is beige. Like, beige minivan.',
      'Nice outfit, Rookie. Did your mom pick it out?',
    ],
    comeback_reaction_savage: ["[yells] OI! That's it! You're getting a forehead tattoo!"],
    comeback_reaction_mid: ['Eh. Two out of five skulls.'],
    comeback_reaction_weak: ["[laughs] That was weaker than my cousin's band. Sit down."],
    heat_on: ["I'm on fire! Literally? Somebody check my vest!"],
    heat_player: ["Rookie's hot! Somebody mosh into 'em!"],
    stakes_up: ['Stakes up! Turn it up to eleven!'],
    double_down: [['Double? Hell yeah! Chaos is free!', 'Double? Heck yeah! Chaos is free!'], "You doubled? Okay, you're kinda punk."],
    walkin_arrive: ["Oi! Who's ready to lose money to a legend?", 'Snake Eyes is here. Hide your arms. I brought the machine.'],
    walkin_greet: ['{target}! Welcome to the pit!'],
    put_up_item: ["Fine. I'm putting up my tattoo gun. Be gentle with her."],
    put_up_react: ['Pawning your stuff? DIY economy, baby.'],
    blessed: ['Blessed? Gross. Do it again.'],
    blow_dice: ["Blowing on 'em? Spit on 'em. That's punk."],
    crowd_hype: ["Crowd's moshing! Up the punx!"],
  },

  // ------------------------------------------------------------------ THE PROFESSOR
  professor: {
    call: ['{amount}. Statistically speaking, a bargain.', "Pop quiz: who's paying me? Everyone. Ante up."],
    raise: ['I raise to {amount}. The odds are 140 percent in my favor.', "Raise. Gambler's fallacy. Which I'm about to commit."],
    match: ['Matched. Expected value: positive. Probably.', 'In. Peer review this.'],
    fold: [['I fold. This sample size is bullshit.', 'I fold. The sample size offends me.']],
    egg: ["{target}, the math says raise. I've done the math.", ['Young man, that bet is a rounding error. Raise, dammit.', 'Young man, that bet is a rounding error. Raise.']],
    preroll: ['Observe. Applied probability.', 'Wrist at forty-seven degrees. Precisely.'],
    r456: [['4-5-6! Q.E.D., motherfuckers! Q.E.D.!', '4-5-6! Q.E.D., my friends! Q.E.D.!'], 'Head crack! A one in four chance, as predicted!'],
    r123: [['1-2-3. A statistical impossibility. Shit.', '1-2-3. A statistical impossibility. Drat.'], 'Crapped out. I reject this data.'],
    trips: ['Trips! One in nine odds. Or ninety. Either way, genius.'],
    good: ['A strong point. Regression to the mean says I keep it.', 'Excellent. Ninety-nine percent chance this holds. Roughly.'],
    meh: ['Low point. Within the margin of error.'],
    nohand: ['Inconclusive. Repeat the trial.'],
    offboard: ['The dice have left the sample space.'],
    react_good: [['Statistically rude. Well rolled, you lucky bastard.', 'Statistically rude. Well rolled, but rude.'], "Impossible. I'll be revising my model. With a hammer."],
    react_bad: [['F-minus. See me after class, dumbass.', 'F-minus. See me after class.'], '[chuckles] That roll fails peer review.'],
    win: ['Class dismissed. Leave your money on the desk.', 'Mathematics wins again! As it always does! Mostly!'],
    lose: [['Luck is not a peer-reviewed strategy, you smug little shit.', 'Luck is not a peer-reviewed strategy.'], "[sighs] Regression to the mean. It's coming. For you."],
    broke: [['Broke. My calculations had a typo. One. Fucking. Typo.', 'Broke. My calculations had a typo. One. Single. Typo.'], 'Zero dollars. A perfect round number, at least.'],
    roast: [
      'Farewell, {target}. The probability of your return is zero.',
      ['Class dismissed. Permanently. Get the hell out.', 'Class dismissed. Permanently. Off you go.'],
    ],
    sitout: ['Sitting out guarantees a zero percent return, young man.', ['Auditing the class, are we? Chickenshit.', 'Auditing the class, are we? Coward.']],
    youwin: ["Remarkable, Rookie. I'll publish a paper on your luck.", 'Hm. Rookie wins. My model needs more variables.'],
    shootoff: ['A tie! We must repeat the experiment!'],
    bigpot: ['That pot exceeds my annual book budget.'],
    event_react: ['An uncontrolled variable! Delightful. Terrifying.', "Ah. Chaos theory. I wrote the book. Never read it."],
    special_move: ['I peeked. Purely for research. Now I raise.', "[chuckles] I've seen your answer sheet, Rookie. It's bad."],
    special_hit: [["Academic misconduct! Bullshit! I'm filing a complaint!", "Academic misconduct! Nonsense! I'm filing a complaint!"]],
    sidebet_win: ['Predicted. Peer-reviewed. Paid.'],
    sidebet_lose: ["Gambler's fallacy. I committed it. Again."],
    roast_battle_open: [
      "Pop quiz, Rookie. What's your net worth? Trick question. It's zero.",
      "Rookie, if stupidity were a variable, you'd be a constant.",
      'Rookie, I use your dice game as a cautionary tale for freshmen.',
    ],
    comeback_reaction_savage: [["How DARE you. I have tenure, you little shit! I'm going all in!", "How DARE you. I have tenure! I'm going all in!"]],
    comeback_reaction_mid: ['Passable. A C-minus. See me after class.'],
    comeback_reaction_weak: ['[chuckles] F-minus. Not even a participation grade.'],
    heat_on: ["I'm on a streak. Statistically inevitable. I said so."],
    heat_player: ["Rookie's streak is an anomaly. Anomalies end. Violently."],
    stakes_up: ['Stakes up. The exponential phase begins.'],
    double_down: ['Doubling? On that? Young man, show your work.', "Bold. Statistically foolish. I'll take it."],
    walkin_arrive: ["Good afternoon, class. Today's lesson: me taking your money.", "I've done the math. I'm here to win. Probably."],
    walkin_greet: ['Ah, {target}. A new data point.'],
    put_up_item: ["I'll put up my tweed jacket. It's practically a museum piece."],
    put_up_react: ['Pawning your belongings. A textbook downward spiral.'],
    blessed: ["Blessed? There's no such thing. Statistically. Hm."],
    blow_dice: ['Blowing on dice has zero effect. I tried for forty years.'],
    crowd_hype: ['Ah, a standing ovation. For my lecture, presumably.'],
  },

  // ------------------------------------------------------------------ BIG SAUCE
  big_sauce: {
    call: ['[laughs] {amount}! Sauce Boss is open for business!', ['Money on the box before I put your ass on the grill.', 'Money on the box before I put you on the grill.']],
    raise: ['{amount}! Turn up the heat, baby!', 'Raise! Low and slow? Nah. High and fast!'],
    match: ["In! Like a brisket, I'm committed.", '[laughs] Matched! Pass the sauce!'],
    fold: ["I'm out. Got ribs that need flippin'."],
    egg: ["{target}, you bettin' undercooked. Turn it up!", "Raise it! Don't be bland, baby! Season that bet!"],
    preroll: ['[laughs] Sauce Boss on the bones!', "Smell that? That's victory. And hickory."],
    r456: ['4-5-6! Fall off the bone, baby! [laughs]', 'HEAD CRACK! Sauce Boss! SAUCE BOSS!'],
    r123: [
      ["1-2-3? Oh, I'm burnt. I'm burnt to a damn crisp.", "1-2-3? Oh, I'm burnt. I'm burnt to a crisp."],
      '[groans] Crapped out. Somebody turn off the grill.',
    ],
    trips: ['Trips! Three racks of ribs, baby!'],
    good: ["That point's smoked to perfection.", 'Mm! That point got bark on it!'],
    meh: ["Low point. A little dry. Still eatin' it."],
    nohand: ['Not done yet. Back on the grill.'],
    offboard: ['Dice rolled off like a hot dog through the grate!'],
    react_good: [['Who seasoned your dice? Damn!', 'Who seasoned your dice? Dang!'], 'Okay, that roll got some smoke on it. I respect it.'],
    react_bad: ["[laughs] You undercooked, baby! Raw in the middle!", "That roll's drier than gas station jerky."],
    win: [['[laughs] Sauce Boss eats first! Bring that shit here!', '[laughs] Sauce Boss eats first! Bring it here!'], "These ribs been in my family forty years. So's winnin'."],
    lose: [["I'll baste your ass next round. Mark my words.", "I'll baste you next round. Mark my words."], "Hmph. Enjoy it. It's an appetizer."],
    broke: [["Broke? Damn. Guess I'm just the cook now.", "Broke? Man. Guess I'm just the cook now."], '[sighs] Pack up the grill. Sauce Boss is out.'],
    roast: ['{target}, you done. Stick a fork in it.', "You're broke! Fell right off the bone!"],
    sitout: ["Sittin' out? You undercooked, Rookie. Raw!", ['Scared of a little heat? Get the hell outta my kitchen.', 'Scared of a little heat? Get outta my kitchen.']],
    youwin: ["[laughs] Rookie cookin'! Okay, okay!", "Rookie got sauce! Don't let it go to your head."],
    shootoff: ["Tie?! Roll it off! The grill's waitin'!"],
    bigpot: ['[laughs] That pot is thick! Like my sauce!'],
    event_react: ["Now THAT'S a cookout! [laughs]", 'Whoa! Somebody watch my ribs!'],
    special_move: ["[laughs] Smoke 'em out! Can't see nothin', can ya?", 'Hickory smoke, baby. Your dice are in the fog now.'],
    special_hit: [['Hey! Who the fuck messed with the Sauce Boss?!', 'Hey! Who messed with the Sauce Boss?!']],
    sidebet_win: ['[laughs] Side bet hit! Extra sauce for me!'],
    sidebet_lose: ["Lost the side bet. That's a burnt end."],
    roast_battle_open: [
      "Rookie, you so undercooked I can still hear you mooin'.",
      'Rookie, you got all the flavor of a plain rice cake.',
      ['Rookie, your game is like boiled ribs. Disrespectful as hell.', 'Rookie, your game is like boiled ribs. Disrespectful.'],
    ],
    comeback_reaction_savage: [["[yells] OH! Oh, you gon' pay for that! I'ma baste your ass!", "[yells] OH! Oh, you gon' pay for that! I'ma baste you!"]],
    comeback_reaction_mid: ['[chuckles] Needs salt. Needs a lot of salt.'],
    comeback_reaction_weak: ["[laughs] That's it? That was boiled, baby! No seasoning!"],
    heat_on: ["[laughs] Grill's hot and so am I!"],
    heat_player: ["Rookie's on fire! Somebody grab the tongs!"],
    stakes_up: ['Stakes up! Turn the grill to high!'],
    double_down: ["Double? You think you ready? You not ready!", '[laughs] Double it! Sauce Boss loves a big plate!'],
    walkin_arrive: ["[laughs] Sauce Boss is in the building! Who's hungry?", 'Make room! Big Sauce needs two chairs!'],
    walkin_greet: ['{target}! Grab a plate! And some dice!'],
    put_up_item: ["Fine! My tongs are on the table. Don't you dare flip nothin'."],
    put_up_react: ["Puttin' up your stuff? You on the grill now, baby!"],
    blessed: ['Blessed? Who blessed the Rookie? Not me!'],
    blow_dice: ["Blowin' on 'em? Blow on my ribs while you at it!"],
    crowd_hype: ['[laughs] Y\'all hear that? Crowd wants SAUCE!'],
  },

  // ------------------------------------------------------------------ PAYDAY
  payday: {
    call: ["{amount}. That's tip money to me, babe.", ['Check cleared, bitches. Put it on the box.', 'Check cleared, babe. Put it on the box.']],
    raise: ["{amount}. It's giving rich, sorry.", "Raise. My bank app said I'm good. I think."],
    match: ['Cute. In.', ["In. Don't touch the fuckin' kicks.", "In. Don't touch the kicks."]],
    fold: ["I'm out. I need gas money. Don't tell nobody."],
    egg: ['{target}, bet like you got a paycheck. Oh, wait.', ["Stop playin' broke as shit. Raise it!", "Stop playin' broke. Raise it!"]],
    preroll: ['4-5-6, make me rich!', "Nails done, kicks clean, dice hot. I'm outside."],
    r456: ["4-5-6! I'm him! I'm HER!", ['Head crack! Payday, bitches! Every day is payday!', 'Head crack! Payday, baby! Every day is payday!']],
    r123: [
      ["1-2-3?! Overdraft. Oh shit, I'm overdrafted.", "1-2-3?! Overdraft. Oh no, I'm overdrafted."],
      "Crapped out. That's fine. I'm fine. That's fine.",
    ],
    trips: ['Trips! Three of a kind, like my three credit cards!'],
    good: ["That point is giving rich.", "That's a nice point. Matches my nails."],
    meh: ['Low point. Still cute, though.'],
    nohand: ['Pending. Like my direct deposit.'],
    offboard: ['Watch the kicks! Tags are still on!'],
    react_good: [['Ew. Who the fuck let you be lucky?', 'Ew. Who let you be lucky?'], 'Okay, that was hot. I hate that.'],
    react_bad: ['[laughs] Broke boy energy.', 'That roll looks like your bank account. Empty.'],
    win: ['Check cleared! Run it! Run my money!', "I'm outside! I'm so outside right now!"],
    lose: ['Ugh. That was my rent. Kidding. Kind of.', ["Whatever. I'll put that shit on the card.", "Whatever. I'll put it on the card."]],
    broke: [
      'Broke? On payday? Who does that? ...Me. I did that.',
      ['Bank declined me. My own bank. Fuck my life.', 'Bank declined me. My own bank. Ugh, my life.'],
    ],
    roast: ['Bye-bye, {target}! Broke is not a look.', 'Broke boy, broke boy, bye-bye.'],
    sitout: ['Sitting out? Broke boy behavior.', ['Rookie scared of the damn bag. Wow.', 'Rookie scared of the bag. Wow.']],
    youwin: ["Rookie got paid? Okay, it's giving rich.", "Ugh. Rookie won. Don't let it change you."],
    shootoff: ["Tie? Run it back. I'm her. I'm winning this."],
    bigpot: ["That pot's bigger than my paycheck. Like, way bigger."],
    event_react: ["Wait, does this cost money? 'Cause I'm good. I'm so good.", "Oh, it's a whole event now? I'm outside!"],
    special_move: ['Make it rain! Match it or fold, broke boys!', "[laughs] It's raining fives! Keep up!"],
    special_hit: [['Oh, you did NOT. These are brand-new kicks, motherfucker!', 'Oh, you did NOT. These are brand-new kicks!']],
    sidebet_win: ['Side bet hit! Another payday, baby!'],
    sidebet_lose: ["Lost the side bet? That's pocket change. Literally all my pocket change."],
    roast_battle_open: [
      'Rookie, your shoes are older than the dice.',
      'Rookie, you got Wi-Fi password energy. Nobody remembers you.',
      'Rookie, you look like you split the bill by item.',
    ],
    comeback_reaction_savage: [["Oh, it's like that? Bet, bitch. I'm spending everything.", "Oh, it's like that? Bet. I'm spending everything."]],
    comeback_reaction_mid: ['Cute. Not hot. Cute.'],
    comeback_reaction_weak: ['[laughs] Babe, that was a coupon. A coupon comeback.'],
    heat_on: ["I'm on fire! Like my credit card!"],
    heat_player: ["Rookie's on a streak? It's giving lucky, not rich."],
    stakes_up: ['Stakes up? Perfect. I just got paid.'],
    double_down: ["Double? You can't afford that. I can't either. Let's go!", 'Double down? Okay, big spender. Okay.'],
    walkin_arrive: ["I'm outside! Check cleared, let's gamble!", "Don't touch the kicks. Where the dice at?"],
    walkin_greet: ['{target}! Love that for you. Now give me your money.'],
    put_up_item: ["Fine. I'm putting up the kicks. Tags still on. Don't crease 'em."],
    put_up_react: ['Putting up your stuff? Babe. Babe, no.'],
    blessed: ["Blessed? Rookie got the blessing, I got the bills."],
    blow_dice: ["Ew, don't blow on 'em! I just did my nails!"],
    crowd_hype: ["Y'all hear that? That's my fans."],
  },

  // ------------------------------------------------------------------ CLOUD
  cloud: {
    call: ['{amount}... yeah. That feels right.', "Duuude. Money's just paper. Put it in."],
    raise: ["Let's do... {amount}. For the vibes.", 'Raise, I guess. Life is short, man.'],
    match: ['Sure, man. In.', "In. [yawns] Wake me up when it's my turn."],
    fold: ["I'm out. Gonna go look at the clouds. My cousins."],
    egg: ['{target}... raise it, man. Money comes back around.', "Duuude, just bet. The dice don't judge."],
    preroll: ["Here goes... somethin'.", "[yawns] Okay. Rollin'. Rollin'."],
    r456: ['Whoa. 4-5-6. ...Wait, is that good? Duuude!', 'Head crack. The universe owed me one.'],
    r123: ["1-2-3. That's deep, actually. Like a countdown.", ["Crapped out. Shit. ...Nothing's real anyway.", "Crapped out. Shoot. ...Nothing's real anyway."]],
    trips: ["Trips... three of the same. That's unity, man."],
    good: ['Good point, man. Good point.', 'Nice. That point has... vibes.'],
    meh: ['Low point. Hey, low is still a place.'],
    nohand: ["Nothin'. Again. It's cool. It's a journey."],
    offboard: ["The dice wanted to be free, man. Let 'em go."],
    react_good: [['...Wait, what happened? Oh. Damn. Nice.', '...Wait, what happened? Oh. Dang. Nice.'], 'Whoa. The dice really like you, man.'],
    react_bad: ['[chuckles] Bad roll, man. It happens. Mostly to you.', "That's rough, buddy. Want a chip? ...Oh. I ate them."],
    win: ['Whoa. I won? Cool. Snacks are on me.', "[chuckles] The pot came to me, man. I didn't even move."],
    lose: [['Easy come, easy go. Fuck it, man.', 'Easy come, easy go. Whatever, man.'], '...Wait, I lost? When? Huh.'],
    broke: [["Broke? Duuude. That's some bullshit. ...Freeing, though.", "Broke? Duuude. That's messed up. ...Freeing, though."], 'Who ate my chips... oh. It was me. And now I\'m broke.'],
    roast: ["{target}, man. You were here, now you're not. That's life.", 'You came with nothing, you leave with nothing. Deep.'],
    sitout: ['Sittin\' out? Respect. I sit out of most stuff, man.', ["Rookie's just vibin'. ...Boring-ass vibes, though.", "Rookie's just vibin'. ...Boring vibes, though."]],
    youwin: ['Rookie won? Nice, man. Good energy.', '...Wait, Rookie won? When did that happen? Cool.'],
    shootoff: ["Tie? We're like twins, man. Let's roll it off."],
    bigpot: ["That's a lotta paper, man. Like... a whole tree."],
    event_react: ['Whoa. Did y\'all see that? ...Did I see that?', "Chaos is just vibes you didn't plan, man."],
    special_move: ['[chuckles] Fanum tax, man. Just a little snack from the pot.', "Mm. One dollar for the chip fund. You won't miss it."],
    special_hit: [['Whoa, man. Rude as hell. ...Was that rude? Yeah. Rude.', 'Whoa, man. Rude. ...Was that rude? Yeah. Rude.']],
    sidebet_win: ['Side bet? I forgot I made it. Cool. Money.'],
    sidebet_lose: ['Lost the side bet. The money was never mine, man.'],
    roast_battle_open: [
      "Rookie, you're like... a sandwich with no middle.",
      'Rookie... I forgot what I was gonna say. But it was mean.',
      ['Rookie, your vibe is like... wet-ass chips.', 'Rookie, your vibe is like... wet chips.'],
    ],
    comeback_reaction_savage: ["...Whoa. That hurt, man. That hurt my aura. I'm goin' all in."],
    comeback_reaction_mid: ["[chuckles] Okay. That's fair, man. That's fair."],
    comeback_reaction_weak: ['[yawns] Was that a roast? I fell asleep, man.'],
    heat_on: ["Whoa. I'm on fire. ...Not literally, right? Okay, cool."],
    heat_player: ["Rookie's on a streak, man. Streaks end. Like snacks."],
    stakes_up: ['Stakes up? Whoa. Okay. Big vibes.'],
    double_down: [['Double? Duuude. Bold as fuck.', 'Double? Duuude. Bold.'], "You doubled? Okay... I'm thinking. Still thinking."],
    walkin_arrive: ['Hey... is this the line for chips? Oh, dice. Cool.', "Sup. I heard there's a cookout. And money."],
    walkin_greet: ['{target}... welcome, man. Got any snacks?'],
    put_up_item: ["I'll put up my bucket hat. It's seen things, man."],
    put_up_react: ["Puttin' up your stuff? That's... minimalism, man."],
    blessed: ['Blessed? Nice. The universe is on your side, man.'],
    blow_dice: ["Blow on 'em? Like birthday candles? Make a wish, man."],
    crowd_hype: ["Whoa. The crowd's hyped. I'm... also hyped. Inside."],
  },

  // ------------------------------------------------------------------ COACH MAC
  coach_mac: {
    call: ['[whistle] {amount}! Ante up, team!', 'Money on the box! HUSTLE, people!'],
    raise: ['{amount}! Full-court press!', 'Raise! Two-minute warning, folks!'],
    match: ['In! No quit in this squad!', 'Matched. Teamwork makes the dream work.'],
    fold: ["I'm benching myself. Hamstring."],
    egg: ['{target}! You call that a bet? Gimme twenty laps!', 'Raise it! Leave it all on the cardboard!'],
    preroll: ["And here's the snap... Coach Mac on the throw!", "Eye on the ball. Balls. Cubes. Let's go!"],
    r456: ['[whistle] Touchdown! 4-5-6! The crowd goes wild!', "HEAD CRACK! That's how we did it in '76, baby!"],
    r123: [['1-2-3? Fumble! FUMBLE! Dammit!', '1-2-3? Fumble! FUMBLE! Dagnabbit!'], '[sighs] Crapped out. Walk it off, Mac. Walk it off.'],
    trips: ['Trips! Hat trick! HAT TRICK!'],
    good: ["Solid point. That's fundamentals, people.", "Good point! That's a first down!"],
    meh: ["Low point. We'll fix it at halftime."],
    nohand: ['Incomplete pass! Run it back!'],
    offboard: ["[whistle] Out of bounds! That's a penalty!"],
    react_good: ["Whoa! Somebody's been practicin'! Who's your coach?", ['Hell of a play! Hate to see it!', 'Heck of a play! Hate to see it!']],
    react_bad: ["[whistle] That's a penalty! Fifteen yards for ugly!", 'Walk it off. Walk it way, way off.'],
    win: [['[whistle] Game, set, match! Hit the showers, you sorry sons of bitches!', '[whistle] Game, set, match! Hit the showers, losers!'], "That's a W for the old man! Victory lap!"],
    lose: [["Bullshit call! Where's the ref? Who's the ref?!", "Bad call! Where's the ref? Who's the ref?!"], "Shake it off. We'll get 'em in the second half."],
    broke: [
      ["Broke. Forfeit. Damn shame. I'm hittin' the showers.", "Broke. Forfeit. Real shame. I'm hittin' the showers."],
      'Coach is benched. Benched for life.',
    ],
    roast: ["[whistle] {target}, you're cut from the team!", ['Broke! Turn in your jersey and get your sorry ass on the bus!', 'Broke! Turn in your jersey and get on the bus!']],
    sitout: [
      ['Ridin\' the bench, Rookie? Get your ass in the game!', "Ridin' the bench, Rookie? Get in the game!"],
      'Sittin\' out? In my day we rolled uphill both ways!',
    ],
    youwin: ["Atta kid, Rookie! That's hustle!", "Rookie scores! Don't celebrate yet, it's the first quarter!"],
    shootoff: ['[whistle] Overtime! Sudden death!'],
    bigpot: ["That pot's bigger than the championship trophy!"],
    event_react: ['Weather delay! Stay in the game, people!', 'Change of play! Adjust! ADJUST!'],
    special_move: ['[whistle] Penalty! Illegal procedure! Rethrow it!', '[whistle] Flag on the play! Do it again, Rookie!'],
    special_hit: [["Unsportsmanlike conduct! That's horseshit! I'm callin' it!", "Unsportsmanlike conduct! That's hogwash! I'm callin' it!"]],
    sidebet_win: ['Called it! Coach knows talent!'],
    sidebet_lose: ['Bad read. Back to the film room.'],
    roast_battle_open: [
      "Rookie, you throw dice like you throw a football. You don't.",
      "Rookie, I've coached ten-year-olds with more heart. And more money.",
      'Rookie, you got the hustle of a parked car.',
    ],
    comeback_reaction_savage: ["[whistle] OH! Okay! That's a personal foul! You're goin' DOWN!"],
    comeback_reaction_mid: ['Not bad. Not good. C-plus effort.'],
    comeback_reaction_weak: [
      ["[laughs] That's it? Drop and give me twenty, you weak-ass benchwarmer!", "[laughs] That's it? Drop and give me twenty, benchwarmer!"],
    ],
    heat_on: ['Coach is on fire! Somebody dump the water cooler on me!'],
    heat_player: ["Rookie's on a streak? Double coverage! Shut it down!"],
    stakes_up: ['[whistle] Stakes up! Fourth quarter, people!'],
    double_down: ['Double? A Hail Mary! I respect it!', "Double down? Okay, big play. Let's see the replay."],
    walkin_arrive: ['[whistle] Coach Mac on the field! Line it up!', 'In my day we rolled uphill both ways. Deal me in.'],
    walkin_greet: ['{target}! Welcome to the squad! Hustle!'],
    put_up_item: ["Fine! I'm puttin' up my whistle. Don't you blow it."],
    put_up_react: ["Puttin' up your stuff? That's a trick play, Rookie!"],
    blessed: ['Blessed?! Somebody check the replay!'],
    blow_dice: ["Blowin' on 'em? That's not in the playbook!"],
    crowd_hype: ["Listen to that crowd! That's home-field advantage!"],
  },

  // ------------------------------------------------------------------ MISS LUCILLE
  miss_lucille: {
    call: ["{amount}, sugar. Grandma's gotta eat.", 'The Lord is my shepherd, and y\'all are my sheep. Pay up.'],
    raise: ["Raise it to {amount}, baby. Don't sass me.", "Raise. I've buried three husbands. I'm not scared of you."],
    match: ['Mm-hm. In, baby.', 'In. And sit up straight.'],
    fold: ["I'm out. My knees and the Lord both said no."],
    egg: ["{target}, baby, bet like you mean it. Grandma's waitin'.", "Raise it, sugar. Don't make me pray on it."],
    preroll: ['Lord, guide my hands. And curse theirs.', '[hums] Come on, babies. Come to Grandma.'],
    r456: [
      '4-5-6! Hallelujah! Pay me, you sinners!',
      ['Head crack. Thank you, Jesus. Now give me my damn money.', 'Head crack. Thank you, Jesus. Now give me my money.'],
    ],
    r123: [['1-2-3? Oh, fuck me. Forgive me, Lord.', '1-2-3? Oh, fiddlesticks. Forgive me, Lord.'], "[sighs] Crapped out. The devil's in these dice."],
    trips: ['Trips, baby. The Father, the Son, and my money.'],
    good: ["That point's blessed, sugar.", "Mm-hm. Grandma's sittin' pretty."],
    meh: ["Low point. Hush. I'll still win."],
    nohand: ["Nothin'. Lord, give me patience. Again."],
    offboard: ["Somebody fetch Grandma's dice. My hip don't bend."],
    react_good: [["Well, I'll be damned. Lucky little thing.", "Well, I'll be. Lucky little thing."], "Mm. Enjoy it, baby. It don't last."],
    react_bad: ["[chuckles] Baby, I'ma pray for you. Right after I take your money.", "Bless you, sugar. You're gonna need it."],
    win: ['Thank you, Jesus. And thank you, suckers.', "Come to Grandma. That's right. Every dollar."],
    lose: ["Hush. Don't look at me. I'm prayin' on it.", ['You little shit. I mean that with love.', 'You little stinker. I mean that with love.']],
    broke: ["Broke? I've buried three husbands. I'll bury this game too.", "Lord, I'm broke. Somebody drive me to bingo."],
    roast: [
      "Bye, {target}, baby. I'll pray for your wallet.",
      ["Broke as hell. Don't let the gate hit you, sugar.", "Broke as a joke. Don't let the gate hit you, sugar."],
    ],
    sitout: ["Sittin' out, baby? Grandma's disappointed.", ['Scared? Hush. Go sit your little ass with the children.', 'Scared? Hush. Go sit with the children.']],
    youwin: ['Look at Rookie. Sweet thing got lucky.', "Rookie won? Hm. I'ma pray on that. Hard."],
    shootoff: ['A tie? Lord, give me strength. And give them nothin\'.'],
    bigpot: ["Look at that pot. That's a new church hat, baby."],
    event_react: ["Lord have mercy, what is goin' on?", "Mm-mm. I'm too old for this mess. Deal."],
    special_move: ['Hush, baby. Grandma said no tricks.', "Don't sass me. Your little power-up just went to Jesus."],
    special_hit: ["Oh, you wanna test Grandma? Baby, I've buried three husbands."],
    sidebet_win: ["Mm-hm. Grandma's always right."],
    sidebet_lose: [['Shit. Pardon my French, Lord.', 'Shoot. Pardon my French, Lord.']],
    roast_battle_open: [
      ["Rookie, baby, you bet like a scared little bitch. Bless you.", "Rookie, baby, you bet like a scared little mouse. Bless you."],
      "Sugar, your mama prayed for you. Didn't work.",
      'Rookie, you look like a church raffle prize nobody claimed.',
    ],
    comeback_reaction_savage: ["[gasps] Oh, you little— Okay. Grandma's takin' the gloves off."],
    comeback_reaction_mid: ['Hm. Cute, baby. Real cute.'],
    comeback_reaction_weak: [['[laughs] Baby, that was weak as hell. Bless your heart.', '[laughs] Baby, that was weak. Bless your heart.']],
    heat_on: ["Grandma's on fire, babies. Praise be."],
    heat_player: ["Rookie's on a streak? Hush. Grandma's fixin' that."],
    stakes_up: ["Stakes up. Good. I'm tired of nickels and dimes."],
    double_down: ["Double, baby? Don't you sass me with that.", "Doublin' on Grandma? Oh, I'ma enjoy this."],
    walkin_arrive: ['Afternoon, babies. Grandma came straight from church. Deal me in.', "Y'all smell like money. Grandma's hungry."],
    walkin_greet: ['{target}, baby! Come sit by Grandma. Bring your wallet.'],
    put_up_item: ["Fine. My church hat's in. Lord, forgive me."],
    put_up_react: ["Puttin' up your things? Oh, sugar. That's how it starts."],
    blessed: ["Blessed? Baby, that blessing's on loan. From me."],
    blow_dice: ["Don't you blow on them dice, baby. That's nasty."],
    crowd_hype: ["Hear that, babies? That's my congregation."],
  },
};

// The player's roast-battle comebacks, written per rival. One of each tier is offered, shuffled.
export const COMEBACKS = {
  boxcars: {
    savage: [
      "You been rollin' bones since before my mama was born, and you still broke?",
      'Your keys open more doors than your wallet ever did.',
      "Old man, the only thing you still roll is your bad hip.",
    ],
    mid: ['Okay, grandpa. Roll the dice.', "Them pearls real? 'Cause your dice game ain't."],
    weak: ["Uh... you're old?", 'Yeah, well... your keys are loud.'],
  },
  hot_hand: {
    savage: [
      ["Hot Hand? Only thing hot about you is that dry-ass chicken.", 'Hot Hand? Only thing hot about you is that dry chicken.'],
      "You ain't invite me? I ain't eat your potato salad. We even.",
      "That broom's the only thing that ever swept you off your feet.",
    ],
    mid: ['Your ribs are mid, Auntie.', 'Put the broom down and roll.'],
    weak: ['Um... nice apron?', 'Can I... get a plate?'],
  },
  glitch: {
    savage: [
      'Your stream got three viewers, and two are your mama.',
      'Bro, you talk to chat because nobody here talks to you.',
      "You're not lagging. You're just slow.",
    ],
    mid: ['Clip this: you losing.', "Take the helmet off. You're not on a bike."],
    weak: ['Um... L?', 'Your... chat is... mid?'],
  },
  snake_eyes: {
    savage: [
      "Your band's only fan is your probation officer.",
      'That mohawk looks like a car wash brush that gave up.',
      ["You ain't punk. You're just behind on rent, dumbass.", "You ain't punk. You're just behind on rent."],
    ],
    mid: ['Nice tattoos. Did you do them in the dark?', 'Sit down, mosh pit.'],
    weak: ['Uh... nice hair?', "You're... loud?"],
  },
  professor: {
    savage: [
      "You got a PhD and you're gambling for gas money at a cookout.",
      'Your math is so bad your calculator asked for a transfer.',
      "You quote odds like a weatherman who's never seen the sky.",
    ],
    mid: ["Q.E.D.: you're old.", 'Pop quiz: how much did you lose? All of it.'],
    weak: ['Uh... nerd?', 'Math is... hard?'],
  },
  big_sauce: {
    savage: [
      'Your ribs been in the family forty years? Tastes like it.',
      "Sauce Boss? Only thing you're boss of is that second plate.",
      "Your brisket's so dry it asked me for water.",
    ],
    mid: ['Store-bought sauce. I can tell.', 'Your apron got more flavor than your ribs.'],
    weak: ["Uh... I'm vegetarian?", 'Your... grill is... big?'],
  },
  payday: {
    savage: [
      "You flexin' a paycheck that's been spent since Tuesday.",
      "Tags still on 'cause you're returning them tomorrow.",
      'Your bank sends you thoughts and prayers.',
    ],
    mid: ['Nice nails. Can they hold money?', 'Your fanny pack is all ones.'],
    weak: ['Uh... nice shoes?', 'I... also have a job?'],
  },
  cloud: {
    savage: [
      'You ate everybody\'s chips and you still lost the pot.',
      ["Your brain buffers slower than Glitch's shitty Wi-Fi.", "Your brain buffers slower than Glitch's Wi-Fi."],
      'Even your shirt is more awake than you.',
    ],
    mid: ["Wake up, man. It's your turn. Oh wait, it's not.", 'Bucket hat? More like bucket head.'],
    weak: ["Um... you're sleepy?", 'Gimme my chips back?'],
  },
  coach_mac: {
    savage: [
      'Coach, your shorts are shorter than your winning streak.',
      'The only thing you ever coached was a nap.',
      'You blow that whistle because nobody listens when you talk.',
    ],
    mid: ['Nice whistle. Does it come with a pension?', 'Coach, your moustache is doing all the work.'],
    weak: ['Uh... go team?', "I... don't like sports?"],
  },
  miss_lucille: {
    savage: [
      "Three husbands? They didn't die. They escaped.",
      "That church hat's the only part of you that's been to church.",
      ["You pray so much 'cause you know where your ass is headed.", "You pray so much 'cause you know where you're headed."],
    ],
    mid: ['Nice fan. Cool off, Grandma.', 'Hush yourself, Miss Lucille.'],
    weak: ["Um... yes ma'am?", 'Sorry, Grandma.'],
  },
};

// Generic fallbacks if a character/situation is missing (e.g. a cast member added later).
const GENERIC = {
  call: ["Money on the box. Let's go."], raise: ['Run it up.'], match: ["I'm in."], fold: ["I'm out."],
  egg: ['Raise it. Scared money don\'t make money.'], preroll: ['Here go the bones.'], r456: ['Head crack! Pay me!'],
  r123: ['Crapped out.'], trips: ['Trips!'], good: ['That point gon\' hold.'], meh: ['Low point. Still counts.'],
  nohand: ['Run it back.'], offboard: ['Off the box. Again.'], react_good: ['Lucky.'], react_bad: ['Oof.'],
  win: ['Pay me.'], lose: ['Next round.'], broke: ["I'm broke."], roast: ['Bye-bye, broke boy.'],
  sitout: ['Sittin\' out? Scared money.'], youwin: ['Alright, Rookie. I see you.'], shootoff: ['Tie! Roll it off!'],
  bigpot: ["Now that's a pot."], event_react: ['Oh, here we go.'], special_move: ['Watch this.'], special_hit: ['Hey!'],
  sidebet_win: ['Called it.'], sidebet_lose: ['Should\'ve faded.'], roast_battle_open: ['Rookie, you play like you lost already.'],
  comeback_reaction_savage: ['Oh, it\'s ON now.'], comeback_reaction_mid: ['Eh.'], comeback_reaction_weak: ['[laughs] Weak.'],
  heat_on: ["I'm on fire."], heat_player: ["Rookie's on a heater."], stakes_up: ['Stakes up.'], double_down: ['Double? Bold.'],
  walkin_arrive: ['Deal me in.'], walkin_greet: ['Welcome, {target}.'], put_up_item: ['Fine. Take my stuff.'],
  put_up_react: ['Puttin\' up your stuff? Oof.'], blessed: ['Blessed? Please.'], blow_dice: ['Blowin\' on \'em? Okay.'],
  crowd_hype: ['Hear that crowd?'],
};

// ------------------------------------------------------------------ mode + helpers
const MODE_KEY = 'ceelofi.talkMode';
let mode = 'uncut';
try { const m = localStorage.getItem(MODE_KEY); if (m === 'clean' || m === 'uncut') mode = m; } catch (_) {}
export function setMode(m) { mode = m === 'clean' ? 'clean' : 'uncut'; try { localStorage.setItem(MODE_KEY, mode); } catch (_) {} }
export function getMode() { return mode; }

export const speechName = key => (key === 'player' ? PLAYER_NAME : SPEECH_NAMES[key] || key);
/** Strip [cues] and tidy whitespace: the caption shown on screen (and the voice index key). */
export function caption(text) {
  return String(text).replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').replace(/\s+([,.!?…])/g, '$1').trim();
}
const variant = (entry, m) => (Array.isArray(entry) ? (m === 'clean' ? entry[1] : entry[0]) : entry);
const fmtAmount = v => (typeof v === 'number' ? '$' + v : String(v).startsWith('$') ? String(v) : '$' + v);

export function fill(tpl, vars = {}) {
  return tpl.replace(/\{(\w+)\}/g, (m, k) => {
    if (k === 'target') return vars.target == null ? PLAYER_NAME : (SPEECH_NAMES[vars.target] || (vars.target === 'player' ? PLAYER_NAME : String(vars.target)));
    if (k === 'amount') return vars.amount == null ? m : fmtAmount(vars.amount);
    return vars[k] == null ? m : String(vars[k]);
  });
}

// Is this template entry usable with these vars (so the expanded caption is one that gets voiced)?
function usable(entry, situation, vars) {
  const t = variant(entry, 'uncut');
  if (t.includes('{amount}')) {
    const ok = AMOUNTS[situation];
    if (vars.amount == null || !ok || !ok.includes(Number(vars.amount))) return false;
  }
  if (t.includes('{target}')) {
    const tg = vars.target;
    if (tg == null) return false;
    if (!(tg in SPEECH_NAMES) && tg !== 'player' && tg !== PLAYER_NAME) return false;
  }
  return true;
}

const recent = new Map();
function pickIndex(key, n, allowed) {
  const used = recent.get(key) || [];
  let choices = allowed.filter(i => !used.includes(i));
  if (!choices.length) choices = allowed;
  const idx = choices[Math.floor(Math.random() * choices.length)];
  used.push(idx);
  while (used.length > Math.max(0, n - 1)) used.shift();
  recent.set(key, used);
  return idx;
}

// Lookahead: peek() picks the next line for (char, situation, vars) early so its voice clip can be prefetched;
// the next say() with the same arguments (and mode) returns exactly that line.
const queued = new Map();
const qKey = (char, situation, vars) => `${char}|${situation}|${vars.target == null ? '' : vars.target}|${vars.amount == null ? '' : vars.amount}|${mode}`;
export function peek(char, situation, vars = {}) {
  const k = qKey(char, situation, vars);
  if (!queued.has(k)) queued.set(k, pickLine(char, situation, vars));
  return queued.get(k);
}
/** Pick a line. Returns {char, situation, caption, tts, id}. vars.target = cast key | 'player' | name; vars.amount = number. */
export function say(char, situation, vars = {}) {
  const k = qKey(char, situation, vars);
  if (queued.has(k)) { const l = queued.get(k); queued.delete(k); return l; }
  return pickLine(char, situation, vars);
}
function pickLine(char, situation, vars = {}) {
  let pool = LINES[char] && LINES[char][situation];
  let src = char;
  if (!pool || !pool.length) { pool = GENERIC[situation] || ['...']; src = 'generic'; }
  let allowed = pool.map((_, i) => i).filter(i => usable(pool[i], situation, vars));
  if (!allowed.length) {
    // nothing fits the vars: fall back to generic non-templated lines, else fill whatever we have
    const g = (GENERIC[situation] || []).map((_, i) => i).filter(i => usable(GENERIC[situation][i], situation, vars));
    if (g.length && src !== 'generic') { pool = GENERIC[situation]; src = 'generic'; allowed = g; }
    else allowed = pool.map((_, i) => i);
  }
  const idx = pickIndex(char + '|' + situation, pool.length, allowed);
  const tts = fill(variant(pool[idx], mode), vars);
  return { char, situation, tts, caption: caption(tts), id: `${src}.${situation}.${idx}` };
}

/** Three comeback buttons for a roast battle against `rivalChar`: one per tier, shuffled. */
export function comebacks(rivalChar) {
  const set = COMEBACKS[rivalChar] || COMEBACKS.boxcars;
  const out = ['savage', 'mid', 'weak'].map(tier => {
    const pool = set[tier];
    const idx = pickIndex('cb|' + rivalChar + '|' + tier, pool.length, pool.map((_, i) => i));
    const tts = variant(pool[idx], mode);
    return { tier, tts, caption: caption(tts), id: `player.comeback_${tier}.${rivalChar}.${idx}` };
  });
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

export function lineCount(char) {
  return Object.values(LINES[char] || {}).reduce((n, a) => n + a.length, 0);
}

// ------------------------------------------------------------------ voice dump (used by export_voice.mjs)
const ALL_AMOUNTS = [1, 5, 10, 20, 40, 60, 80, 100];
/** Every reachable (char, caption) pair with TTS text, for voicing. */
export function voiceDump() {
  const out = [];
  const push = (char, situation, id, tts, clean) => out.push({ char, situation, id, text_tts: tts, caption: caption(tts), clean });
  const expand = (char, situation, tpl) => {
    let variants = [{ s: tpl, suf: '' }];
    if (tpl.includes('{amount}')) {
      const amts = AMOUNTS[situation] || ALL_AMOUNTS;
      variants = variants.flatMap(v => amts.map(a => ({ s: fill(v.s.replace(/\{target\}/g, '\u0000T'), { amount: a }).replace(/\u0000T/g, '{target}'), suf: v.suf + '.amt' + a })));
    }
    if (tpl.includes('{target}')) {
      const others = CAST_KEYS.filter(k => k !== char);
      const targets = TARGET_CAN_BE_PLAYER[situation] === false ? others : [...others, 'player'];
      variants = variants.flatMap(v => targets.map(t => ({ s: fill(v.s, { target: t }), suf: v.suf + '.' + t })));
    }
    return variants;
  };
  for (const char of CAST_KEYS) {
    for (const [situation, pool] of Object.entries(LINES[char])) {
      pool.forEach((entry, i) => {
        const base = `${char}.${situation}.${String(i).padStart(2, '0')}`;
        const forms = Array.isArray(entry) && entry[0] !== entry[1] ? [[entry[0], false, '.u'], [entry[1], true, '.c']] : [[variant(entry, 'uncut'), true, '']];
        for (const [txt, clean, tag] of forms) for (const v of expand(char, situation, txt)) push(char, situation, base + tag + v.suf, v.s, clean);
      });
    }
  }
  for (const [rival, tiers] of Object.entries(COMEBACKS)) {
    for (const [tier, pool] of Object.entries(tiers)) {
      pool.forEach((entry, i) => {
        const base = `player.comeback_${tier}.${rival}.${String(i).padStart(2, '0')}`;
        const forms = Array.isArray(entry) && entry[0] !== entry[1] ? [[entry[0], false, '.u'], [entry[1], true, '.c']] : [[variant(entry, 'uncut'), true, '']];
        for (const [txt, clean, tag] of forms) out.push({ char: 'player', situation: 'comeback_' + tier, id: base + tag, text_tts: txt, caption: caption(txt), clean, versus: rival });
      });
    }
  }
  return out;
}
