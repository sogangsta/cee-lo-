# DEAD MONEY — bespoke asset spec (single source of truth)

Game: photoreal, dark, gritty 1994 Los Angeles street Cee-lo. Player sits in a circle of 3–5 rivals; pot grows; rivals trash-talk and raise; you can ante items. Debt story: owe Blue set (Deuce), Red set (Rook), Golden Lotus triad (Uncle Lau + Kenny), loan shark Pops. All crews fictional: no real gang names, hand signs, logos, brands or legible text unless the asset IS text (logo, stamps, IOUs).

## House style (append to every still prompt, adapted)
Photorealistic, 1994 Los Angeles at night, harsh orange sodium streetlight and/or neon, deep crushed shadows, 35mm Kodak Vision 500T / Portra 800, heavy film grain, cinematic, gritty, no text, no logos. People are real, dignified, specific adults — no caricature, no phonetic-accent tropes. Wardrobe: flannels, Dickies, white tees, satin jackets (no logos), leather, bandanas only for the two sets (blue / red).

## STYLE LOCK (added after the first QC pass; applies to every still from now on)
End every prompt with: "Single full-bleed photograph, no border, no frame, no white edge, no collage, no split panels, no grid. Gritty documentary realism, not glossy advertising: real skin texture, sweat, grime, worn fabric; practical light only (sodium streetlight, neon, bare bulbs, headlights); crushed blacks; Kodak Vision 500T film grain." For cut-outs on black, keep the same lighting and grit (warm overhead light, worn textures). For close-up portraits, keep the 85mm, eye-level, night-location framing used by the existing cast. QC rule: reject (log) any output with a border, a collage or a clean studio/stock-photo look.

## Models (Figma Weave). The user has APPROVED these exact runs and prices; pass acknowledgedCost exactly.
- Stills: Nano Banana Pro, id `af5a6789-c7af-4c46-9a42-70222654e55b`, 11 credits. Inputs: `prompt`, optional `image_1` (reference image URL — use for every variant of a character so it is the same person), params `aspect_ratio`, `resolution` ("2K").
- Animation: Kling First & Last Frame, id `85caf705-a459-48dd-96cd-953a04b4c08e`, 55 credits, inputs `image` (first frame URL), `tail_image_url` (last frame URL), `prompt`, `negative_prompt`, param `duration` 5.
- Poll with weave_get_model_run_output; download with curl from blobs.figma.com URLs (s3-alpha-sig.figma.com is blocked from the shell — re-poll later and it usually returns a blobs.figma.com URL).
- NO re-rolls or extra runs beyond this list without the parent asking the user. If a result is bad, record it in the status file and move on.

## File layout (site root: /home/claude/ceelo/site/)
- assets/chars/<id>.jpg, <id>_win.jpg, <id>_lose.jpg, <id>_throw.jpg — 512x512 JPEG q82 (throw 768x768)
- assets/anim/<id>_idle.mp4, <id>_win.mp4, <id>_lose.mp4 — 480x480 H.264, no audio, crf 30, -preset veryfast, +faststart, also a poster jpg
- assets/loc/<id>_floor.jpg (1536x1536 q86), <id>_intro.jpg (1080x1920 q80)
- assets/items/<id>.png — transparent cut-out, 512px max side
- assets/stamps/<id>.png — transparent (luma key from black), 1024px wide
- assets/ui/ — logo.png (transparent), hands_shake.png, hand_release.png, pockets.png, pager.png, polaroid.png, tape.png, cash_pile.png, bill.png, cash_stack.png, pawn_tag.png (transparent cut-outs); ledger.jpg, leather.jpg, dust.jpg (screen blend), map.jpg, dice_faces.jpg, icon.png (512)
- assets/story/ — prologue.jpg, raid.jpg, ending_good.jpg, ending_bad_<deuce|rook|lau|pops>.jpg, paid_<creditor>.jpg, collect.jpg, vig.jpg, torn_iou.jpg, iou_<creditor>.jpg, title.jpg (1080x1920 q80; title.jpg also 1920 wide 16:9)
Transparent cut-outs: items/hands on black → use `rembg` (pip) if it installs, else a careful luma/colour key with feathered edge. Stamps/logo/dust → luma key.
Status file: /home/claude/ceelo/status/<agent>.json — {id: {run, url, file, ok, note}} updated as you go, so other agents can read finished URLs.

## Characters (17). Creditors already have neutral portraits (blob URLs in site/tools/fetch_images.py).
Creditors: deuce (Blue set OG, late 30s, blue bandana headband, blue flannel, gold chain, grey-flecked beard, scar through eyebrow), rook (Red set shooter, early 20s, red bandana, red satin jacket, toothpick), pops (loan shark, black leather, bucket hat, gold tooth, shades), lau (Golden Lotus triad boss, 60s, black silk shirt, jade ring), kenny (triad enforcer, mid 20s, undercut, leather jacket, cheek scar).
Rivals (new, all adults):
- smokey — heavyset 50s pitmaster, black Pendleton, sunglasses at night, toothpick, sauce-stained apron string, laid-back menace
- tray — 20, wiry, cornrows, oversized white tee, gold grill, hyperactive mouth
- bigmo — huge bodybuilder 30s, ribbed tank top, thick gold rope chain, quiet intimidation
- chuy — Chicano lowrider builder 30s, shaved head, pencil moustache, white tee, creased khakis, rosary, calm
- ree — Lady Ree, 30s woman hustler, door-knocker earrings, black leather blazer, sharp lip liner, unimpressed stare
- professor — 60s numbers runner, wire glasses, cardigan, pencil behind ear, notebook
- sarge — 50s Vietnam vet, olive field jacket, grey beard, dog tags, thousand-yard stare
- rico — 40s high roller, slicked hair, open silk shirt, gold rings, smug
- kat — 20s woman, box braids, black hoodie, chewing gum, fearless
- ox — huge quiet Samoan man 30s, black tee, forearm tattoos, gentle until he isn't
- duke — 70s dapper gambler, fedora, three-piece suit, cane, toothpick, old-school
- jin — 30s Koreatown card shark, slick hair, bomber jacket, cigarette, cool
Per character stills: neutral close-up portrait (rivals only — new), `_win` (smug/celebrating, cash), `_lose` (furious), `_throw` (full body 3/4, crouched, mid-throw, dice tumbling, on night asphalt). Variants MUST pass the neutral portrait as image_1 and say "same man/woman, same face, same clothes".
Per character animation (Kling F&L, 5 s): `_idle` first=last=neutral, prompt: subtle loopable idle — takes a drag of a cigarette and exhales smoke OR sips from a brown-paper-bagged bottle, glances around, shifts weight, breathing; end exactly matching start pose. `_win` first=neutral, last=_win: erupts celebrating (fist pump, laughing, slapping cash, shouting) and settles into the win pose. `_lose` first=neutral, last=_lose: explodes in anger (kicks the ground, throws hat/bottle down, shouts, points) and settles into the lose pose. negative_prompt: "text, logos, extra limbs, morphing face, cartoon, weapons".

## Locations (12). alley, liquorlot, chinatown, garage exist or are rendering. New: projects (courtyard stairwell, chalk marks, concrete), laundromat (back lot by dryer vents, cracked linoleum/concrete), handball (park court, painted lines, chain-link), lariver (concrete channel under freeway, graffiti, trickle of water), barbershop (back room, checkerboard linoleum, clippers on counter), motel (parking lot, painted stall numbers, ice machine glow), carwash (wet grated concrete bay, soap foam, coin box), rooftop (tar and gravel, AC units, downtown skyline glow).
- `_floor`: 1:1 straight top-down rolling surface, overhead pool of light, darker corners, curb/step/baseboard along the BOTTOM edge, centre clear, scattered small debris near edges only, no people/dice/money/text.
- `_intro`: 9:16 establishing shot of the place at night with people in it, no legible text.

## Items (16) — 1:1 product shot, isolated on pure black, warm overhead light, worn/real, no brands, no legible text
Player: watch (gold wristwatch, scratched), wallet (worn black leather, bulging), chain (gold rope chain), carkeys (keys on a ring with a small chrome lowrider-chain-steering-wheel keychain), pager (black pager, blank screen), walkman (cassette player with foam headphones), sneakers (pair of white leather high-tops, no logos), ring (gold nugget ring), jacket (folded black satin jacket, no logo), boombox (silver boombox).
Rival: pinkslip (folded vehicle title paper, pink, no legible text), scratchoff (lottery scratch ticket, partly scratched, no legible text), grill (gold teeth grill), earrings (diamond stud earrings in palm), camera (instant camera), cigarbox (cigar box stuffed with cash).

## Stamps — same style as existing (distressed rubber stamp, single word(s), rough border, slight rotation, pure black bg). Colours: red = bad, orange = neutral, green = good, off-white = info.
New: onetwothree "1-2-3" (red), nodice "NO DICE" (off-white), shootoff "SHOOT OFF" (orange), cocked "COCKED" (off-white), collected "COLLECTED" (red), push "PUSH" (off-white), tappedout "TAPPED OUT" (red), fiveoh "5-0" (blue-red), point "POINT" (orange), payday "PAYDAY" (green), houseeats "HOUSE EATS" (red), lastchance "LAST CHANCE" (red), raise "RAISE" (orange), call "CALL" (off-white), fold "FOLD" (off-white), allin "ALL IN" (red), pawned "PAWNED" (orange).

## Story / UI stills
prologue (9:16: pager buzzing on a motel nightstand, 911 code glow, unpaid bills, dim), raid (9:16: police spotlight and red-blue lights flooding an alley, players scattering, cash flying), paid_<deuce|rook|lau|pops> (9:16: that creditor pocketing a rubber-banded stack, curt nod, their location; use creditor portrait as image_1), ending_bad_<deuce|rook|lau> (9:16 menace, no visible violence or weapons: deuce = blue-bandana crew boxing you in against a chain-link fence in headlights; rook = your '64 Impala being driven away by red-jacket figures while you stand in the street; lau = the mahjong room door shutting, Kenny's silhouette in red light), torn_iou (hands tearing an IOU slip in half), vig (a pen re-writing a bigger number on an IOU slip, crossed-out old number), iou_<creditor> (handwritten IOU slip: "IOU $500 — DEUCE", "$1,000 — ROOK", "$2,500 — LAU", "$5,000 — POPS"), collect (creditor's hand snatching a fold of cash from yours), map (90s street-atlas page of South LA with a few hand-drawn red circles, no legible street names), icon (single ivory die on wet asphalt, sodium glow, square app icon), hand_release (open hand just releasing three dice, motion blur, on black), pockets (hands pulling out empty trouser pockets, lint, on black), bill (single crumpled green banknote, no legible denominations, on black), cash_stack (rubber-banded stack of bills, on black), pawn_tag (manila pawn tag with string, blank, on black).
