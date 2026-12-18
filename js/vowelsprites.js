// Vowel Swap pictures (docs/design.md, Vowel Swap): the CVC-word pictures that no earlier sprite file drew, plus the three
// vowel keyword pictures (kw_apple /ă/, kw_octopus /ŏ/, kw_up /ŭ/). Original pixel art, no Mojang or licensed assets.
// Same shape as SPRITES in sprites.js ({ name: { rows: [...] } }, '.' is transparent, every sprite 12 wide and 12 tall).
//
// Words whose picture already existed and depicts the object are REUSED from sprites.js, not redrawn here: map, hat, sock,
// pot, pan, fox, hut, bag, rug, mud, duck, nut, log, sun, bat (bat is the flying animal, drawn in sprites.js).
//
// sprites.js merges VOWEL_SPRITES into SPRITES and VOWEL_PALETTE into PALETTE (one hook at the bottom of that file), like
// hemansprites.js. This file imports nothing, so there is no import cycle. VOWEL_PALETTE only ADDS keys (lower-case
// Cyrillic, which no other palette uses); tests/js/vowelsprites.test.mjs checks for collisions.

export const VOWEL_PALETTE = {
  "ж": "#b45fe0", // octopus purple, light
  "з": "#7a35a8", // octopus purple, shade
  "ш": "#8a2a6b", // jam
};

// Drawn art is centred vertically on a 12-row canvas, so each picture below lists only its own rows. Every row must
// already be exactly 12 wide, and a picture may not be taller than 12; anything else throws at import (loud failure).
function fit(name, rows) {
  if (rows.length > 12) throw new Error(`vowelsprites: ${name} has ${rows.length} rows (max 12)`);
  for (const r of rows) if ([...r].length !== 12) throw new Error(`vowelsprites: ${name} has a row of width ${[...r].length}: ${r}`);
  const top = Math.floor((12 - rows.length) / 2);
  const blank = ".".repeat(12);
  return { rows: [...Array(top).fill(blank), ...rows, ...Array(12 - top - rows.length).fill(blank)] };
}

export const VOWEL_SPRITES = {
  // Blue baseball cap, brim to the right.
  cap: fit("cap", [
    "....bbbb....",
    "..bbbbbbbb..",
    ".bbbbbbbbbb.",
    ".bbbbwbbbbb.",
    "bbbbbbbbbbbb",
    "BBBBBBBBBBBB",
    "...BBBBBBBBB",
  ]),
  // Blue cup with a handle on the right and a saucer.
  cup: fit("cup", [
    ".BBBBBBBB...",
    ".bwbbbbbbbbb",
    ".bwbbbbbbb.b",
    ".bwbbbbbbb.b",
    ".bbbbbbbbbbb",
    "..bbbbbbbb..",
    "..bbbbbbbb..",
    "...BBBBBB...",
    "..wwwwwwww..",
  ]),
  // Grey boulder with a light highlight.
  rock: fit("rock", [
    "....GGGG....",
    "..GGggggGG..",
    ".GggggggggG.",
    ".GgwwgggggG.",
    "GggwgggggggG",
    "GgggggGgggGG",
    "GgggggggGggG",
    "GGGGGGGGGGGG",
  ]),
  // Upright mop: wooden handle, blue clamp, shaggy grey head (grey so it shows on the cream card).
  mop: fit("mop", [
    ".....nn.....",
    ".....nn.....",
    ".....nn.....",
    ".....nn.....",
    ".....nn.....",
    "....BBBB....",
    "..gggggggg..",
    ".gggggggggg.",
    ".gGgggggGgg.",
    ".gggggggggg.",
    "g.gg.gg.gg.g",
  ]),
  // Spinning top: stick on top, red and yellow bands, point at the bottom.
  top: fit("top", [
    ".....nn.....",
    ".....nn.....",
    "..rrrrrrrr..",
    ".rrwyyyyyrr.",
    ".rrrrrrrrrr.",
    "..yyyyyyyy..",
    "...rrrrrr...",
    "....yyyy....",
    ".....rr.....",
    ".....kk.....",
  ]),
  // Orange cat face: pointed ears, black eyes, pink nose, white muzzle.
  cat: fit("cat", [
    ".oo......oo.",
    ".ooo....ooo.",
    ".oooooooooo.",
    ".ookooookoo.",
    ".ooooppoooo.",
    ".oooowwoooo.",
    "..oooooooo..",
    "...oooooo...",
  ]),
  // Camp cot: white pillow, blue blanket, canvas, four legs.
  cot: fit("cot", [
    ".wwwbbbbbbb.",
    "wwwwbbbbbbbb",
    "tttttttttttt",
    "NNNNNNNNNNNN",
    ".n........n.",
    ".n........n.",
    ".n........n.",
    "nn........nn",
  ]),
  // Ladybird seen from above: red wings with black spots, black head and legs.
  bug: fit("bug", [
    "...k....k...",
    "....k..k....",
    "....kkkk....",
    "..rrrkkrrr..",
    ".rrkrkkrrkr.",
    "krrrrkkrrrrk",
    ".rrrrkkrrrr.",
    "krkrrkkrrkrk",
    "..rrrkkrrr..",
    "....rkkr....",
  ]),
  // Blue-and-white cloth rag with a torn, ragged lower edge.
  rag: fit("rag", [
    ".bbbbbbbbbb.",
    "bbwbbbwbbbbb",
    "bbbbbbbbbwbb",
    "bwbbbbbbbbbb",
    "bbbbbbwbbbbb",
    "bbbbbbbbbbbb",
    ".bbbb.bbbbb.",
    "bbb....bbb..",
    "bb......b...",
  ]),
  // Ham: pink meat with darker underside, white bone sticking out of the top.
  ham: fit("ham", [
    "........ww..",
    "........ww..",
    "..pppppppp..",
    ".pppwppppPp.",
    "pppppppppPPp",
    "ppppppppPPPp",
    ".pppppppPPp.",
    "..pPPPPPP...",
    "....PPPP....",
  ]),
  // Desk fan: grey cage, blue blades round a yellow hub, stand.
  fan: fit("fan", [
    "...gggggg...",
    "..g.bb.bb.g.",
    ".g..bbbb..g.",
    ".g...byb..g.",
    ".g..bbbb..g.",
    "..g.bb.bb.g.",
    "...gggggg...",
    ".....GG.....",
    ".....GG.....",
    "...GGGGGG...",
  ]),
  // Yellow taxi cab with a roof sign, cyan windows, checker stripe, black wheels.
  cab: fit("cab", [
    "....kkkk....",
    "....kyyk....",
    "...yyyyyy...",
    "..ycccycccy.",
    "yyyyyyyyyyyy",
    "kwkwkwkwkwkw",
    "yyyyyyyyyyyy",
    ".kkk....kkk.",
    ".kgk....kgk.",
    ".kkk....kkk.",
  ]),
  // Bear cub face: round ears, dark eyes, tan muzzle with a black nose.
  cub: fit("cub", [
    ".nnn....nnn.",
    ".nNn....nNn.",
    ".nnnnnnnnnn.",
    ".nnknnnnknn.",
    ".nnntttttnn.",
    ".nnntkktnnn.",
    "..nnnnnnnn..",
    "...nnnnnn...",
  ]),
  // Wooden dock: planks over blue water, posts standing in the water.
  dock: fit("dock", [
    "TTTTTTTTTTTT",
    "tttttttttttt",
    ".N...N...N..",
    "qNqqqNqqqNqq",
    "qNqQqNqQqNqQ",
    "QqQqQqQqQqQq",
  ]),
  // Gold padlock with a grey shackle and a black keyhole.
  lock: fit("lock", [
    "...gggggg...",
    "..gg....gg..",
    "..g......g..",
    "..g......g..",
    ".yyyyyyyyyy.",
    ".yyyyyyyyyy.",
    ".yyyykkyyyy.",
    ".yyyykyyyyy.",
    ".YYYYYYYYYY.",
    "..YYYYYYYY..",
  ]),
  // Corn on the cob: yellow kernels wrapped in green husk leaves.
  cob: fit("cob", [
    "....yyyy....",
    "...yyyyyy...",
    "...yYyyYy...",
    "...yyyyyy...",
    "...yYyyYy...",
    "...yyyyyy...",
    "..lyyyyyyl..",
    "..llyyyyll..",
    "...LllllL...",
    "....LLLL....",
  ]),
  // Jam jar: red lid, clear glass, purple jam, white label.
  jam: fit("jam", [
    "...rrrrrr...",
    "...RRRRRR...",
    "..wшшшшшшw..",
    ".wшшшшшшшшw.",
    ".wшwwwwwwшw.",
    ".wшwwwwwwшw.",
    ".wшшшшшшшшw.",
    ".wшшшшшшшшw.",
    "..wwwwwwww..",
  ]),
  // Clay jug: cork, narrow neck, round body, loop handle on the right.
  jug: fit("jug", [
    "....NNN.....",
    "....ooo.....",
    "...oooooooo.",
    "..ooooooo.oo",
    ".oowooooo.oo",
    ".oowoooooooo",
    ".ooooooooo..",
    ".oooooooOO..",
    ".oooooooOO..",
    "..OOOOOOO...",
  ]),
  // Brown dog face: floppy dark ears, white muzzle, black nose, pink tongue.
  dog: fit("dog", [
    "..nn....nn..",
    ".NNnnnnnnNN.",
    ".NNnnnnnnNN.",
    ".NNnknnknNN.",
    ".NNnnnnnnNN.",
    "..nnwwwwnn..",
    "..nnwkkwnn..",
    "....wppw....",
    ".....pp.....",
  ]),
  // Yellow school bus: roof, cyan windows, black stripe, black wheels.
  bus: fit("bus", [
    "yyyyyyyyyyyy",
    "yccyccyccycc",
    "yccyccyccycc",
    "yyyyyyyyyyyy",
    "kkkkkkkkkkkk",
    "yyyyyyyyyyyy",
    "ykkkyyyykkky",
    ".kgk....kgk.",
    ".kkk....kkk.",
  ]),
  // Grey bathtub (grey so it shows on the cream card) with blue water, foam bubbles on top and feet.
  tub: fit("tub", [
    "...gg...g...",
    "..gggggggg..",
    "dqqqqqqqqqqd",
    "gggggggggggg",
    "gggggggggggg",
    ".gggggggggg.",
    "..dddddddd..",
    "..d......d..",
    "..dd....dd..",
  ]),
  // Keyword picture for A: red apple, brown stem, green leaf.
  kw_apple: fit("kw_apple", [
    "......n.ll..",
    "......nlll..",
    "..rrrr.rrrr.",
    ".rwwrrrrrrr.",
    ".rwrrrrrrrr.",
    ".rrrrrrrrrr.",
    ".rrrrrrrrrR.",
    "..rrrrrrrR..",
    "...rrrrrR...",
    "....RRRR....",
  ]),
  // Keyword picture for O: purple octopus with big eyes and curling tentacles.
  kw_octopus: fit("kw_octopus", [
    "...жжжжжж...",
    "..жжжжжжжж..",
    ".жжжжжжжжжж.",
    ".жжwkжжwkжж.",
    ".жжwkжжwkжж.",
    ".жжжжжжжжжж.",
    ".зжжжжжжжжз.",
    "жж.жж.жж.жж.",
    "ж..жж..жж..ж",
  ]),
  // Keyword picture for U: green arrow pointing up.
  kw_up: fit("kw_up", [
    ".....ee.....",
    "....eeee....",
    "...eeeeee...",
    "..eeeeeeee..",
    ".eeeeeeeeee.",
    "....eeEE....",
    "....eeEE....",
    "....eeEE....",
    "....eeEE....",
    "....eeEE....",
    "....eeEE....",
  ]),
};
