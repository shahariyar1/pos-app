import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";

/** Owners go to the counter, signed-in customers go to the shop, and guests can browse the public shop. */
export default async function Home() {
  if (await getSession("owner")) redirect("/pos");
  if (await getSession("customer")) redirect("/shop");
  redirect("/shop");
}
