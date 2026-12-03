import { describe, expect, it } from "vitest";
import {
  armedSide,
  commitSide,
  follow,
  isArmed,
  isSettled,
  lockAxis,
  project,
  releaseVelocity,
  rubberband,
  shouldCommit,
  sideOf,
  signOf,
  springStep,
  type Motion,
} from "./swipe";

describe("lockAxis", () => {
  it("waits until the pointer has moved 10 px", () => {
    expect(lockAxis(6, 2)).toBeNull();
    expect(lockAxis(-9, 9)).toBeNull();
  });

  it("swipes only when the horizontal move clearly dominates", () => {
    expect(lockAxis(12, 2)).toBe("x");
    expect(lockAxis(-30, 10)).toBe("x");
    expect(lockAxis(12, 10)).toBe("y");
    expect(lockAxis(3, 14)).toBe("y");
  });
});

describe("releaseVelocity", () => {
  it("measures the last 100 ms of the drag, in px/s", () => {
    const samples = [
      { t: 0, x: 0 },
      { t: 200, x: 10 },
      { t: 250, x: 30 },
      { t: 300, x: 60 },
    ];
    expect(releaseVelocity(samples)).toBe(500);
  });

  it("is 0 without movement over time", () => {
    expect(releaseVelocity([])).toBe(0);
    expect(releaseVelocity([{ t: 5, x: 40 }])).toBe(0);
  });
});

describe("shouldCommit", () => {
  const width = 300;

  it("commits past 40 % of the width and springs back below it when let go still", () => {
    expect(shouldCommit(121, 0, width)).toBe(true);
    expect(shouldCommit(119, 0, width)).toBe(false);
  });

  it("commits a short fast flick", () => {
    expect(shouldCommit(40, 1200, width)).toBe(true);
    expect(shouldCommit(40, 200, width)).toBe(false);
  });

  it("springs back when the drag past the threshold is thrown back", () => {
    expect(shouldCommit(150, -1500, width)).toBe(false);
  });

  it("never commits a pull the other way, however fast", () => {
    expect(shouldCommit(-20, 3000, width)).toBe(false);
    expect(shouldCommit(0, 3000, width)).toBe(false);
  });

  it("projects with Apple's exponential deceleration", () => {
    expect(project(1000)).toBeCloseTo(99);
    expect(project(-500)).toBeCloseTo(-49.5);
  });
});

describe("isArmed", () => {
  it("arms at the threshold", () => {
    expect(isArmed(120, 300)).toBe(true);
    expect(isArmed(119, 300)).toBe(false);
    expect(isArmed(10, 0)).toBe(false);
  });
});

describe("both ways", () => {
  const width = 300;
  const both = { right: true, left: true };

  it("commits the way the row is pulled, past the threshold either way", () => {
    expect(commitSide(121, 0, width, both)).toBe("right");
    expect(commitSide(-121, 0, width, both)).toBe("left");
    expect(commitSide(-119, 0, width, both)).toBeNull();
    expect(commitSide(-40, -1200, width, both)).toBe("left");
    expect(commitSide(-150, 1500, width, both)).toBeNull();
  });

  it("never commits a way the row has no action", () => {
    expect(commitSide(-200, -2000, width, { right: true })).toBeNull();
    expect(commitSide(200, 2000, width, { left: true })).toBeNull();
    expect(commitSide(0, 3000, width, both)).toBeNull();
  });

  it("arms at the threshold toward an action", () => {
    expect(armedSide(-120, width, both)).toBe("left");
    expect(armedSide(120, width, { left: true })).toBeNull();
    expect(armedSide(119, width, both)).toBeNull();
  });

  it("follows 1:1 toward an action and resists the other way and past the edge", () => {
    expect(follow(-80, width, both)).toBe(-80);
    expect(follow(80, width, both)).toBe(80);
    expect(follow(-80, width, { right: true })).toBe(rubberband(-80, width));
    expect(follow(-400, width, both)).toBe(-(width + rubberband(100, width)));
    expect(follow(0, width, both)).toBe(0);
  });

  it("tells the sides apart", () => {
    expect(sideOf(5)).toBe("right");
    expect(sideOf(-5)).toBe("left");
    expect(sideOf(0)).toBeNull();
    expect(signOf("left")).toBe(-1);
  });
});

describe("rubberband", () => {
  it("follows less the further it is pulled, and keeps the sign", () => {
    const near = rubberband(20, 300);
    const far = rubberband(200, 300);
    expect(near).toBeLessThan(20);
    expect(far).toBeLessThan(200);
    expect(far / 200).toBeLessThan(near / 20);
    expect(rubberband(-20, 300)).toBe(-near);
  });
});

describe("springStep", () => {
  const run = (motion: Motion, target: number, seconds: number) => {
    let next = motion;
    for (let t = 0; t < seconds; t += 1 / 60) next = springStep(next, target, 1 / 60);
    return next;
  };

  it("settles on the target without overshoot from rest", () => {
    let motion: Motion = { x: 120, v: 0 };
    let lowest = motion.x;
    for (let i = 0; i < 60; i++) {
      motion = springStep(motion, 0, 1 / 60);
      lowest = Math.min(lowest, motion.x);
    }
    expect(lowest).toBeGreaterThan(-0.5);
    expect(isSettled(motion, 0)).toBe(true);
  });

  it("carries the release velocity on", () => {
    const still = springStep({ x: 100, v: 0 }, 300, 1 / 60);
    const thrown = springStep({ x: 100, v: 2000 }, 300, 1 / 60);
    expect(thrown.x).toBeGreaterThan(still.x);
  });

  it("stays stable over a long frame", () => {
    const motion = springStep({ x: 0, v: 0 }, 300, 0.5);
    expect(Number.isFinite(motion.x)).toBe(true);
    expect(run({ x: 0, v: 0 }, 300, 1).x).toBeCloseTo(300, 0);
  });
});
