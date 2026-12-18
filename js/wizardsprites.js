// Wizard sprites (docs/design.md "Wand Wizard"): the Wand Wizard villager (14x24, the shared villager size), one 12x12
// picture for each of the nine Necklace Wizard necklaces, and one 12x12 picture for each of the nineteen Wand Wizard wands.
// Original pixel art, no Mojang assets. Same shape as SPRITES in sprites.js ({ name: { rows: [...] } }, '.' is transparent,
// all rows of a sprite share one width).
//
// sprites.js merges WIZARD_SPRITES into SPRITES and WIZARD_PALETTE into PALETTE (one hook at the bottom of that file), so
// every name here resolves through the normal sprite functions. This file imports nothing, so there is no import cycle.
// WIZARD_PALETTE only ADDS keys: none collides with PALETTE, MOB_PALETTE or DEALER_PALETTE (tests/js/wizardsprites.test.mjs
// checks all three). Every ASCII key was already taken, so the new keys are Greek letters (any one-character string works).

export const WIZARD_PALETTE = {
  "ι": "#c4e6fb", // ice blue, light
  "κ": "#6aa6d6", // ice blue, dark
  "λ": "#b4ef2a", // lime, main
  "μ": "#e4ffa0", // lime, light
  "ν": "#78b020", // lime, dark
  "ξ": "#8e5bd9", // mansion violet, main
  "ο": "#bd98f2", // mansion violet, light
  "π": "#5a3399", // mansion violet, dark
  "ρ": "#f2f2f2", // bonk balloon, white
  "σ": "#9fd8ff", // blizzard ice blue (snowball)
  "τ": "#8b5a2b", // pocket golem, nose and handle brown
  "υ": "#ff4500", // lava orange-red
  "φ": "#7fffd4", // bubble shield aquamarine
  "χ": "#c8ff00", // zoom boots lime-yellow
  "ψ": "#fff000", // lightning tickle yellow
  "ω": "#00c853", // healing rain green
  "Δ": "#6b4eff", // thunder stomp indigo
  "Θ": "#c2185b", // meteor crimson
  "Σ": "#5d6d7e", // Big Sir Bonk steel grey-blue
  "Ω": "#e040fb", // super star magenta
};

// ---- necklaces -------------------------------------------------------------------------------------------------------
// Every necklace shares the same chain loop (rows 0-3, iron links) and hangs its own gem below it (rows 4-9); the two
// bottom rows stay empty because the shop's "x3" badge covers the lower right of the picture. In a gem shape `a` is the gem's main colour, `b` its light edge and `c` its dark edge; chains and gems are fixed per necklace by
// necklace() below. A shape is six rows of 12 chars.
const CHAIN = ["..Z......Z..", "...d....d...", "....d..d....", ".....ZZ....."];
const BLANK = ["............", "............"];
const HEART = [
  ".cbbc..cbbc.", "cbaaaaaaaaac", ".caaaaaaaac.", "..caaaaaac..", "...caaaac...", ".....cc.....",
];
const ROUND = [
  "...cbbbbc...", "..cbaaaaac..", "..caaaaaac..", "..caaaaaac..", "...caaaac...", "....cccc....",
];
const DIAMOND = [
  "....cbbc....", "...cbaaac...", "..cbaaaaac..", "..caaaaaac..", "...caaaac...", ".....cc.....",
];
const SQUARE = [
  "..cbbbbbbc..", "..cbaaaaac..", "..caaaaaac..", "..caaaaaac..", "..caaaaaac..", "..cccccccc..",
];
const PYRAMID = [
  ".....cc.....", "....cbac....", "...cbaaac...", "..cbaaaaac..", ".cbaaaaaaac.", "cccccccccccc",
];
const HOUSE = [
  "....cbbc....", "...cbaaac...", "..cbaaaaac..", "..caaaaaac..", "..caacaaac..", "..cccccccc..",
];
const CAP = [
  "...cccccc...", "..crwrrwrc..", ".crrrrrrrrc.", ".crwrrrwrrc.", ".cccccccccc.", ".....FF.....",
];

/**
 * One necklace sprite: the shared chain over a gem `shape`, with `a`/`b`/`c` swapped for the gem's main/light/dark palette
 * chars, then `marks` ([gem row 0-5, col, char]) stamped on top for a small motif (blossom, snowflake, sun, vein).
 */
function necklace(shape, a, b, c, marks = []) {
  const rows = CHAIN.concat(shape, BLANK).map((r) => r.split(""));
  for (const row of rows.slice(CHAIN.length)) {
    for (let i = 0; i < row.length; i++) {
      if (row[i] === "a") row[i] = a;
      else if (row[i] === "b") row[i] = b;
      else if (row[i] === "c") row[i] = c;
    }
  }
  for (const [r, col, ch] of marks) rows[CHAIN.length + r][col] = ch;
  return { rows: rows.map((r) => r.join("")) };
}

// ---- wands -----------------------------------------------------------------------------------------------------------
/**
 * One wand sprite: a diagonal handle from the lower left up to (row 4, col 7), then a 5-row, 6-column glowing `tip` whose
 * top-left corner is (row 0, col 6) ('.' in a tip row keeps whatever is under it). `main`/`dark` colour the handle (dark
 * is the shaded lower-right edge); `start` is the first handle row (11 = full length, larger = a shorter wand); `thick`
 * adds a second main cell to each handle row; `marks` ([row, col, char]) are stamped on the handle (bamboo joints).
 */
function wand(main, dark, tip, { start = 11, thick = false, marks = [] } = {}) {
  const g = Array.from({ length: 12 }, () => Array(12).fill("."));
  for (let r = 4; r <= start; r++) {
    const col = 11 - r;
    if (r >= 5 && col + 1 < 12) g[r][col + 1] = dark;
    g[r][col] = main;
    if (thick && r >= 6) g[r][col - 1] = main;
  }
  for (const [r, col, ch] of marks) g[r][col] = ch;
  tip.forEach((line, r) => {
    for (let i = 0; i < line.length; i++) if (line[i] !== ".") g[r][6 + i] = line[i];
  });
  return { rows: g.map((r) => r.join("")) };
}

export const WIZARD_SPRITES = {
  // villager_wand_maker: purple starry wizard hat, long white beard, purple robe with a gold collar, belt and hem
  // (the Necklace Wizard is blue). Built on the shared villager skeleton (head cols 3-10, folded-arms band, long robe).
  villager_wand_maker: { rows: [
    "......MM......", ".....MMyM.....", "....MMwMMM....", "..mmmmmmmmmm..",
    "...iiiiiiii...", "...iHHHHHHi...", "...iwLiiLwi...", "...iiijjiii...",
    "...wwwjjwww...", "...wwwwwwww...", "...wwwwwwww...", "....wwwwww....",
    "..yyyyyyyyyy..", "..mmmmmmmmmm..", "..MMMMMMMMMM..", "..MmmiiiimmM..",
    "..MMMMMMMMMM..", "...mmmmmmmm...", "...mmmymmmm...", "...mmmmmmmm...",
    "...mmmmmmmm...", "...mmmmmmmm...", "...mmmMMmmm...", "...yyyyyyyy...",
  ] },

  // Necklaces: one colour (and gem shape) per destination, matched to its place.
  // nec_home: a purple heart with a white glint
  necklace_home: necklace(HEART, "5", "7", "6", [[1, 2, "w"]]),
  // nec_cherry: a cherry-pink gem with a white cherry blossom and a gold heart
  necklace_cherry: necklace(ROUND, "p", "F", "P", [[1, 5, "w"], [2, 4, "w"], [2, 6, "w"], [3, 5, "w"], [2, 5, "y"]]),
  // nec_shipwreck: a sea-teal diamond
  necklace_shipwreck: necklace(DIAMOND, "4", "0", "9", [[1, 5, "w"]]),
  // nec_snowy: an icy white-blue diamond with a snowflake
  necklace_snowy: necklace(DIAMOND, "ι", "w", "κ", [[1, 5, "w"], [2, 4, "w"], [2, 5, "w"], [2, 6, "w"], [2, 7, "w"], [3, 5, "w"], [3, 6, "w"]]),
  // nec_savanna: an orange gem with a golden sun
  necklace_savanna: necklace(ROUND, "o", "f", "O", [[2, 4, "y"], [2, 5, "y"], [2, 6, "y"], [1, 5, "y"], [3, 5, "y"]]),
  // nec_jungle: a green square gem with a pale leaf vein
  necklace_jungle: necklace(SQUARE, "e", "l", "E", [[1, 4, "l"], [2, 5, "l"], [3, 6, "l"], [4, 7, "l"]]),
  // nec_desert: a gold pyramid
  necklace_desert: necklace(PYRAMID, "y", "I", "Y"),
  // nec_mushroom: a red mushroom cap with white spots (the `a`/`b`/`c` slots are unused: CAP carries its own colours)
  necklace_mushroom: necklace(CAP, "r", "r", "R"),
  // nec_mansion: a violet little mansion (roof, walls and a dark door)
  necklace_mansion: necklace(HOUSE, "ξ", "ο", "π"),

  // Wands: a diagonal handle with a glowing tip, colour matched to the base item.
  // wnd_fireworks: a blaze-orange rod ending in a firework burst
  wand_fireworks: wand("f", "O", ["..f..y", ".yoOo.", "foyyof", ".yoOo.", "..f.r."]),
  // wnd_chicken: a green bamboo cane with joints, ending in a chicken-yellow star
  wand_chicken: wand("l", "L", ["...y..", "..yIy.", ".yIwIy", "..yIy.", "...y.."], { marks: [[8, 3, "E"], [6, 5, "E"]] }),
  // wnd_launch: a blue breeze rod ending in a swirling wind ring
  wand_launch: wand("q", "Q", ["..wcw.", ".cq.qc", ".c.w.c", "..cqc.", "......"], { marks: [[8, 3, "c"]] }),
  // wnd_rainbow: a white rod ending in a striped rainbow ball
  wand_rainbow: wand("w", "W", ["..rrr.", ".rwooo", ".yyyyy", "..eee.", "..bbb."]),
  // wnd_bounce: a brown stick ending in a bright lime bouncing ball
  wand_bounce: wand("n", "N", ["..μλλ.", ".μλλλν", ".λλλλν", "..λλν.", "......"]),
  // wnd_giant: a thick copper rod ending in a big copper knob with a yellow spark
  wand_giant: wand("1", "2", ["..33y.", ".31113", ".11211", "..112.", "......"], { thick: true }),
  // wnd_tiny: a short purple rod ending in a small amethyst crystal
  wand_tiny: wand("5", "6", ["...7.w", "..757.", "..565.", "..656.", "......"], { start: 8 }),
  // wnd_bonk: a pale rod ending in a big white balloon with a shine and a string
  wand_bonk: wand("W", "z", ["..ρρρ.", ".ρwρρW", ".ρρρρW", "..ρWW.", ".g...."]),
  // wnd_blizzard: an ice-blue rod ending in a snowball with flying snowflakes
  wand_blizzard: wand("q", "Q", ["..σσσ.", ".σιwσκ", "wσwσσκ", ".κσσκw", "..κκ.."]),
  // wnd_golem: a brown rod ending in a little iron golem head with a brown nose and a red poppy
  wand_golem: wand("τ", "N", [".dddd.", "dkddkd", "ddττdr", ".zzzz.", "..zz.."]),
  // wnd_lava: a thick obsidian rod ending in a blazing fireball with sparks (the most expensive wand)
  wand_lava: wand("%", "$", ["y.fυ.y", ".υfyfυ", "fυyyυf", ".υfυυR", "..RR.."], { thick: true }),
  // wnd_bubble: a teal rod ending in a big aquamarine bubble with a shine and a small bubble beside it
  wand_bubble: wand("8", "9", ["..www.", ".wφφφw", "wφwφφw", "wφφφφw", ".wφφw."]),
  // wnd_zoom: a lime rod ending in a lime boot-shaped burst with white speed lines
  wand_zoom: wand("ν", "N", [".μχχχ.", "wχχμχχ", ".χχχχ.", "w.χχ..", "ww.χ.."]),
  // wnd_tickle: a gold rod ending in a yellow lightning bolt with a white spark
  wand_tickle: wand("y", "Y", ["..ψψψ.", "..ψψ..", ".ψψψψψ", "..ψψ.w", ".ψ.w.."]),
  // wnd_rain: a green rod ending in a little grey cloud with blue raindrops and green hearts
  wand_rain: wand("e", "E", ["..WWW.", ".WWWWW", ".q.ω.q", "..q.q.", ".ω.q.ω"]),
  // wnd_stomp: a stone rod ending in an indigo shock-burst with a yellow spark and rubble
  wand_stomp: wand("g", "G", ["..Δ.Δ.", ".ΔΔΔΔΔ", "ΔΔyΔΔΔ", ".ΔΔΔΔ.", "g.gg.g"]),
  // wnd_meteor: a dark rod ending in a crimson rock with a flaming tail (the most dangerous wand on a low shelf)
  wand_meteor: wand("^", "%", ["o...ΘΘ", ".o.ΘkΘ", "..ΘΘΘΘ", ".yΘΘkΘ", "yy.ΘΘ."]),
  // wnd_bigbonk: a thick iron rod ending in a big steel golem head with dark eyes and a nose
  wand_bigbonk: wand("z", "Z", ["ΣΣΣΣΣΣ", "ΣkΣΣkΣ", "ΣΣnnΣΣ", "ΣΣΣΣΣΣ", ".ΣΣΣΣ."], { thick: true }),
  // wnd_star: a thick gold rod ending in a big magenta star with a white glint (the most expensive wand)
  wand_star: wand("y", "Y", ["..ΩΩ..", "ΩΩΩΩΩΩ", ".ΩwwΩ.", "..ΩΩ..", ".Ω..Ω."], { thick: true }),
};
