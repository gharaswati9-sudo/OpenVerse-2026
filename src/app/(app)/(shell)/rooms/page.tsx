import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Games",
};

export default function RoomsPage() {
  redirect("/games");
}
