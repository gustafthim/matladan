import type { Metadata } from "next";
import { ShoppingListView } from "@/components/ShoppingList";
import { ViewSlide } from "@/components/ViewSlide";
import styles from "../page.module.css";

export const metadata: Metadata = {
  title: "Handla | Matlådan",
};

export default function ShoppingPage() {
  return (
    <ViewSlide>
      <main className={styles.main}>
        <ShoppingListView />
      </main>
    </ViewSlide>
  );
}
