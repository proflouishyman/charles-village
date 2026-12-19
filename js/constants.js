// UI-level constants shared by screens.
export const ORES_ROW = ["coal", "iron", "gold", "diamond"];
export const GEMS_ROW = ["copper", "amethyst", "prismarine", "quartz", "glowstone", "obsidian"]; // mirrors rules.js GEMS
export const ALL_INVENTORY = ["coal", "iron", "gold", "diamond", "wood", "stone", "emerald", ...GEMS_ROW];

// Session sequences. `case` / `lockCase` are runStage opts (lettercase.js): the starting case of the stage, and whether
// the live case switch is hidden. `label` is shown on interludes.
// The small-caps adventure is "Start today's adventure" and never includes lowercase: every step is locked to small caps.
export const SMALLCAPS_ADVENTURE = [
  { stage: "blocks", case: "smallcaps", lockCase: true, label: "Word Blocks" },
  { stage: "story", case: "smallcaps", lockCase: true, pick: true, label: "Story (small caps)" },
  { stage: "build", case: "smallcaps", lockCase: true, label: "Build" },
];
// The separate lowercase track (only when settings.lowercase_track is "on"). Easy to change later.
// Bridge Match and Letter Mine left it on 2026-12-14 (Dad: Charles knows his mirror letters); they are Old Games now.
export const LOWERCASE_TRACK = [
  { stage: "story", case: "mixed", pick: true, label: "Swap-in story" },
  { stage: "build", label: "Build" },
];

/** settings.lowercase_track; a progress file without it reads as "off". */
export function lowercaseOn(progress) {
  return progress.settings.lowercase_track === "on";
}

// Crafting Table (docs/design.md "Crafting Table"). Not part of the adventure sequences: Home tile only.
export const CRAFT_WORDS_PER_ROUND = 5;
// Extra (wrong) letter blocks in the tray, one entry per Crafting Table level (index = level - 1): the tray grows from
// 2 to 7 extras as the level rises. The longest shipped word is 7 letters, so the biggest tray is 14 blocks (two rows).
export const CRAFT_DISTRACTORS_BY_LEVEL = [2, 3, 4, 5, 6, 7];
/** The distractor count for a Crafting Table level (the level in force: Dad's override, else derived); throws outside 1..6. */
export function craftDistractors(level) {
  if (!Number.isInteger(level) || level < 1 || level > CRAFT_DISTRACTORS_BY_LEVEL.length) {
    throw new Error(`craftDistractors: no distractor count for level ${JSON.stringify(level)} (table has levels 1 to ${CRAFT_DISTRACTORS_BY_LEVEL.length})`);
  }
  return CRAFT_DISTRACTORS_BY_LEVEL[level - 1];
}
