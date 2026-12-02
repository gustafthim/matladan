import { describe, expect, it, vi } from "vitest";
import { fetchIdeas, RecipesError, type IdeasPage } from "./client";

const baseUrl = "https://api.example.test/";
const page: IdeasPage = {
  recipes: [
    {
      id: "r1",
      title: "Laxsallad",
      url: "https://example.test/lax",
      source: null,
      matchedIngredients: ["laxfilé"],
      missingIngredients: [],
    },
  ],
  page: 2,
  pageSize: 10,
  total: 11,
  hasMore: false,
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe("fetchIdeas", () => {
  it("sends the pantry and page to /recipes and returns the page", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(json(page));

    await expect(fetchIdeas(["laxfilé", "broccoli"], 2, { baseUrl, fetchFn })).resolves.toEqual(page);
    expect(fetchFn).toHaveBeenCalledWith("https://api.example.test/recipes?ingredients=laxfil%C3%A9%2Cbroccoli&page=2");
  });

  it("surfaces the API's own error code and message", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValue(json({ error: { code: "recipe_quota_reached", message: "Kvoten är slut." } }, 429));

    await expect(fetchIdeas(["lax"], 1, { baseUrl, fetchFn })).rejects.toMatchObject({
      code: "recipe_quota_reached",
      message: "Kvoten är slut.",
      status: 429,
    });
  });

  it("falls back to the status when the error body is not JSON", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(new Response("Bad gateway", { status: 502 }));

    await expect(fetchIdeas(["lax"], 1, { baseUrl, fetchFn })).rejects.toMatchObject({
      code: "http_error",
      message: "Receptkällan svarade med HTTP 502.",
    });
  });

  it("rejects a 200 that is not an ideas page", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(json({ items: [] }));

    await expect(fetchIdeas(["lax"], 1, { baseUrl, fetchFn })).rejects.toMatchObject({ code: "bad_response" });
  });

  it("refuses to call anything when no API URL is configured", async () => {
    const fetchFn = vi.fn<typeof fetch>();

    await expect(fetchIdeas(["lax"], 1, { baseUrl: "", fetchFn })).rejects.toBeInstanceOf(RecipesError);
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
