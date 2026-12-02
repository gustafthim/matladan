import type { Metadata } from "next";
import { Suspense } from "react";
import { RecipeView } from "@/components/RecipeView";
import { ViewSlide } from "@/components/ViewSlide";
import styles from "../page.module.css";

export const metadata: Metadata = {
  title: "Recept | Matlådan",
};

export default function RecipePage() {
  return (
    <ViewSlide>
      <main className={styles.main}>
        {/* The recipe id is in the query string, which a static page only knows in the browser. */}
        <Suspense>
          <RecipeView />
        </Suspense>
      </main>
    </ViewSlide>
  );
}
