import type { Metadata } from "next";
import { Suspense } from "react";
import { RecipeRedirect } from "@/components/RecipeRedirect";
import { ViewSlide } from "@/components/ViewSlide";

export const metadata: Metadata = {
  title: "Recept | Matlådan",
};

/** The recipe's old address. A recipe now opens in the drawer of Veckans matlådor; links from before go there. */
export default function RecipePage() {
  return (
    <ViewSlide>
      <main>
        {/* The recipe id is in the query string, which a static page only knows in the browser. */}
        <Suspense>
          <RecipeRedirect />
        </Suspense>
      </main>
    </ViewSlide>
  );
}
