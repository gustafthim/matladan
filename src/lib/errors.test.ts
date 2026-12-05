import { describe, expect, it } from "vitest";
import { DemoDataError } from "@/lib/demo/data";
import { FeedbackError } from "@/lib/feedback/feedback";
import { RecipesError } from "@/lib/recipes/client";
import { PrimatError } from "@/lib/stores/primat";
import {
  failureCause,
  failureOf,
  friendlyCopy,
  isNetworkError,
  technicalMessage,
  type FailureCause,
  type FailureSurface,
} from "./errors";

const ONLINE = true;

describe("isNetworkError", () => {
  it.each(["Failed to fetch", "Load failed", "NetworkError when attempting to fetch resource."])(
    "knows fetch's TypeError for no answer: %s",
    (message) => {
      expect(isNetworkError(new TypeError(message))).toBe(true);
    },
  );

  it("leaves other TypeErrors and other errors alone", () => {
    expect(isNetworkError(new TypeError("Cannot read properties of undefined (reading 'data')"))).toBe(false);
    expect(isNetworkError(new Error("Failed to fetch"))).toBe(false);
    expect(isNetworkError("Failed to fetch")).toBe(false);
  });
});

describe("failureCause", () => {
  it("is offline whenever the browser is, whatever the error", () => {
    expect(failureCause(new RecipesError("x", "recipe_source_failed", 502), false)).toBe("offline");
    expect(failureCause(new Error("x"), false)).toBe("offline");
  });

  it("is offline when fetch got no answer, even if the browser thinks it is online", () => {
    expect(failureCause(new TypeError("Failed to fetch"), ONLINE)).toBe("offline");
  });

  it("names the price source from the Worker's price_ codes", () => {
    expect(failureCause(new PrimatError("x", 502, "price_source_failed"), ONLINE)).toBe("prices");
    expect(failureCause(new PrimatError("x", 502, "price_source_refused"), ONLINE)).toBe("prices");
    expect(failureCause(new PrimatError("x", 429, "price_quota_reached"), ONLINE)).toBe("prices");
  });

  it("names the recipe source from the Worker's recipe_ codes", () => {
    expect(failureCause(new RecipesError("x", "recipe_source_failed", 502), ONLINE)).toBe("recipes");
    expect(failureCause(new RecipesError("x", "recipe_quota_reached", 429), ONLINE)).toBe("recipes");
  });

  it("blames our server for any other 5xx or a timeout", () => {
    expect(failureCause(new RecipesError("x", "http_error", 502), ONLINE)).toBe("server");
    expect(failureCause(new PrimatError("x", 500), ONLINE)).toBe("server");
    expect(failureCause(new FeedbackError("x", 503, "feedback_not_saved"), ONLINE)).toBe("server");
    expect(failureCause(new DemoDataError("x", 502), ONLINE)).toBe("server");
    expect(failureCause(new RecipesError("x", "http_error", 408), ONLINE)).toBe("server");
  });

  it("is generic for everything else", () => {
    expect(failureCause(new FeedbackError("x", 429, "feedback_too_soon"), ONLINE)).toBe("generic");
    expect(failureCause(new RecipesError("x", "bad_response", 200), ONLINE)).toBe("generic");
    expect(failureCause(new PrimatError("Oväntat svar från Primat: fältet data[] saknas."), ONLINE)).toBe("generic");
    expect(failureCause(new TypeError("x is undefined"), ONLINE)).toBe("generic");
    expect(failureCause("nope", ONLINE)).toBe("generic");
  });
});

describe("technicalMessage", () => {
  it("keeps the name, status, code and the API's message", () => {
    const error = new PrimatError(
      "Priskällan svarade med HTTP 502. Priskällan svarade med HTTP 402 (tryout_expired).",
      502,
      "price_source_failed",
    );
    expect(technicalMessage(error)).toBe(
      "PrimatError (HTTP 502, price_source_failed): Priskällan svarade med HTTP 502. Priskällan svarade med HTTP 402 (tryout_expired).",
    );
  });

  it("says what there is when parts are missing", () => {
    expect(technicalMessage(new TypeError("Failed to fetch"))).toBe("TypeError: Failed to fetch");
    expect(technicalMessage(new FeedbackError("", 500))).toBe("FeedbackError (HTTP 500)");
    expect(technicalMessage("boom")).toBe("boom");
    expect(technicalMessage(undefined)).toBe("Okänt fel.");
  });
});

describe("failureOf", () => {
  it("keeps the cause and the whole technical message", () => {
    expect(failureOf(new RecipesError("Receptkällan svarade med HTTP 500.", "recipe_source_failed", 502), ONLINE)).toEqual({
      cause: "recipes",
      technical: "RecipesError (HTTP 502, recipe_source_failed): Receptkällan svarade med HTTP 500.",
    });
  });
});

describe("friendlyCopy", () => {
  const SURFACES: FailureSurface[] = ["stores", "lunchboxes", "week", "shopping", "done", "feedback"];
  const CAUSES: FailureCause[] = ["offline", "prices", "recipes", "server", "generic"];

  it("names what failed on each surface", () => {
    expect(friendlyCopy("stores", "server").text).toBe("Vi kunde inte hämta butikerna. Försök igen om en stund.");
    expect(friendlyCopy("lunchboxes", "server").text).toBe(
      "Vi kunde inte hämta veckans matlådor. Försök igen om en stund.",
    );
    expect(friendlyCopy("week", "server").text).toBe("Vi kunde inte hämta veckan. Försök igen om en stund.");
    expect(friendlyCopy("shopping", "server").text).toBe("Vi kunde inte hämta inköpslistan. Försök igen om en stund.");
    expect(friendlyCopy("done", "server").text).toBe(
      "Vi kunde inte räkna ut vad veckan kostade. Försök igen om en stund.",
    );
    expect(friendlyCopy("feedback", "server").text).toBe("Vi kunde inte skicka ditt svar. Försök igen om en stund.");
  });

  it("says why in the heading, and what to do in the line", () => {
    expect(friendlyCopy("lunchboxes", "offline")).toEqual({
      heading: "Ingen internetanslutning",
      text: "Vi kunde inte hämta veckans matlådor. Kolla din anslutning och försök igen.",
    });
    expect(friendlyCopy("lunchboxes", "prices").heading).toBe("Vi når inte butikens erbjudanden just nu");
    expect(friendlyCopy("lunchboxes", "recipes").heading).toBe("Vi når inte receptkällan just nu");
    expect(friendlyCopy("lunchboxes", "server").heading).toBe("Vi har tekniska problem just nu");
    expect(friendlyCopy("lunchboxes", "generic")).toEqual({
      heading: "Något gick snett",
      text: "Vi kunde inte hämta veckans matlådor. Försök igen.",
    });
  });

  it("calls the price source the store list where the stores failed", () => {
    expect(friendlyCopy("stores", "prices").heading).toBe("Vi når inte butikslistan just nu");
  });

  it("never shows a status code, an HTTP or a source's own name", () => {
    for (const surface of SURFACES) {
      for (const cause of CAUSES) {
        const { heading, text } = friendlyCopy(surface, cause);
        expect(`${heading} ${text}`).not.toMatch(/\d|HTTP|Primat|Tiny Plates/);
      }
    }
  });
});
