// TNT sprites (docs/design.md "TNT at the Block Dealer"): five 12x12 pictures for the Block Dealer's explosives: tnt,
// gunpowder, big_tnt, mega_tnt, giga_tnt. Original pixel art, no Mojang assets. Same shape as SPRITES in sprites.js
// ({ name: { rows: [...] } }, '.' is transparent, all rows of a sprite share one width).
//
// sprites.js merges TNT_SPRITES into SPRITES and TNT_PALETTE into PALETTE (one hook at the bottom of that file), like
// hemansprites.js. This file imports nothing. TNT_PALETTE only ADDS keys (Cyrillic letters no other palette uses;
// tests/js/tntsprites.test.mjs checks that none collides).
// Big, Mega and Giga grow: a longer fuse with a bigger spark, a glow, and an orange, purple or gold band.

export const TNT_PALETTE = {
  "Ъ": "#ffe14a", // spark yellow
  "Ы": "#ff8a1e", // spark orange
  "Ь": "#8a6a3a", // fuse brown
  "Є": "#d03a30", // TNT red
  "Ї": "#8f1f1c", // TNT dark red
  "Ђ": "#efe8d8", // white band
  "Ѓ": "#3a2a2a", // band lettering
  "Ѕ": "#ff9a1e", // orange band (Big)
  "І": "#9b4fe0", // purple band (Mega)
  "Ј": "#ffd23a", // gold band (Giga)
  "Љ": "#fff2a0", // glow
  "Њ": "#6a6a74", // gunpowder grey
  "Ћ": "#2e2e36", // gunpowder dark
  "Ќ": "#a8a8b2", // gunpowder light
};

/** The block part (rows 3-11) of a TNT picture: `b` = band colour key, `t` = lettering key on the band. */
function body(b, t) {
  return [
    "ЇЇЇЇЇЇЇЇЇЇЇЇ",
    "ЇЄЄЄЄЄЄЄЄЄЄЇ",
    `Ї${b.repeat(10)}Ї`,
    `Ї${b}${t}${t}${b}${t}${b}${t}${t}${b}${b}Ї`,
    `Ї${b}${b}${t}${b}${t}${t}${b}${t}${b}${b}Ї`,
    `Ї${b}${b}${t}${b}${t}${b}${b}${t}${b}${b}Ї`,
    `Ї${b.repeat(10)}Ї`,
    "ЇЄЄЄЄЄЄЄЄЄЄЇ",
    "ЇЇЇЇЇЇЇЇЇЇЇЇ",
  ];
}

export const TNT_SPRITES = {
  // Plain TNT: red block, white band, one small spark.
  tnt: { rows: [
    "......Ъ.....",
    ".....ЫЬ.....",
    ".....Ь......",
    ...body("Ђ", "Ѓ"),
  ] },
  // A little heap of grey powder with a lighter top and dark specks.
  gunpowder: { rows: [
    "............",
    "............",
    "............",
    ".....ЌЌ.....",
    "....ЌЌЌЌ....",
    "...ЌЌЌЌЌЌ...",
    "...ЊЊЌЌЊЊ...",
    "..ЊЊЊЋЊЊЊЊ..",
    ".ЊЋЊЊЊЊЋЊЊЊ.",
    ".ЊЊЊЊЋЊЊЊЊЊ.",
    "ЋЊЊЋЊЊЊЊЋЊЊЋ",
    "ЋЋЋЋЋЋЋЋЋЋЋЋ",
  ] },
  // Big TNT: bigger spark, orange band.
  big_tnt: { rows: [
    ".....ЪЫЪ....",
    "......ЫЬ....",
    ".....Ь......",
    ...body("Ѕ", "Ѓ"),
  ] },
  // Mega TNT: tall spark with a glow, purple band.
  mega_tnt: { rows: [
    "....ЉЪЫЪЉ...",
    ".....ЪЫЪ....",
    "......Ь.....",
    ...body("І", "Ђ"),
  ] },
  // Giga TNT: a full halo of glow around a huge spark, gold band, glowing lettering.
  giga_tnt: { rows: [
    "...ЉЪЫЫЪЉ...",
    "....ЉЫЪЉ....",
    ".....ЉЬЉ....",
    ...body("Ј", "Ї"),
  ] },
};
