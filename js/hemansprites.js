// He-Man reward sprites (docs/design.md "He-Man boss rewards"): one 12x12 picture for each Fundations boss reward
// (Sword of Power, Battle Cat, Shield of Grayskull, Battle Harness, Orko's Magic Hat, Man-At-Arms toolkit, Wind Raider,
// Ram-Man Helmet, Teela's Staff, Havoc Staff) plus the castle's Power of Grayskull. Original pixel art, no Mojang or
// licensed assets. Same shape as SPRITES in sprites.js ({ name: { rows: [...] } }, '.' is transparent, all rows of a
// sprite share one width).
//
// sprites.js merges HEMAN_SPRITES into SPRITES and HEMAN_PALETTE into PALETTE (one hook at the bottom of that file),
// exactly like wizardsprites.js. This file imports nothing, so there is no import cycle. HEMAN_PALETTE only ADDS keys;
// every ASCII and Greek key is taken, so the new keys are Cyrillic letters (tests/js/hemansprites.test.mjs checks that
// none collides with PALETTE, MOB_PALETTE, DEALER_PALETTE or WIZARD_PALETTE).

export const HEMAN_PALETTE = {
  "Ж": "#cfe6fa", // blade silver-blue, light
  "З": "#7aa8d0", // blade silver-blue, shade
  "Г": "#8ff0ff", // magic glow cyan
  "И": "#ffd84a", // gold, bright
  "Л": "#c98f10", // gold, dark
  "П": "#2fa64e", // Grayskull green
  "Ф": "#1d6b33", // dark green
  "Ц": "#f08a1e", // tiger orange
  "Ч": "#3a2410", // tiger stripe brown-black
  "Ш": "#c4262a", // saddle / helmet red
  "Э": "#7a5230", // leather brown
  "Ю": "#9b4fe0", // havoc purple
  "Я": "#52228f", // havoc dark purple
  "Б": "#ece6d2", // bone
  "В": "#c3ccd6", // silver
  "Д": "#76828f", // iron dark
};

export const HEMAN_SPRITES = {
  // Glowing silver blade rising to the top right, gold crossguard, brown grip, gold pommel.
  sword_of_power: { rows: [
    "..........ГГ",
    ".........ГЖГ",
    "........ГЖЗГ",
    ".......ГЖЗГ.",
    "...И..ГЖЗГ..",
    "....ИГЖЗГ...",
    ".....ИИИ....",
    "....Э.И.....",
    "...Э...Л....",
    "..Э.........",
    ".ЛЛ.........",
    "............",
  ] },
  // Tiger head: orange with dark stripes, green eyes, red helmet band and a red saddle strap at the neck.
  battle_cat: { rows: [
    "..ЦЦ....ЦЦ..",
    ".ЦЧЦЦЦЦЦЦЧЦ.",
    ".ЦЦШШШШШШЦЦ.",
    ".ЦЧЦЦЦЦЦЦЧЦ.",
    ".ЦПkЦЦЦЦkПЦ.",
    ".ЦЦЦЦЦЦЦЦЦЦ.",
    "..ЦЧЦwwЦЧЦ..",
    "..ЦЦwkkwЦЦ..",
    "...ЦwwwwЦ...",
    "....ЦЧЧЦ....",
    "..ШШШШШШШШ..",
    "...ШИШШИШ...",
  ] },
  // Round grey shield, green rim, gold boss in the middle and a green skull-ish slit pattern.
  shield_of_grayskull: { rows: [
    "..ППППППППП.",
    ".ПДДДДДДДДДП",
    ".ПДВВВВВВВДП",
    ".ПДВkВВВkВДП",
    ".ПДВВИИИВВДП",
    ".ПДВВИИИВВДП",
    ".ПДВВВkВВВДП",
    ".ПДВkkkkkВДП",
    "..ПДВВВВВДП.",
    "...ПДДДДДП..",
    "....ППППП...",
    "............",
  ] },
  // Brown leather chest harness with an iron cross and a gold buckle.
  battle_harness: { rows: [
    "..Э......Э..",
    "..ЭЭ....ЭЭ..",
    "..ЭДЭ..ЭДЭ..",
    "...ЭДДДДЭ...",
    "...ЭДДДДЭ...",
    "....ЭДДЭ....",
    "...ЭДДДДЭ...",
    "...ЭДДДДЭ...",
    "....ЭДДЭ....",
    "..ЭЭЭИИЭЭЭ..",
    "..ЭЭЭЭЭЭЭЭ..",
    "............",
  ] },
  // Floppy red wizard hat with a yellow brim and star.
  orko_hat: { rows: [
    "......ШШ....",
    ".....ШШШШ...",
    "....ШШШШШШ..",
    "....ШШИШШШ..",
    "...ШШИИИШШ..",
    "...ШШШИШШШШ.",
    "..ШШШШШШШШШ.",
    ".ШШШШШШШШШШ.",
    "ИИИИИИИИИИИИ",
    ".ИЛЛЛЛЛЛЛЛИ.",
    "............",
    "............",
  ].map((r) => r.padEnd(12, ".")) },
  // Crossed pick and axe: brown handles, silver heads.
  heman_toolkit: { rows: [
    "..ВВВ....ВВ.",
    ".ВДДДВ..ВДВ.",
    "ВД..ЭДВВДВ..",
    "....ЭЭ.ВД...",
    ".....ЭЭ.....",
    ".....ЭЭ.....",
    "....Э.Э.....",
    "...Э...Э....",
    "..Э.....Э...",
    ".Э.......Э..",
    "............",
    "............",
  ] },
  // Small green and white flying craft with white wings and a cyan canopy.
  wind_raider: { rows: [
    "............",
    ".....ПП.....",
    "....ПГГП....",
    "...ПППППП...",
    "ww.ПЖППЖП.ww",
    ".wwПППППП.w.",
    "..wwФФФФww..",
    "...wФФФФw...",
    "....ФППФ....",
    ".....ЛЛ.....",
    "............",
    "............",
  ] },
  // Round red-and-silver helmet with a silver band and ram-horn curls at the sides.
  ram_man_helmet: { rows: [
    "............",
    "....ШШШШ....",
    "..ШШШШШШШШ..",
    ".ШШШШШШШШШШ.",
    ".ШШВВВВВВШШ.",
    "ВШШВДДДДВШШВ",
    "ВВШВkВВkВШВВ",
    ".ВШВВВВВВШВ.",
    "..ВВДДДДВВ..",
    "...ВДДДДВ...",
    "............",
    "............",
  ].map((r) => r.padEnd(12, ".")) },
  // Gold staff with a green snake coiled on top and a gold shaft.
  teela_staff: { rows: [
    "....ППП.....",
    "...ПkПП.....",
    "...ППППП....",
    ".....ППП....",
    "....ППП.....",
    "....ИЛ......",
    ".....ИЛ.....",
    ".....ИЛ.....",
    "....ИЛ......",
    "....ИЛ......",
    "...ЛЛ.......",
    "............",
  ] },
  // Purple staff topped with a bone ram skull and glowing purple eyes.
  havoc_staff: { rows: [
    ".ББ....ББ...",
    "ББ.ББББ.ББ..",
    "Б.ББББББ.Б..",
    "..БЮББЮБ....",
    "...ББББ.....",
    "....ББ......",
    ".....Ю......",
    ".....Ю......",
    "....ЮЯ......",
    "....ЮЯ......",
    "...ЯЯ.......",
    "............",
  ].map((r) => r.padEnd(12, ".")) },
  // Skull-faced green castle with a glowing gold gate and towers.
  power_of_grayskull: { rows: [
    "И..И....И..И",
    "ПППП.ПП.ПППП",
    "ПФФП.ПП.ПФФП",
    "ПФФПППППППФП",
    ".ППБББББББП.",
    ".ПБkkБkkБП..",
    ".ПБkkБkkБП..",
    ".ПББББББББП.",
    ".ПББkБkБББП.",
    ".ППИИИИИИПП.",
    "ПФПИИИИИИПФП",
    "ПППППППППППП",
  ] },
};
