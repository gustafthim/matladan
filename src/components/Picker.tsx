import styles from "./Picker.module.css";

/** The class for every select: its list is cream glass where the browser lets us style it (Picker.module.css). */
export const pickerClass = styles.select;

/** The class for a quiet choice, such as "Ingen matlåda": muted, set apart from the lunchboxes below it. */
export const quietChoiceClass = styles.quiet;

interface PickerChoiceProps {
  /** Drawn in a tile at the start of the row. */
  emoji?: string;
  title: string;
  /** A short note at the end of the row, such as "3 kvar". */
  note?: string | null;
}

/**
 * An option's content: an emoji tile, the title and a note at the end. A browser that draws its own list shows
 * the option's plain text instead, so the parts are joined by spaces and a " · " the styled list hides:
 * "🥩 Fläskfiléwok · 3 kvar".
 */
export function PickerChoice({ emoji, title, note }: PickerChoiceProps) {
  return (
    <>
      {emoji && (
        <>
          <span className={styles.tile}>{emoji}</span>{" "}
        </>
      )}
      <span className={styles.title}>{title}</span>
      {note && (
        <>
          <span className={styles.joint}> · </span>
          <span className={styles.note}>{note}</span>
        </>
      )}
    </>
  );
}
