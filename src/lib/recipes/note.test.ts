import { describe, expect, it } from "vitest";
import { lineNote } from "./note";

describe("lineNote", () => {
  it("leaves out a note the line's text already says", () => {
    expect(lineNote({ text: "5 tortillabröd, 22 cm i diameter", note: "22 cm i diameter" })).toBeNull();
    expect(lineNote({ text: "2 dl grädde, Vispad", note: " vispad " })).toBeNull();
  });

  it("keeps a note the text doesn't say", () => {
    expect(lineNote({ text: "ingefära", note: "efter smak" })).toBe("efter smak");
  });

  it("is null without a note", () => {
    expect(lineNote({ text: "1 rödlök", note: null })).toBeNull();
    expect(lineNote({ text: "1 rödlök", note: "  " })).toBeNull();
  });
});
