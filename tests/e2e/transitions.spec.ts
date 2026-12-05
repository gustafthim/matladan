import { expect, test, type Page } from "@playwright/test";
import { pickStore, tab, transitionsDone } from "./helpers";

// Two views are never visible at once (CLAUDE.md, Views and transitions). Every navigation between views is
// stepped through in frames of 1/60 s, with the transition's animations held at each frame, and at every frame the
// leaving view's layers may show at most a trace while the arriving view's show more than one.
//
// The layers are found by name: the elements named before the update are the old view's, those named after it the
// new view's (the root and the tab bar are not views). WebKit once ran the old view's animation on a layer that held
// no picture, and the old view stayed whole on top of the new one; its layer, read by name, still said opacity 1.
// The values are computed styles, not pixels: headless WebKit on Windows draws few frames, and its screenshots of a
// transition show the new view as the page, not as its layer.

const TRACE = 0.15;
const FRAME = 1000 / 60;

const wok = {
  id: "r1",
  title: "Kycklingwok",
  url: "https://example.test/recept/1",
  source: "Exempelköket",
  description: null,
  servings: "4 portioner",
  minutes: { prep: null, cook: null, total: 26 },
  rating: null,
  categories: ["Middag"],
  diets: [],
  matchedIngredients: ["kycklingfilé"],
  missingIngredients: [],
  ingredients: [{ text: "400 g kycklingfilé", group: null, note: null, optional: false, onSale: ["kycklingfilé"] }],
  steps: [{ text: "Woka allt i fem minuter.", group: null }],
  notes: [],
};

interface Frame {
  at: number;
  old: number;
  new: number;
  /** The old view's layers that still show, by name. */
  showing: string[];
}

interface Sweep {
  types: string[];
  oldLayers: string[];
  newLayers: string[];
  frames: Frame[];
}

/** Holds the next view transition when it is ready, and reads its views' opacity frame by frame. */
async function armSweep(page: Page): Promise<void> {
  await page.evaluate(
    ({ frame, trace }) => {
      const slot = window as unknown as { __sweep: Promise<unknown> };
      const original = document.startViewTransition.bind(document);
      const named = () =>
        [...document.querySelectorAll<HTMLElement>("*")]
          .map((element) => getComputedStyle(element).viewTransitionName)
          .filter((name) => name && name !== "none" && name !== "root" && name !== "tab-bar");
      slot.__sweep = new Promise((resolve) => {
        document.startViewTransition = ((arg: ViewTransitionUpdateCallback | StartViewTransitionOptions) => {
          document.startViewTransition = original;
          const options = typeof arg === "function" ? { update: arg } : arg;
          let oldLayers: string[] = [];
          let newLayers: string[] = [];
          const transition = original({
            ...options,
            update: async () => {
              oldLayers = named();
              await options.update?.();
              newLayers = named();
            },
          });
          void transition.ready.then(() => {
            const animations = document
              .getAnimations()
              .filter((animation) => (animation.effect as KeyframeEffect | null)?.pseudoElement?.startsWith("::view-transition"));
            animations.forEach((animation) => animation.pause());
            const end = Math.max(0, ...animations.map((animation) => Number(animation.effect!.getComputedTiming().endTime)));
            const opacity = (pseudo: string) => Number(getComputedStyle(document.documentElement, pseudo).opacity);
            const frames = [];
            for (let at = 0; at <= end + frame; at += frame) {
              for (const animation of animations) animation.currentTime = Math.min(at, end);
              const old = oldLayers.map((name) => [name, opacity(`::view-transition-old(${name})`)] as const);
              frames.push({
                at: Math.round(at),
                old: Math.max(0, ...old.map(([, value]) => value)),
                new: Math.max(0, ...newLayers.map((name) => opacity(`::view-transition-new(${name})`))),
                showing: old.filter(([, value]) => value > trace).map(([name]) => name),
              });
            }
            animations.forEach((animation) => animation.finish());
            resolve({ types: [...(options.types ?? [])], oldLayers, newLayers, frames });
          });
          return transition;
        }) as typeof document.startViewTransition;
      });
    },
    { frame: FRAME, trace: TRACE },
  );
}

async function sweep(page: Page): Promise<Sweep> {
  const result = (await page.evaluate(() => (window as unknown as { __sweep: Promise<unknown> }).__sweep)) as Sweep;
  await transitionsDone(page);
  return result;
}

/** At no frame do both views show more than a trace. */
function expectOneViewAtATime({ types, oldLayers, newLayers, frames }: Sweep) {
  expect(oldLayers.length, `${types}: the old view has a layer`).toBeGreaterThan(0);
  expect(newLayers.length, `${types}: the new view has a layer`).toBeGreaterThan(0);
  const overlapping = frames.filter((frame) => frame.new > TRACE && frame.old > TRACE);
  expect(overlapping, `${types}: frames where both views show`).toEqual([]);
  // And the new view does arrive.
  expect(frames.at(-1)!.new).toBe(1);
}

async function chooseStore(page: Page) {
  await page.route("https://api.e2e.test/recipes**", (route) => route.fulfill({ json: { recipes: [wok] } }));
  await page.goto("./");
  await expect(page.getByRole("heading", { level: 1, name: "matlådan" })).toBeVisible();
  await transitionsDone(page);
  await armSweep(page);
  await pickStore(page, "willys", /Willys Exempelcentrum/);
  await expect(page.getByRole("heading", { level: 1, name: "Veckans matlådor" })).toBeVisible();
  return sweep(page);
}

async function viaTab(page: Page, label: string, heading: string) {
  await armSweep(page);
  await tab(page, label).click();
  await expect(page.getByRole("heading", { level: 1, name: heading, exact: true })).toBeVisible();
  return sweep(page);
}

test("framåt: startsidan går helt innan Veckans matlådor syns", async ({ page }) => {
  const forward = await chooseStore(page);
  expect(forward.types).toEqual(["nav-forward"]);
  expectOneViewAtATime(forward);
});

test("flikbyte åt båda hållen: en flik går helt innan nästa syns", async ({ page }) => {
  await chooseStore(page);
  const next = await viaTab(page, "Laga", "Laga");
  expect(next.types).toEqual(["nav-tab-next"]);
  expectOneViewAtATime(next);
  const prev = await viaTab(page, "Veckan", "Planera veckan");
  expect(prev.types).toEqual(["nav-tab-prev"]);
  expectOneViewAtATime(prev);
});

test("tillbaka: Veckan går helt innan Veckans matlådor syns", async ({ page }) => {
  await chooseStore(page);
  await viaTab(page, "Veckan", "Planera veckan");
  // Veckan's empty basket leads back out to the lunchboxes.
  await armSweep(page);
  await page.getByRole("link", { name: "Välj matlådor" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Veckans matlådor" })).toBeVisible();
  const back = await sweep(page);
  expect(back.types).toEqual(["nav-back"]);
  expectOneViewAtATime(back);
});

test("med minskad rörelse byts vyerna utan att något rör sig, och den nya tonar in", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const forward = await chooseStore(page);
  expectOneViewAtATime(forward);
  // The old view is gone from the first frame.
  expect(forward.frames[0].old).toBe(0);
  expectOneViewAtATime(await viaTab(page, "Laga", "Laga"));
});
