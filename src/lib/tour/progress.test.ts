import { describe, expect, it } from "vitest";
import {
  activeStep,
  advance,
  arrive,
  parseIntros,
  parseMain,
  receive,
  restart,
  skip,
  START,
  type Progress,
} from "./progress";
import { introSteps, stepById, STEPS, viewOf } from "./steps";

const at = (main: Progress["main"], intros: Progress["intros"] = {}): Progress => ({ main, intros });

describe("the steps", () => {
  it("each have a target and one short sentence, and a way on", () => {
    for (const step of STEPS) {
      expect(step.targets.length, step.id).toBeGreaterThan(0);
      expect(step.text, step.id).toMatch(/^[^.!?]+[.!?]$/);
      expect(step.text.length, step.id).toBeLessThanOrEqual(80);
      expect(Boolean(step.next || step.on || step.until), step.id).toBe(true);
    }
  });

  it("have unique ids, and a step that goes back goes to an earlier one", () => {
    const ids = STEPS.map((step) => step.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const step of STEPS.filter((candidate) => candidate.back)) {
      expect(ids.indexOf(step.back!.to)).toBeLessThan(ids.indexOf(step.id));
    }
  });

  it("show Handla's intro on Handla and Laga's on Laga", () => {
    expect(introSteps("handla").map((step) => step.id)).toEqual(["mark", "multibuy", "all"]);
    expect(introSteps("laga").map((step) => step.id)).toEqual(["cook"]);
    for (const step of STEPS.filter((candidate) => candidate.intro)) expect(step.view).toBe(step.intro);
  });

  it("leave the shopping list untinted while it is marked, and keep the last bubble off the rows", () => {
    for (const step of introSteps("handla")) expect(step.tint, step.id).toBe(false);
    expect(stepById("all")).toMatchObject({ side: "above", sideOnly: true });
    expect(stepById("cost")?.tint).toBeUndefined();
  });

  it("say which side a bubble keeps to", () => {
    for (const step of STEPS.filter((candidate) => candidate.sideOnly)) expect(step.side, step.id).toBeDefined();
  });
});

describe("viewOf", () => {
  it("names the views by their path, with or without the slash", () => {
    expect(viewOf("/")).toBe("start");
    expect(viewOf("/matlador")).toBe("matlador");
    expect(viewOf("/matlador/vecka/")).toBe("vecka");
    expect(viewOf("/matlador/handla")).toBe("handla");
    expect(viewOf("/matlador/recept/")).toBeNull();
  });
});

describe("activeStep", () => {
  it("starts on the landing with the store search", () => {
    expect(activeStep(START, "start")).toMatchObject({ step: { id: "store" }, track: "main", last: false });
  });

  it("shows the main tour's step only on its own view", () => {
    expect(activeStep(at("fill"), "vecka")?.step.id).toBe("fill");
    expect(activeStep(at("fill"), "matlador")).toBeNull();
  });

  it("shows Handla's intro on a first visit, also after the tour was skipped", () => {
    expect(activeStep(at("skipped"), "handla")).toMatchObject({ step: { id: "mark" }, track: "handla" });
    expect(activeStep(at("skipped"), "laga")).toMatchObject({ step: { id: "cook" }, track: "laga", last: true });
    expect(activeStep(at("skipped", { handla: "done" }), "handla")).toBeNull();
  });

  it("shows Handla's intro when the tour is waiting elsewhere", () => {
    expect(activeStep(at("portions"), "handla")?.track).toBe("handla");
  });

  it("goes on with an intro where it stopped, and marks its last step", () => {
    expect(activeStep(at("done", { handla: "multibuy" }), "handla")).toMatchObject({
      step: { id: "multibuy" },
      last: false,
    });
    expect(activeStep(at("done", { handla: "all" }), "handla")).toMatchObject({ step: { id: "all" }, last: true });
  });

  it("marks the main tour's last step", () => {
    expect(activeStep(at("cook"), "laga")).toMatchObject({ track: "main", last: true });
    expect(activeStep(at("multibuy"), "handla")).toMatchObject({ track: "main", last: false });
  });

  it("shows nothing once everything is done", () => {
    const done = at("done", { handla: "done", laga: "done" });
    for (const view of ["start", "matlador", "vecka", "handla", "laga", "klart"] as const) {
      expect(activeStep(done, view)).toBeNull();
    }
  });
});

describe("advance", () => {
  it("goes through the whole tour step by step, and closes the intros on the way", () => {
    let progress = START;
    const seen: string[] = [];
    while (progress.main !== "done") {
      seen.push(progress.main);
      progress = advance(progress, "main");
    }
    expect(seen).toEqual(STEPS.map((step) => step.id));
    expect(progress.intros).toEqual({ handla: "done", laga: "done" });
  });

  it("closes Handla's intro once the tour has gone through its steps", () => {
    expect(advance(at("all"), "main")).toEqual(at("cost", { handla: "done" }));
    expect(advance(at("multibuy"), "main")).toEqual(at("all"));
    expect(advance(at("mark"), "main")).toEqual(at("multibuy"));
  });

  it("leaves out the steps of an intro the visitor has done", () => {
    expect(advance(at("shop", { handla: "done" }), "main").main).toBe("cost");
    expect(advance(at("cook-link", { laga: "done" }), "main").main).toBe("done");
  });

  it("moves an intro on, and ends it after its last step", () => {
    expect(advance(at("skipped"), "handla")).toEqual(at("skipped", { handla: "multibuy" }));
    expect(advance(at("skipped", { handla: "multibuy" }), "handla")).toEqual(at("skipped", { handla: "all" }));
    expect(advance(at("skipped", { handla: "all" }), "handla")).toEqual(at("skipped", { handla: "done" }));
    expect(advance(at("skipped"), "laga")).toEqual(at("skipped", { laga: "done" }));
  });
});

describe("skip", () => {
  it("ends the main tour for good", () => {
    expect(skip(at("portions"), "main")).toEqual(at("skipped"));
    expect(skip(at("done"), "main")).toEqual(at("done"));
  });

  it("closes the intro of the step it was skipped on, so it doesn't start over at once", () => {
    expect(skip(at("multibuy"), "main")).toEqual(at("skipped", { handla: "done" }));
  });

  it("ends only the intro when it is skipped there", () => {
    expect(skip(at("fill"), "handla")).toEqual(at("fill", { handla: "done" }));
  });
});

describe("arrive", () => {
  it("completes a step that waits for the view", () => {
    expect(arrive(START, "matlador").main).toBe("lunchboxes");
    expect(arrive(at("week"), "vecka").main).toBe("fill");
    expect(arrive(at("shop"), "handla").main).toBe("mark");
    expect(arrive(at("cost"), "klart").main).toBe("cook-link");
    expect(arrive(at("cook-link"), "laga").main).toBe("cook");
  });

  it("leaves every other step alone", () => {
    expect(arrive(at("lunchboxes"), "handla")).toEqual(at("lunchboxes"));
    expect(arrive(START, "start")).toEqual(START);
    expect(arrive(at("skipped"), "matlador")).toEqual(at("skipped"));
  });
});

describe("receive", () => {
  it("completes the step that waits for what the visitor did", () => {
    expect(receive(at("lunchboxes"), "recipe-opened").main).toBe("portions");
    expect(receive(at("add"), "added").main).toBe("week");
    expect(receive(at("mark"), "home").main).toBe("multibuy");
    expect(receive(at("mark"), "cart").main).toBe("multibuy");
  });

  it("goes back to the recipes when the drawer closes before the recipe is added", () => {
    expect(receive(at("portions"), "recipe-closed").main).toBe("lunchboxes");
    expect(receive(at("add"), "recipe-closed").main).toBe("lunchboxes");
    expect(receive(at("week"), "recipe-closed").main).toBe("week");
  });

  it("ignores what no step waits for", () => {
    expect(receive(at("portions"), "added")).toEqual(at("portions"));
    expect(receive(at("done", { handla: "done" }), "cart")).toEqual(at("done", { handla: "done" }));
  });

  it("goes on to what it cost once every row is marked, from any of Handla's steps", () => {
    expect(receive(at("all"), "all-done")).toEqual(at("cost", { handla: "done" }));
    // A list done before the tour got there (one row, or marked earlier) skips the steps about marking it.
    expect(receive(at("mark"), "all-done")).toEqual(at("cost", { handla: "done" }));
    expect(receive(at("multibuy"), "all-done")).toEqual(at("cost", { handla: "done" }));
    expect(receive(at("cost", { handla: "done" }), "all-done")).toEqual(at("cost", { handla: "done" }));
  });

  it("never catches up across views", () => {
    // The main tour stays on the week; Handla's intro is done, so the tour leaves its steps out later.
    expect(receive(at("shop"), "all-done")).toEqual(at("shop", { handla: "done" }));
    expect(receive(at("shop", { handla: "done" }), "all-done")).toEqual(at("shop", { handla: "done" }));
  });

  it("ends Handla's intro once every row is marked", () => {
    expect(receive(at("skipped", { handla: "all" }), "all-done")).toEqual(at("skipped", { handla: "done" }));
    expect(receive(at("skipped"), "all-done")).toEqual(at("skipped", { handla: "done" }));
  });

  it("moves an intro on when the main tour doesn't wait for it", () => {
    expect(receive(at("skipped"), "home")).toEqual(at("skipped", { handla: "multibuy" }));
    expect(receive(at("fill", { handla: "mark" }), "cart")).toEqual(at("fill", { handla: "multibuy" }));
  });
});

describe("restart", () => {
  it("starts the whole tour over, intros too", () => {
    expect(restart()).toEqual(START);
  });
});

describe("parsing what is stored", () => {
  it("reads the main tour's step, done or skipped, and starts over on anything else", () => {
    expect(parseMain("fill")).toBe("fill");
    expect(parseMain("done")).toBe("done");
    expect(parseMain("skipped")).toBe("skipped");
    expect(parseMain(null)).toBe("store");
    expect(parseMain("a-step-from-the-future")).toBe("store");
  });

  it("reads the intros, and drops what doesn't belong", () => {
    expect(parseIntros('{"handla":"multibuy","laga":"done"}')).toEqual({ handla: "multibuy", laga: "done" });
    expect(parseIntros('{"handla":"cook","veckan":"done","laga":3}')).toEqual({});
    expect(parseIntros("not json")).toEqual({});
    expect(parseIntros("[]")).toEqual({});
    expect(parseIntros(null)).toEqual({});
  });

  it("goes on from the step that took over a merged one (Hemma and I korgen are one step now)", () => {
    expect(parseMain("home")).toBe("mark");
    expect(parseMain("cart")).toBe("mark");
    expect(parseIntros('{"handla":"cart"}')).toEqual({ handla: "mark" });
  });
});
