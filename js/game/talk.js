// Trash talk line bank. Original, PG-13, per character voice.
// say(char, situation, {target, amount}) -> string (no immediate repeats per char+situation).
//
// Situations:
//  call      naming the bet ({amount})            raise    raising ({amount}, {target}=who they raise on)
//  match     matching ({amount})                   fold     folding / sitting out
//  egg       egging another player on ({target})   preroll  about to roll
//  r456      rolled 4-5-6                          r123     rolled 1-2-3
//  trips     rolled trips                          good     rolled a solid point (5/6)
//  meh       rolled a weak point (1-3)             nohand   no hand, rolling again
//  react_good someone else ({target}) rolled big   react_bad someone else ({target}) flopped
//  win       took the pot ({amount})               lose     lost the pot to {target}
//  broke     going broke themselves                roast    roasting {target} who went broke
//  sitout    the player sat out                    youwin   the player took the pot
//  shootoff  tie, rolling off against {target}
//  offboard  their dice left the cardboard        bigpot   the pot is getting huge

export const PLAYER_NAME = 'Rookie';

export const LINES = {
  snake_eyes: {
    call: [
      "{amount}. Pay up or I sing.",
      "{amount}, and the winner gets a free stick-and-poke. Kidding. Mostly.",
      '{amount}. Or a tattoo. Your choice.',
      'Pot opens at {amount}. Bring your chaos.',
      '{amount}! Loud and fast like a three-chord song!',
      "I'm calling {amount}. My guitar pick says so.",
      '{amount} or I start drawing on your arm.',
    ],
    raise: [
      'Raise to {amount}! {target}, feel that? That\'s the bass drop.',
      '{amount}! Let\'s get loud, {target}!',
      'Cranking it to {amount}. Volume knob broke off.',
      'Up to {amount}. Mosh pit rules, {target}.',
    ],
    match: [
      'Matched. I\'ll pay you in ink if I lose.',
      'Yeah yeah, {amount}, whatever, I\'m in.',
      'In. Everything\'s a bad idea, that\'s the fun part.',
      '{amount}? Cute. In.',
    ],
    fold: [
      'Nah. Saving my cash for a new amp.',
      'I\'m out. Gonna go stare at the grill menacingly.',
      'Skip. My vibes are bent this round.',
    ],
    egg: [
      '{target}! Go bigger or go to bed!',
      'Raise it, {target}! I wanna see sparks!',
      '{target}, you bet like a library. Be a concert.',
      'C\'mon {target}, chaos is free!',
      '{target}, your wallet is begging for a stage dive.',
    ],
    preroll: [
      'Three dice, zero rules. Mostly.',
      'Watch this. Or don\'t. I\'m gonna be awesome either way.',
      'Rattle rattle, baby!',
      'Dice, play me a power chord.',
    ],
    r456: [
      '4-5-6! ENCORE! ENCORE!',
      'FOUR FIVE SIX! Somebody get me a stage!',
      'Free tattoos for everyone! ...Kidding. Pay me.',
    ],
    r123: [
      '1-2-3?! That\'s a drum count-in, not a hand!',
      'The dice are sellouts. Total sellouts.',
      'One, two, three... and I\'m out. Classic opener.',
    ],
    trips: [
      'TRIPS! Three of a kind like my band\'s three fans!',
      'Triple threat! Like my eyebrow piercings!',
      'Trips! I\'m inking this on my forearm.',
    ],
    good: [
      'That\'s a hit single right there.',
      'Solid. Like my mohawk in a hurricane.',
      'Beat that and I\'ll give you a tattoo. Of a sad face.',
    ],
    meh: [
      'Low point. Very underground. You wouldn\'t get it.',
      'That\'s my B-side. Still counts.',
      'Meh. Punk was never about winning.',
    ],
    nohand: [
      'Nothing? Rerack the noise.',
      'Feedback. Rolling again.',
      'That was a soundcheck.',
    ],
    react_good: [
      '{target} rolled THAT? Who paid the dice off?',
      'Okay {target}, that\'s actually metal.',
      'Ugh, {target} has main-character dice.',
    ],
    react_bad: [
      'HA! {target}, that roll belongs in a dumpster fire. Respect.',
      '{target} rolled elevator music.',
      'Ooof, {target}. Want a pity tattoo?',
    ],
    win: [
      'Pot\'s mine! Buying new strings!',
      '{amount}! Tattoo machine needs new needles anyway.',
      'Rock and ROLL. Get it? ROLL.',
    ],
    lose: [
      '{target}, I\'m writing a song about you. It\'s mean.',
      'Fine, {target}. Enjoy your corporate money.',
      'Lost to {target}. My amp is crying.',
    ],
    broke: [
      'Broke. Very punk. Very, very punk.',
      'I\'m out of cash but rich in attitude!',
      'Who wants a tattoo for bus fare? Anybody?',
    ],
    roast: [
      '{target} is broke! Farewell tour starts now!',
      'Bye {target}! I\'ll ink your name on a tombstone doodle.',
      '{target}, your wallet just went unplugged.',
    ],
    sitout: [
      '{target} sat out? Boo! Get off the stage!',
      'Wallflower alert! {target} is hiding by the snacks.',
      'Sitting out is the least punk thing ever, {target}.',
    ],
    youwin: [
      'Okay {target}, that was kinda rad. Don\'t tell anyone.',
      'The rookie bites! I like this kid.',
      '{target} won? Somebody check their pockets.',
    ],
    shootoff: [
      'Shoot-off, {target}! Battle of the bands!',
      'Tie? Gross. Let\'s break it, {target}.',
    ],
    offboard: [
      "Dice went crowd surfing!",
      "Stage dive off the cardboard! Again!",
      "Too much energy. Re-roll the encore.",
    ],
    bigpot: [
      "Look at that pot! It's a whole festival!",
      "That pile is louder than my amp!",
      "Big pot energy. I can hear it screaming.",
    ],
  },

  glitch: {
    call: [
      "{amount}! Delivered faster than my bike route.",
      'Chat says {amount}. Chat is never wrong.',
      'Yo! {amount} on the table, let\'s gooo!',
      'Opening at {amount}. Clip it, chat!',
      'POV: you\'re about to lose {amount} to me.',
      '{amount}! Like and subscribe to this bet!',
    ],
    raise: [
      'RAISE to {amount}! {target} is shaking on stream!',
      'Chat voted: {amount}! Sorry {target}, democracy.',
      'Bumping it to {amount}. That\'s content, {target}.',
      '{amount}! Hype train has no brakes, {target}!',
    ],
    match: [
      'Matched! Chat, we are SO back.',
      '{amount}? Easy. Pinned comment says I win.',
      'In! Don\'t forget to smash that pot.',
      'Matching for the clip.',
    ],
    fold: [
      'Fold. Lag spike. Totally the lag.',
      'Chat, I\'m taking a strategic AFK.',
      'Out this round. Buffering...',
    ],
    egg: [
      '{target}, chat wants a raise! Don\'t let chat down!',
      'Yo {target}, that bet is so mid. Go bigger!',
      '{target}! Do it for the clip!',
      'Chat is spamming RAISE, {target}!',
      '{target}, your bet has zero views.',
    ],
    preroll: [
      'Chat, hands up, this is the one!',
      'Speedrunning this roll. Any percent.',
      'Watch the dice, not the tutorial.',
      'Mic check. Dice check. Let\'s gooo.',
    ],
    r456: [
      '4-5-6! CLIP IT CLIP IT CLIP IT!',
      'FOUR FIVE SIX! Chat is LOSING it!',
      'That\'s going in the highlight reel, no cap!',
    ],
    r123: [
      '1-2-3?! Chat, delete the VOD.',
      'Nah that was input delay. Definitely.',
      'Big L. Massive L. Server-side L.',
    ],
    trips: [
      'TRIPS! Combo multiplier x3!',
      'Triple drop! Achievement unlocked!',
      'Trips! Chat, peak gaming moment!',
    ],
    good: [
      'Solid roll. Top comment material.',
      'That\'s a W in the making.',
      'Not bad, not bad. Chat approves.',
    ],
    meh: [
      'Low point. It\'s a slow-burn arc, okay?',
      'That\'s a skill issue... on the dice\'s part.',
      'Chat says it\'s fine. Chat is lying.',
    ],
    nohand: [
      'Whiffed. Respawning.',
      'No hand? Reload!',
      'That roll didn\'t load. Again!',
    ],
    react_good: [
      'Yo {target} is cracked! Chat, is that legal?',
      '{target} with the aimbot dice!',
      'Okay {target}, that\'s a big W. Hate to see it.',
    ],
    react_bad: [
      '{target} just took an L live on air!',
      'Chat, F in the chat for {target}.',
      '{target}, that roll is ratio\'d.',
    ],
    win: [
      'POT ACQUIRED! {amount} of pure content!',
      'GG EZ! Thanks for the {amount}!',
      'W pot! Chat, we eating tonight!',
    ],
    lose: [
      '{target} got lucky. Chat saw it. Chat KNOWS.',
      'Lost to {target}. Ending stream. Jk, starting a rematch.',
      'Bro {target} is hacking. Reported.',
    ],
    broke: [
      'I\'m broke. Chat, donate! Anyone? Chat?!',
      'Wallet at zero percent battery.',
      'Bankrupt arc. Stream\'s over, chat.',
    ],
    roast: [
      '{target} is broke! Sending them to the lobby!',
      'GG {target}, you got speedran.',
      '{target}, uninstall dice.',
    ],
    sitout: [
      '{target} sat out? Chat, we got a lurker!',
      '{target} went AFK! Kick them!',
      'Sitting out? That\'s a spectator mode moment, {target}.',
    ],
    youwin: [
      'Yo {target} is popping off! Chat, follow them!',
      'New challenger approaching! It\'s {target}!',
      '{target} won? Okay, rival arc unlocked.',
    ],
    shootoff: [
      'Overtime! {target}, 1v1 me!',
      'Tiebreaker round, {target}! Sudden death!',
    ],
    offboard: [
      "Out of bounds! Respawn the dice!",
      "Dice clipped through the map, chat!",
      "Off the board? That's a glitch. Get it? GLITCH.",
    ],
    bigpot: [
      "Chat, the pot is THICC with cash!",
      "This pot is trending right now!",
      "Pot's so big it needs its own channel.",
    ],
  },

  professor: {
    call: [
      "{amount}. Note that six times seven is... irrelevant. {amount}.",
      'The optimal bet is {amount}. I did the math. Mostly.',
      'I propose {amount}. Peer-reviewed by my cat.',
      'A modest {amount}, as Pythagoras would say. He would not.',
      '{amount}. The odds favor me 112 percent.',
      'Let us begin at {amount}, class.',
    ],
    raise: [
      'I raise to {amount}. Mathematically, {target}, you are doomed.',
      '{amount}! The probability of my victory is now 3 out of 2!',
      'Raising to {amount}. {target}, see me after class.',
      '{amount}. I calculated this on a napkin. Then I ate the napkin.',
    ],
    match: [
      'I shall match. Expected value is... positive-ish.',
      '{amount}, matched. Science demands it.',
      'Matched. Statistically I win every seventh Tuesday.',
      'In. My hypothesis is greed.',
    ],
    fold: [
      'I fold. The numbers advise caution. And my back.',
      'Out. Sample size too small.',
      'I abstain, as a matter of rigor.',
    ],
    egg: [
      '{target}, a raise now has 200 percent expected value!',
      'Come, {target}! Fortune favors the statistically bold!',
      '{target}, your bet is a rounding error.',
      'Raise, {target}! The math says so. I think.',
      '{target}, even a coin flip has more courage.',
    ],
    preroll: [
      'Observe: applied probability.',
      'Every die has seven sides if you believe.',
      'Let us run the experiment.',
      'Wrist angle: 47 degrees. Precisely.',
    ],
    r456: [
      '4-5-6! A one in four chance, as predicted!',
      'Four, five, six! Consecutive integers! Beautiful!',
      'Q.E.D., my friends. Q.E.D.!',
    ],
    r123: [
      '1-2-3. Fascinating. And horrible.',
      'Statistically impossible. It happened anyway.',
      'An outlier! I reject this data!',
    ],
    trips: [
      'Trips! Odds of that are one in nine. Or ninety.',
      'Three matching! The holy trinity of integers!',
      'Trips! Write that on the chalkboard!',
    ],
    good: [
      'A high point. As my formulas foretold.',
      'Excellent. Ninety percent chance this holds. Roughly.',
      'Elegant. Simply elegant.',
    ],
    meh: [
      'A low point. Within the margin of error.',
      'Hmm. Variance. Pure variance.',
      'I meant to do that. For science.',
    ],
    nohand: [
      'Inconclusive. Repeat the trial.',
      'Null result. Again!',
      'Ah, noise in the data.',
    ],
    react_good: [
      'Well rolled, {target}. Statistically rude, but well rolled.',
      '{target}, what are the odds? I know them. They are bad. For me.',
      'Impressive, {target}. I\'ll be revising my model.',
    ],
    react_bad: [
      '{target}, that roll fails peer review.',
      'Oh dear, {target}. Even chance pities you.',
      '{target} rolled the statistical floor.',
    ],
    win: [
      'The pot! {amount}! Mathematics wins again!',
      'As my lecture predicted: I win.',
      'Thank you for your contribution to science.',
    ],
    lose: [
      '{target} defied the laws of probability. Rude.',
      'I lost to {target}. Retiring this theorem.',
      'Fine, {target}. Luck is not a peer-reviewed strategy.',
    ],
    broke: [
      'I\'m broke. My calculations had a typo.',
      'Zero dollars. A perfect round number, at least.',
      'I shall return... after tenure.',
    ],
    roast: [
      '{target} is broke! A predictable outcome.',
      'Farewell {target}. Your wallet reached its limit. Calculus joke.',
      '{target}, the probability of you leaving is now one.',
    ],
    sitout: [
      '{target} abstains? Cowardice has a 0 percent return.',
      '{target}, sitting out is a 100 percent chance of not winning.',
      'Hmph, {target} is auditing this class.',
    ],
    youwin: [
      'Remarkable, {target}. I shall publish a paper on you.',
      '{target} wins? I need to recheck my formulas.',
      'The new student shows promise.',
    ],
    shootoff: [
      'A tie, {target}! We must repeat the experiment!',
      'Shoot-off, {target}. May the better statistician win.',
    ],
    offboard: [
      "The dice have left the sample space.",
      "Off the board. Gravity is merely a suggestion, apparently.",
      "A boundary condition was violated. Again!",
    ],
    bigpot: [
      "The pot grows exponentially! Well, linearly. Look, it is big.",
      "That pot exceeds my annual book budget.",
      "A pot of this size has a 98 percent chance of being mine.",
    ],
  },

  boxcars: {
    call: [
      "{amount}. I got a key for every bill in that pot.",
      '*jangle jangle* {amount}. Old school.',
      '{amount}. Back in my day we bet bottle caps.',
      'Opening at {amount}. Keys don\'t lie.',
      '{amount}, like the good old days.',
      '*jangles keys* {amount}. Let\'s go.',
    ],
    raise: [
      'Raising to {amount}! I\'ve got keys to every door, {target}!',
      '{amount}! I rolled boxcars for three days straight once, {target}!',
      '*jangle* {amount}. Your move, {target}.',
      '{amount}. I\'ve mopped floors tougher than you, {target}.',
    ],
    match: [
      'Matched. *jangle*',
      '{amount}? I\'ve found more than that in vending machines.',
      'In. Pearls stay on, game face on.',
      'Matched. Same as I did in the old days.',
    ],
    fold: [
      'I\'ll sit this one. Got a floor to wax.',
      'Out. My knees need a break anyway.',
      'Pass. Saving it for the pearl fund.',
    ],
    egg: [
      '{target}! Back in my day we raised till our pockets cried!',
      'C\'mon {target}, bet like you got a key ring!',
      '{target}, that bet is smaller than my smallest key.',
      'Raise it, {target}! Show some old-school guts!',
      '{target}, I\'ve seen braver dust bunnies.',
    ],
    preroll: [
      'Watch the wrist. Twenty years of practice.',
      '*jangle jangle* Here come the bones.',
      'Old hands, new roll.',
      'These dice know my name.',
    ],
    r456: [
      '4-5-6! Still got it! STILL GOT IT!',
      'FOUR FIVE SIX! Like it\'s 1989 again!',
      '*jangles keys triumphantly*',
    ],
    r123: [
      '1-2-3?! My dice days are haunting me.',
      'Ugh. The dice forgot who I am.',
      'That\'s a mop-up job right there.',
    ],
    trips: [
      'TRIPS! I used to roll these in my sleep!',
      'Trips! Somebody tell the old crew!',
      'Three of a kind! Like my three spare key rings!',
    ],
    good: [
      'Solid roll. Like a freshly waxed floor.',
      'That\'s a veteran roll right there.',
      'Not bad for the old timer, huh?',
    ],
    meh: [
      'Low point. Even legends have off days.',
      'Hmph. That\'s a rookie number.',
      'Eh. I\'ve recovered from worse.',
    ],
    nohand: [
      'Nothing. Again.',
      'Dice need a warm-up. Rolling again.',
      'Slipped. Again.',
    ],
    react_good: [
      'Hah! {target} rolled like an old pro!',
      'Not bad, {target}. Reminds me of me.',
      '{target}, who taught you that? Was it me?',
    ],
    react_bad: [
      '{target}, that roll needs a mop.',
      'Oof, {target}. I\'ll sweep that up for you.',
      '{target} rolled like a squeaky wheel.',
    ],
    win: [
      'Pot\'s mine! {amount}! *jangle jangle*',
      'Old school wins again!',
      'Thanks for the {amount}. Buying more pearls.',
    ],
    lose: [
      'Back in my day, {target}, that wouldn\'t fly.',
      'Lost to {target}. I\'ll get you next round.',
      '{target}, enjoy it. It won\'t last.',
    ],
    broke: [
      'Broke. Gotta go pick up an extra shift.',
      'Nothing left but keys and memories.',
      'I\'m out. Somebody owes me a soda.',
    ],
    roast: [
      '{target} is broke! Lock the door behind you!',
      'Bye {target}! I\'ve got a key for the exit.',
      '{target}, clean out your locker!',
    ],
    sitout: [
      '{target} sat out? Back in my day you played or you swept!',
      '{target} is sitting it out? Get a broom then.',
      'Sitting out, {target}? I\'ve seen braver mops.',
    ],
    youwin: [
      'Hah! {target}, you\'ve got the touch.',
      '{target} won? Reminds me of me, back in the day.',
      'Kid\'s got wrists, I\'ll give them that.',
    ],
    shootoff: [
      'Tie! {target}, old school versus new school!',
      'Shoot-off, {target}. Bring it.',
    ],
    offboard: [
      "Off the cardboard! I'll go fetch 'em. *jangle*",
      "Rolled 'em into the next zip code.",
      "Off the board. Even the dice want a smoke break.",
    ],
    bigpot: [
      "Now THAT's a pot. Like the old days on the loading dock.",
      "Pot's fatter than my key ring!",
      "Big pot. My pearls are tingling.",
    ],
  },

  hot_hand: {
    call: [
      "{amount}. And whoever loses scrubs the grill.",
      '{amount}. And nobody touches my potato salad.',
      'Pot is {amount}. The ribs are almost ready, hurry.',
      '{amount} or you\'re on dish duty.',
      'I said {amount}. Don\'t make me get the broom.',
      '{amount}. Corn\'s on the grill, let\'s go.',
    ],
    raise: [
      'Raise! {amount}! {target}, mind your manners!',
      '{amount}! {target}, you want this broom?',
      'Up to {amount}. Spicy, like my wings, {target}.',
      '{amount}. I didn\'t make all this coleslaw to lose, {target}.',
    ],
    match: [
      'Matched. Now pass the hot sauce.',
      '{amount}? Fine. But you\'re cleaning up.',
      'In. Watch the grill for me.',
      'Matched. Don\'t touch the hot dogs.',
    ],
    fold: [
      'I\'m out. Somebody has to flip the burgers.',
      'Pass. My ribs need me.',
      'Not this round. Too busy guarding the garlic bread.',
    ],
    egg: [
      '{target}, bet like you mean it or no dessert!',
      'Raise it, {target}! I didn\'t cook for cowards!',
      '{target}, that bet is drier than overcooked chicken.',
      'C\'mon {target}! Bigger! Like my portions!',
      '{target}, don\'t make me get the broom!',
    ],
    preroll: [
      'Hot hand coming through!',
      'These dice are warmer than my grill.',
      'Watch and learn, kids.',
      'Fresh off the grill!',
    ],
    r456: [
      '4-5-6! HOT HAND IS ON FIRE!',
      'FOUR FIVE SIX! Dessert\'s on me!',
      'Told you! Hot hand, hot grill, hot dice!',
    ],
    r123: [
      '1-2-3?! Who burned my dice?!',
      'Oh, no no no. Somebody spilled the sauce.',
      'That\'s worse than soggy fries!',
    ],
    trips: [
      'Trips! Like three helpings of pasta salad!',
      'TRIPS! Still hot!',
      'Trips! Serve it up!',
    ],
    good: [
      'Good roll. Like perfect grill marks.',
      'That\'s well done. Like my brisket.',
      'Mm-hmm. Cooked to perfection.',
    ],
    meh: [
      'Low point. It\'s still warm, I\'ll keep it.',
      'Hmph. Undercooked.',
      'Needs more seasoning.',
    ],
    nohand: [
      'Nothing. Back on the grill.',
      'Not done yet. Again!',
      'Raw. Rolling again.',
    ],
    react_good: [
      '{target}, who taught you that? Not me, I\'d remember.',
      'Ooh, {target}, those dice are seasoned!',
      '{target}, okay, you get extra corn.',
    ],
    react_bad: [
      '{target}, that roll is burnt to a crisp.',
      'Oh, {target}. No. Just no.',
      '{target}, that roll is like store-bought sauce.',
    ],
    win: [
      'Pot\'s mine! {amount}! Seconds for everybody! Not you.',
      'Hot hand stays hot!',
      'Thank you, thank you. Now who\'s washing the plates?',
    ],
    lose: [
      '{target}, you\'re not getting any dessert.',
      'Lost to {target}. Watch the broom.',
      '{target}, I\'ll remember this at the next cookout.',
    ],
    broke: [
      'Broke! Well, at least I\'ve got leftovers.',
      'I\'m out. Somebody bring me a plate.',
      'Out of money. Still got the broom though.',
    ],
    roast: [
      '{target}, you\'re broke! Grab a plate and go.',
      'Bye {target}! Take a to-go plate.',
      '{target}, broom says goodbye!',
    ],
    sitout: [
      '{target} sat out? No dessert for you!',
      '{target}, if you\'re not playing, start flipping burgers.',
      'Sitting out, {target}? Go fetch me the hot sauce then.',
    ],
    youwin: [
      'Look at {target}! Okay, you get the corner piece.',
      '{target} wins? Hmph. Good for you. Wash a plate.',
      'Fine, {target}. Take an extra rib.',
    ],
    shootoff: [
      'Tie! {target}, roll it off before the food gets cold!',
      'Shoot-off, {target}. Quickly, the ribs!',
    ],
    offboard: [
      "Off the board! Pick those up before they roll in the potato salad!",
      "My dice better not be under the grill.",
      "Off the cardboard? Somebody's not eating.",
    ],
    bigpot: [
      "That pot is bigger than my brisket!",
      "Look at that pile! I smell dessert money!",
      "Big pot! Somebody hold my tongs.",
    ],
  },
};

// Generic fallbacks if a character/situation is missing.
const GENERIC = {
  call: ['{amount}. Let\'s go.'], raise: ['Raise to {amount}!'], match: ['In.'], fold: ['I\'m out.'],
  egg: ['C\'mon {target}, bigger!'], preroll: ['Here goes.'], r456: ['4-5-6!'], r123: ['1-2-3...'],
  trips: ['Trips!'], good: ['Nice.'], meh: ['Meh.'], nohand: ['Again.'], react_good: ['Nice one, {target}.'],
  react_bad: ['Ouch, {target}.'], win: ['Mine!'], lose: ['Next time, {target}.'], broke: ['I\'m broke.'],
  roast: ['Bye {target}!'], sitout: ['Sitting out, {target}?'], youwin: ['Nice, {target}.'], shootoff: ['Tie! Roll off, {target}!'],
};

const recent = new Map(); // key -> array of recently used indices

export function say(char, situation, vars = {}) {
  const pool = (LINES[char] && LINES[char][situation]) || GENERIC[situation] || ['...'];
  const key = char + '|' + situation;
  const used = recent.get(key) || [];
  const fresh = pool.map((_, i) => i).filter(i => !used.includes(i));
  const choices = fresh.length ? fresh : pool.map((_, i) => i);
  const idx = choices[Math.floor(Math.random() * choices.length)];
  used.push(idx);
  while (used.length > Math.max(0, pool.length - 1)) used.shift();
  recent.set(key, used);
  return fill(pool[idx], vars);
}

export function fill(tpl, vars = {}) {
  tpl = tpl.replace(/\{amount\} (bucks|dollars)\b/g, '{amount}');
  return tpl.replace(/\{(\w+)\}/g, (m, k) => {
    if (vars[k] == null) return k === 'target' ? PLAYER_NAME : m;
    return k === 'amount' ? '$' + vars[k] : String(vars[k]);
  });
}

export function lineCount(char) {
  return Object.values(LINES[char] || {}).reduce((n, a) => n + a.length, 0);
}
