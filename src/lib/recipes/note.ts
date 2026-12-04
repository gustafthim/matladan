import type { IngredientLine } from "./client";

/**
 * The note to show after the line, or null. Tiny Plates' display text can already end in the note
 * ("5 tortillabröd, 22 cm i diameter" with the note "22 cm i diameter"), and showing it again reads twice.
 */
export function lineNote(line: Pick<IngredientLine, "text" | "note">): string | null {
  const note = line.note?.trim();
  if (!note) return null;
  return normalize(line.text).includes(normalize(note)) ? null : note;
}

function normalize(text: string): string {
  return text.toLocaleLowerCase("sv-SE").replace(/\s+/g, " ").trim();
}
