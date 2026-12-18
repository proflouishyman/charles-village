// App shell: boot, home screen, stage launching, the adventure sequence, and the Dad-only clock.
import { loadProgress, store, clockElapsed, togglePause, ensureSession, endSession, saveProgress, commitUntilSaved, loadVillageRates } from "./store.js";
import { celebrateLevelUp, celebrationWaiting } from "./surprise.js";
import { mcStatusNode } from "./mcstatus.js";
import { STATIC } from "./runmode.js";
import { sendToDadButton, sendToDadPrompt } from "./senddad.js";
import { loadCues, loadWords, loadSwapOrder } from "./data.js";
import { loadLevels } from "./levels.js";
import { installTextures, showFatal, h, inventoryRow, applyFont, dadNote } from "./ui.js";
import { soundToggleButton } from "./soundui.js";
import { setSoundReporter } from "./sounds.js";
import { interlude, setSettingsOpener } from "./layout.js";
import { showSettings, fontToggleButton } from "./screens/settings.js";
import { spriteElement } from "./sprites.js";
import { configureTextures, getArtMode, setArtMode, artToTextureMode } from "./mctextures.js";
import { ensureFundations } from "./fundgame.js";
import { nextActiveLetters } from "./rules.js";
import { formatClock } from "./util.js";
import { ALL_INVENTORY, SMALLCAPS_ADVENTURE, LOWERCASE_TRACK, lowercaseOn } from "./constants.js";

const SUGGEST_AT_SECONDS = 600; // gentle "Great mining today!" nudge; Dad can keep going

const root = document.getElementById("app");
const app = { root, store, cues: null, words: null, swapOrder: null, levels: null, settingsPending: false };

// The stage gear leaves the stage (the usual quit path ends in home()); home() then shows Settings instead.
setSettingsOpener(() => { app.settingsPending = true; });

const STAGES = {
  mine: { label: "Letter Mine", icon: "coal", module: () => import("./screens/mine.js") },
  match: { label: "Bridge Match", icon: "bed", module: () => import("./screens/match.js") },
  blocks: { label: "Word Blocks", icon: "wood", module: () => import("./screens/blocks.js") },
  story: { label: "Story", icon: "chest", module: () => import("./screens/story.js") },
  build: { label: "Build", icon: "door", module: () => import("./screens/build.js") },
  village: { label: "Charles Village", icon: "village_bell", module: () => import("./screens/village.js"), noSession: true },
  treasure: { label: "Treasure Pile", icon: "chest", module: () => import("./screens/treasure.js"), noSession: true },
  craft: { label: "Crafting Table", icon: "pickaxe", module: () => import("./screens/craft.js") },
  mirror: { label: "Mirror Letters", icon: "bed", module: () => import("./screens/mirror.js") },
  math: { label: "Minecart Math", icon: "minecart", module: () => import("./screens/math.js") },
  place: { label: "Hidden Zeros", icon: "sign", module: () => import("./screens/place.js") },
  magice: { label: "Magic E", icon: "wand_star", module: () => import("./screens/magice.js") },
  blend: { label: "Blend Builder", icon: "crab", module: () => import("./screens/blend.js") },
  vowels: { label: "Vowel Swap", icon: "kw_apple", module: () => import("./screens/vowels.js") },
  // Fundations path (docs/fundations.md). `quest` is the hub (Home tile "Mob Battle"; browsing it opens no session); the four
  // games are launched only from the hub through app.runGame with {unit, world} and are not Home tiles.
  quest: { label: "Mob Battle", icon: "diamond_sword", module: () => import("./screens/quest.js"), noSession: true },
  battle: { label: "Word Duel", icon: "pickaxe", module: () => import("./screens/battle.js") },
  ambush: { label: "Trick Word Ambush", icon: "bow", module: () => import("./screens/ambush.js") },
  forge: { label: "Sword Forge", icon: "diamond_sword", module: () => import("./screens/forge.js") },
  boss: { label: "Unit Boss", icon: "totem", module: () => import("./screens/boss.js") },
  sounds: { label: "Witch's Sound Potions", icon: "flask", module: () => import("./screens/sounds.js") },
};
// Home-screen button order only. Build is no longer a tile (Village replaces it); its screen stays in the adventure.
// "old" is not a stage: it is the Old Games tile, which opens oldGames() (retired games, still playable).
const ORDER = ["blocks", "story", "math", "place", "magice", "blend", "vowels", "craft", "village", "treasure", "quest", "old"];
// Games Charles has outgrown (Dad, 2026-12-12: "he gets them now"): the three mirror-letter games. Off Home, behind the
// Old Games tile; nothing else changes (events, levels, stats, the dashboard and the lowercase track keep them).
const OLD_GAMES = ["mirror", "match", "mine"];
const OLD_TILE = { label: "Old Games", icon: "barrel" };

function fatal(title, err) {
  showFatal(title, err instanceof Error ? `${err.message}\n\n${err.stack ?? ""}` : String(err));
}
window.addEventListener("error", (e) => fatal("Something broke", e.error ?? e.message));
window.addEventListener("unhandledrejection", (e) => fatal("Something broke", e.reason));

// --- Dad-only session clock ---------------------------------------------------
let suggested = false;
const clockEl = document.getElementById("clock");
clockEl.title = "Tap to pause";
/** Paint the clock: frozen time plus a pause marker while paused. */
function paintClock() {
  const paused = store.pausedAt !== null;
  clockEl.textContent = formatClock(clockElapsed() / 1000) + (paused ? " \u23F8" : "");
  clockEl.title = paused ? "Tap to start" : "Tap to pause";
  clockEl.classList.toggle("paused", paused);
}
clockEl.addEventListener("click", () => { togglePause(); paintClock(); });
setInterval(() => {
  const clock = clockEl;
  if (!store.sessionStartMs) {
    clock.textContent = "";
    suggested = false;
    return;
  }
  paintClock();
  // The suggestion never advances while paused (elapsed is frozen, so it cannot cross the threshold).
  const secs = clockElapsed() / 1000;
  if (secs >= SUGGEST_AT_SECONDS && !suggested) {
    suggested = true;
    const toast = document.getElementById("toast");
    toast.replaceChildren("Great mining today! A good place to stop. ", h("button", { class: "btn small", text: "Keep going", onclick: () => toast.replaceChildren() }));
  }
}, 1000);

// --- Starting things ------------------------------------------------------------
/** Begin the session (if needed). The letter-introduction rule runs only while the lowercase track is on. */
async function begin() {
  await ensureSession();
  if (!lowercaseOn(store.progress)) return;
  const { active, added } = nextActiveLetters(store.progress.active_letters, store.progress.letter_stats);
  if (added.length) {
    await saveProgress((p) => { p.active_letters = active; });
    app.note = `New letters added: ${added.join(", ")}`;
  }
}

/**
 * Run one stage. opts = {case, lockCase, pick, unit, world}: `case` overrides the screen's starting case ("smallcaps" | "lowercase" |
 * "mixed"), `lockCase` hides the live case switch. Screens outside the case layer (build, village, mirror...) ignore them.
 * `unit` / `world` are the Fundations game params (docs/fundations.md "Screen API"); every other screen ignores them.
 */
async function runStage(name, opts = {}) {
  const o = { case: opts.case, lockCase: opts.lockCase ?? false, pick: opts.pick, unit: opts.unit, world: opts.world };
  const mod = await STAGES[name].module();
  return mod.run(app, o);
}

/**
 * Launch a Fundations game from the quest hub (app.runGame): load the data, open the session, run the screen with
 * {unit, world} and return its result ("done" | "quit"), or "fatal" after showing the error loudly. Unlike launch() it does
 * not go home: the hub redraws itself.
 */
app.runGame = async (name, params) => {
  try {
    await ensureFundations(app);
    await begin();
    return await runStage(name, params);
  } catch (e) {
    fatal(`${STAGES[name].label} failed`, e);
    return "fatal";
  }
};

/** Run one stage, then return home. Errors are shown loudly. */
async function launch(name, opts) {
  try {
    // Village and Treasure Pile are not reading practice: browsing them must not open a session.
    if (!STAGES[name].noSession) await begin();
    // Standalone Story button = story picker in the screen's starting case (Dad's setting); the lowercase track has its own buttons.
    await runStage(name, opts ?? (name === "story" ? { pick: true } : undefined));
  } catch (e) {
    fatal(`${STAGES[name].label} failed`, e);
    return;
  }
  home();
}

/** Run a sequence of stages with interludes between them, then close the session. */
async function runSequence(steps, adventure) {
  try {
    await begin();
    for (let i = 0; i < steps.length; i++) {
      const r = await runStage(steps[i].stage, steps[i]);
      if (r === "quit") return home();
      await celebrateLevelUp(root); // a level reached during the stage, shown at this calm moment
      const nxt = steps[i + 1];
      if (nxt) {
        await interlude(root, { title: "Nice work!", body: `Next: ${nxt.label}`, buttonText: "Let's go!", sprite: STAGES[steps[i].stage].icon });
      }
    }
    // Finishing the whole sequence earns the server's "adventure_done" surprise (once per session and adventure).
    await commitUntilSaved({ type: "adventure_done", adventure }, null);
    await celebrateLevelUp(root);
    await interlude(root, { title: "Great mining today!", body: "See you next time, miners!", buttonText: "Finish", sprite: "diamond" });
    await endSession();
    // Website copy: adventure_done and session_end are both made now, so one prompt offers the export for both.
    if (STATIC) await sendToDadPrompt(root);
  } catch (e) {
    fatal("The adventure failed", e);
    return;
  }
  home();
}

// --- Old Games ----------------------------------------------------------------------
/** The Old Games screen: one tile per retired game (OLD_GAMES), launched like a Home tile, plus a Home button. */
function oldGames() {
  root.replaceChildren(h("div", { class: "home old-games" },
    h("h1", { kid: OLD_TILE.label }),
    h("div", { class: "stage-row tiles" }, OLD_GAMES.map((k) =>
      h("button", { class: "btn stage-btn", onclick: () => launch(k) }, spriteElement(STAGES[k].icon, 4), h("span", { kid: STAGES[k].label })))),
    h("button", { class: "btn big", kid: "Home", onclick: home })));
}

// --- Home -------------------------------------------------------------------------
function home() {
  if (app.settingsPending) {
    app.settingsPending = false;
    return showSettings(app, { onClose: home });
  }
  if (celebrationWaiting()) return celebrateLevelUp(root).then(home, (e) => fatal("Level-up screen failed", e));
  const p = store.progress;
  const lowercase = lowercaseOn(p);
  // Every tile is open: Letter Mine and Bridge Match no longer wait for the lowercase track (they show their own "Not yet" when nothing is drillable).
  const stageButtons = ORDER.map((k) => (k === "old"
    ? h("button", { class: "btn stage-btn old-games-btn", onclick: oldGames }, spriteElement(OLD_TILE.icon, 4), h("span", { kid: OLD_TILE.label }))
    : h("button", { class: "btn stage-btn", onclick: () => launch(k) }, spriteElement(STAGES[k].icon, 4), h("span", { kid: STAGES[k].label }))));
  root.replaceChildren(h("div", { class: "home" },
    h("div", { class: "hero" },
      spriteElement("charles", 8), h("h1", { kid: "Charles's Mining Adventure" }), spriteElement("pig", 8, { p: "y", P: "Y" })),
    h("button", { class: "btn huge", kid: "Start today's adventure", onclick: () => runSequence(SMALLCAPS_ADVENTURE, "smallcaps") }),
    lowercase ? h("div", { class: "stage-row" },
      h("button", { class: "btn big", kid: "Lowercase track", onclick: () => runSequence(LOWERCASE_TRACK, "lowercase") }),
      h("button", { class: "btn big", kid: "Plain lowercase story", onclick: () => launch("story", { case: "lowercase" }) })) : null,
    h("div", { class: "stage-row tiles" }, stageButtons),
    inventoryRow(p.inventory, ALL_INVENTORY),
    STATIC ? sendToDadButton(home) : null,
    h("div", { class: "dad-corner" },
      h("span", { class: "dad-corner-label", text: "Dad" }),
      h("span", { text: `Letters: ${p.active_letters.join(" ")}` }),
      app.note ? h("span", { text: app.note }) : null,
      mcStatusNode(),
      STATIC ? null : h("a", { class: "btn small", href: "dashboard.html", text: "Dashboard" }),
      fontToggleButton(home),
      soundToggleButton(),
      h("button", { class: "btn small settings-gear", text: "⚙ Settings", onclick: () => showSettings(app, { onClose: home }) }),
      // Always shown so Dad can find it; greyed out when no session is open (a finished adventure already ended it,
      // and on Dad's Mac that session_end already triggered the website update).
      store.sessionId ? h("button", { class: "btn small", text: "Finish session", onclick: async () => {
        await endSession();
        if (STATIC) {
          try { await sendToDadPrompt(root); } catch (e) { fatal("Send to Dad failed", e); return; }
        }
        home();
      } }) : h("button", { class: "btn small", text: "No session open", disabled: true,
        title: "Nothing to finish: the last session already ended" }))));
}

async function boot() {
  installTextures();
  // Canvas text (scene speech bubbles) can only use a web font that has already loaded, and unicode-range fonts load
  // lazily, so fetch the barred capital I (SerifI) up front. A failure here is loud like any other boot failure.
  try {
    await Promise.all([document.fonts.load('400 24px SerifI', "I"), document.fonts.load('700 24px SerifI', "I")]);
  } catch (e) {
    fatal("Could not load the capital-I font", e);
    return;
  }
  setSoundReporter(dadNote); // "sound could not start" goes to Dad, once; never to Charles
  try {
    await loadProgress();
    app.cues = await loadCues();
    app.words = await loadWords();
    app.swapOrder = await loadSwapOrder();
    app.levels = await loadLevels();
    await loadVillageRates();
    // Art mode (Dad's setting). "real" with missing/incomplete textures fails loudly here (never a silent hand-drawn
    // fallback); /?art=hand resets the saved mode so the game can still be opened.
    if (new URLSearchParams(location.search).get("art") === "hand") setArtMode("hand");
    await configureTextures(artToTextureMode(getArtMode()));
  } catch (e) {
    fatal("Could not start", e);
    return;
  }
  applyFont(store.progress.settings.font);
  home();
}

boot();
