import { describe, expect, it } from "vitest";
import { activeStep, advance, arrive, parseMain, receive, restart, skip, START, type Progress } from "./progress";
import { pathOf, stepById, STEPS, viewOf } from "./steps";

const at = (main: Progress["main"]): Progress => ({ main });

describe("the steps", () => {
  it("are the owner's eleven, in order (Veckan's three and Klart's rating as sub-steps)", () => {
    expect(STEPS.map((step) => step.id)).toEqual([
      "store",
      "own",
      "lunchboxes",
      "add",
      "week",
      "plan",
      "place",
      "fill-week",
      "shop",
      "mark",
      "cost",
      "rating",
      "cook-link",
      "cook",
    ]);
  });

  it("say what they say", () => {
    expect(STEPS.map((step) => step.text)).toEqual([
      "Sök på din butik.",
      "Har du egna fynd? Byt här.",
      "Tryck på en av maträtterna du vill laga!",
      "Lägg i varukorgen.",
      "Tryck här och se veckan.",
      "Här planerar du veckan, om du vill. Du behöver inte fylla alla dagar.",
      "Dra en matlåda till en dag, eller tryck på den och sen på dagen.",
      "Tryck Fyll veckan så läggs resten ut.",
      "Tryck Handla när du ska handla.",
      "Har du den hemma, eller lägger du den i korgen?",
      "Tryck här och se vad veckan kostade.",
      "Berätta gärna hur det gick, eller hoppa över.",
      "Tryck Laga mat när du ska laga matlådorna.",
      "Här hittar du recepten. Ta bort kortet när du är klar.",
    ]);
    expect(stepById("lunchboxes")?.side).toBe("above");
  });

  it("each have a target, and the ones with nothing to do wait for Nästa alone", () => {
    for (const step of STEPS) {
      expect(step.targets.length, step.id).toBeGreaterThan(0);
    }
    expect(STEPS.filter((step) => !step.on && !step.until).map((step) => step.id)).toEqual([
      "own",
      "plan",
      "fill-week",
      "cook",
    ]);
  });

  it("dim the rest around the first recipe and Veckan's parts as a spotlight, and leave the days to drop on untinted", () => {
    expect(STEPS.filter((step) => step.tint === "dim").map((step) => step.id)).toEqual([
      "lunchboxes",
      "plan",
      "fill-week",
    ]);
    expect(stepById("place")?.tint).toBe(false);
    expect(stepById("rating")?.tint).toBe(false);
  });

  it("skip Fyll veckan and the rating when the view has no place for them", () => {
    expect(stepById("fill-week")?.skipWithout).toBe("calendar");
    expect(stepById("rating")?.skipWithout).toBe("boxes");
  });

  it("have unique ids, and a step that goes back goes to an earlier one", () => {
    const ids = STEPS.map((step) => step.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const step of STEPS.filter((candidate) => candidate.back)) {
      expect(ids.indexOf(step.back!.to)).toBeLessThan(ids.indexOf(step.id));
    }
  });
});

describe("pathOf", () => {
  it("is the way back from viewOf for every view", () => {
    for (const view of ["start", "matlador", "vecka", "handla", "laga", "klart"] as const) {
      expect(viewOf(pathOf(view))).toBe(view);
    }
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
    expect(activeStep(START, "start")).toMatchObject({ step: { id: "store" }, last: false });
  });

  it("shows the step only on its own view", () => {
    expect(activeStep(at("plan"), "vecka")?.step.id).toBe("plan");
    expect(activeStep(at("plan"), "matlador")).toBeNull();
  });

  it("shows nothing on Handla or Laga out of turn: their first-visit intros are gone", () => {
    expect(activeStep(at("skipped"), "handla")).toBeNull();
    expect(activeStep(at("skipped"), "laga")).toBeNull();
    expect(activeStep(at("plan"), "handla")).toBeNull();
  });

  it("marks the last step", () => {
    expect(activeStep(at("cook"), "laga")).toMatchObject({ last: true });
    expect(activeStep(at("mark"), "handla")).toMatchObject({ last: false });
  });

  it("shows nothing once the tour is done", () => {
    for (const view of ["start", "matlador", "vecka", "handla", "laga", "klart"] as const) {
      expect(activeStep(at("done"), view)).toBeNull();
    }
  });
});

describe("advance", () => {
  it("goes through the whole tour step by step", () => {
    let progress = START;
    const seen: string[] = [];
    while (progress.main !== "done") {
      seen.push(progress.main);
      progress = advance(progress);
    }
    expect(seen).toEqual(STEPS.map((step) => step.id));
  });

  it("leaves a tour that is over as it is", () => {
    expect(advance(at("skipped"))).toEqual(at("skipped"));
  });
});

describe("skip", () => {
  it("ends the tour for good", () => {
    expect(skip(at("place"))).toEqual(at("skipped"));
    expect(skip(at("done"))).toEqual(at("done"));
  });
});

describe("arrive", () => {
  it("completes a step that waits for the view", () => {
    expect(arrive(START, "matlador").main).toBe("own");
    expect(arrive(at("week"), "vecka").main).toBe("plan");
    expect(arrive(at("shop"), "handla").main).toBe("mark");
    expect(arrive(at("cost"), "klart").main).toBe("rating");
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
    expect(receive(at("lunchboxes"), "recipe-opened").main).toBe("add");
    expect(receive(at("add"), "added").main).toBe("week");
    expect(receive(at("place"), "week-placed").main).toBe("fill-week");
    expect(receive(at("rating"), "rated").main).toBe("cook-link");
  });

  it("guides through every row: a mark is not enough, only the whole list done", () => {
    expect(receive(at("mark"), "home")).toEqual(at("mark"));
    expect(receive(at("mark"), "cart")).toEqual(at("mark"));
    expect(receive(at("mark"), "all-done")).toEqual(at("cost"));
  });

  it("goes back to the recipes when the drawer closes before the recipe is added", () => {
    expect(receive(at("add"), "recipe-closed").main).toBe("lunchboxes");
    expect(receive(at("week"), "recipe-closed").main).toBe("week");
  });

  it("ignores what no step waits for, and what comes after the tour", () => {
    expect(receive(at("plan"), "week-placed")).toEqual(at("plan"));
    expect(receive(at("shop"), "all-done")).toEqual(at("shop"));
    expect(receive(at("done"), "cart")).toEqual(at("done"));
  });
});

describe("restart", () => {
  it("starts the whole tour over", () => {
    expect(restart()).toEqual(START);
  });
});

describe("parsing what is stored", () => {
  it("reads the tour's step, done or skipped, and starts over on anything else", () => {
    expect(parseMain("place")).toBe("place");
    expect(parseMain("done")).toBe("done");
    expect(parseMain("skipped")).toBe("skipped");
    expect(parseMain(null)).toBe("store");
    expect(parseMain("a-step-from-the-future")).toBe("store");
  });

  it("goes on from the step that took over one of an earlier tour", () => {
    expect(parseMain("portions")).toBe("add");
    expect(parseMain("fill")).toBe("plan");
    for (const id of ["home", "cart", "multibuy", "all"]) expect(parseMain(id), id).toBe("mark");
  });
});
