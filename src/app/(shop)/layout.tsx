import { PortalShell } from "@/features/portal/portal-shell";

/** Everything under /shop is for logged-in customers only. */
export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  return <PortalShell>{children}</PortalShell>;
}
