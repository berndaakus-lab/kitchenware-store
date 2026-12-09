import { Suspense, type ReactNode } from "react";
import { AdminShell } from "@/components/admin/admin-shell";
import { LoadingMark } from "@/components/ui";
import { requireAdmin } from "@/lib/admin/auth";
import { getShellCounts } from "@/lib/admin/shell-counts";
import { signOut } from "./actions";

export default function PanelLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<LoadingMark label="Loading admin…" />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}

async function Shell({ children }: { children: ReactNode }) {
  // Second gate (the proxy is the first). Server Actions and RLS check again.
  const admin = await requireAdmin();
  // Started here but not awaited: the sidebar numbers appear when ready and never hold up the page.
  const counts = getShellCounts();

  return (
    <AdminShell email={admin.email} signOut={signOut} counts={counts}>
      {children}
    </AdminShell>
  );
}
