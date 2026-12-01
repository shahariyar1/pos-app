import type { Metadata } from "next";
import { MyOrders } from "@/features/portal/my-orders";
import { customerPage } from "@/lib/guards";

export const metadata: Metadata = { title: "My orders" };
export default async function Page() {
  await customerPage();
  return <MyOrders />;
}
