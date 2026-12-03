"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { recipeHref } from "@/lib/recipes/href";

/**
 * Sends `/matlador/recept/?id=…`, the recipe's address before the drawer, on to the same recipe in the drawer
 * of Veckans matlådor. A static export can't answer with a redirect, so the browser replaces the address.
 */
export function RecipeRedirect() {
  const id = useSearchParams().get("id");
  const router = useRouter();

  useEffect(() => {
    router.replace(id ? recipeHref(id) : "/matlador/");
  }, [id, router]);

  return null;
}
