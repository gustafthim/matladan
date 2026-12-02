import { describe, expect, it, vi } from "vitest";
import { fetchRecipes, RecipesError } from "./client";
import { recipe } from "./fixtures";

const baseUrl = "https://api.example.test/";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe("fetchRecipes", () => {
  it("sends the pantry to /recipes and returns its recipes", async () => {
    const recipes = [recipe()];
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(json({ recipes }));

    await expect(fetchRecipes(["laxfilé", "broccoli"], { baseUrl, fetchFn })).resolves.toEqual(recipes);
    expect(fetchFn).toHaveBeenCalledWith("https://api.example.test/recipes?ingredients=laxfil%C3%A9%2Cbroccoli");
  });

  it("surfaces the API's own error code and message", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValue(json({ error: { code: "recipe_quota_reached", message: "Kvoten är slut." } }, 429));

    await expect(fetchRecipes(["lax"], { baseUrl, fetchFn })).rejects.toMatchObject({
      code: "recipe_quota_reached",
      message: "Kvoten är slut.",
      status: 429,
    });
  });

  it("falls back to the status when the error body is not JSON", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(new Response("Bad gateway", { status: 502 }));

    await expect(fetchRecipes(["lax"], { baseUrl, fetchFn })).rejects.toMatchObject({
      code: "http_error",
      message: "Receptkällan svarade med HTTP 502.",
    });
  });

  it("rejects a 200 without recipes", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(json({ items: [] }));

    await expect(fetchRecipes(["lax"], { baseUrl, fetchFn })).rejects.toMatchObject({ code: "bad_response" });
  });

  it("refuses to call anything when no API URL is configured", async () => {
    const fetchFn = vi.fn<typeof fetch>();

    await expect(fetchRecipes(["lax"], { baseUrl: "", fetchFn })).rejects.toBeInstanceOf(RecipesError);
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
