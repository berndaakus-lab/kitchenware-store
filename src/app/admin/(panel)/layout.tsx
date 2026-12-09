import { Suspense, type ReactNode } from "react";
import { AdminTopBar } from "@/components/admin/admin-topbar";
import { requireAdmin } from "@/lib/admin/auth";
import { signOut } from "./actions";

export default function PanelLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<p className="p-8 text-ink-muted">Loading admin…</p>}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}

async function Shell({ children }: { children: ReactNode }) {
  // Second gate (the proxy is the first). Server Actions and RLS check again.
  const admin = await requireAdmin();

  return (
    <>
      <AdminTopBar email={admin.email} signOut={signOut} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-10 sm:px-8">{children}</main>
    </>
  );
}
