import { describe, expect, it, vi } from "vitest";
import { alreadySent, counterText, feedbackBody, feedbackWeek, sendFeedback } from "./feedback";

describe("feedbackWeek", () => {
  it("names the ISO week, Monday to Sunday", () => {
    expect(feedbackWeek(new Date(2026, 11, 4))).toBe("2026-W49");
    expect(feedbackWeek(new Date(2026, 10, 30))).toBe("2026-W49");
    expect(feedbackWeek(new Date(2026, 11, 6, 23, 59))).toBe("2026-W49");
    expect(feedbackWeek(new Date(2026, 11, 7))).toBe("2026-W50");
  });

  it("gives a week at the turn of the year to the year of its Thursday", () => {
    expect(feedbackWeek(new Date(2027, 0, 1))).toBe("2026-W53");
    expect(feedbackWeek(new Date(2025, 11, 29))).toBe("2026-W01");
  });
});

describe("alreadySent", () => {
  const friday = new Date(2026, 11, 4);

  it("is true only for the week the feedback was sent in", () => {
    expect(alreadySent("2026-W49", friday)).toBe(true);
    expect(alreadySent("2026-W48", friday)).toBe(false);
    expect(alreadySent("2026-W49", new Date(2026, 11, 7))).toBe(false);
    expect(alreadySent(null, friday)).toBe(false);
    expect(alreadySent("garbage", friday)).toBe(false);
  });
});

describe("counterText", () => {
  it("shows only near the cap", () => {
    expect(counterText(0)).toBe("");
    expect(counterText(449)).toBe("");
    expect(counterText(450)).toBe("450/500");
    expect(counterText(500)).toBe("500/500");
  });
});

describe("feedbackBody", () => {
  it("trims the comment and leaves it out when empty", () => {
    expect(feedbackBody({ rating: 4, comment: "  Bra!  ", chain: "willys", demo: false })).toEqual({
      rating: 4,
      comment: "Bra!",
      chain: "willys",
      demo: false,
    });
    expect(feedbackBody({ rating: 2, comment: "   ", chain: "willys", demo: true })).toEqual({
      rating: 2,
      chain: "willys",
      demo: true,
    });
  });

  it("sends the chain only in the shape the Worker takes, so feedback is never refused for it", () => {
    expect(feedbackBody({ rating: 3, comment: "", chain: "City Gross", demo: false })).toEqual({
      rating: 3,
      demo: false,
    });
  });
});

describe("sendFeedback", () => {
  const input = { rating: 5, comment: "Tack", chain: "lidl", demo: false };

  it("posts the JSON to /feedback", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 204 }));

    await sendFeedback(input, { baseUrl: "https://api.example.test/", fetchFn });

    expect(fetchFn).toHaveBeenCalledWith("https://api.example.test/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rating: 5, comment: "Tack", chain: "lidl", demo: false }),
    });
  });

  it("throws the Worker's own message and code, or none when the body has none", async () => {
    const tooSoon = new Response(
      JSON.stringify({ error: { code: "feedback_too_soon", message: "Vänta en minut och försök igen." } }),
      { status: 429 },
    );
    await expect(
      sendFeedback(input, { baseUrl: "https://x.test", fetchFn: vi.fn<typeof fetch>().mockResolvedValue(tooSoon) }),
    ).rejects.toMatchObject({ message: "Vänta en minut och försök igen.", status: 429, code: "feedback_too_soon" });

    const broken = new Response("oops", { status: 500 });
    await expect(
      sendFeedback(input, { baseUrl: "https://x.test", fetchFn: vi.fn<typeof fetch>().mockResolvedValue(broken) }),
    ).rejects.toMatchObject({ message: "", status: 500 });
  });
});
