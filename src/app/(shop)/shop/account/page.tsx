import type { Metadata } from "next";
import { MyAccount } from "@/features/portal/my-account";
import { customerPage } from "@/lib/guards";

export const metadata: Metadata = { title: "My account" };
export default async function Page() {
  await customerPage();
  return <MyAccount />;
}
