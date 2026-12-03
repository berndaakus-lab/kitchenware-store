import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { AdminNav } from "@/components/admin/admin-nav";
import { buttonClass } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/admin/auth";
import { siteConfig } from "@/config/site";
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
      <header className="border-b border-line">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-3 sm:px-8">
          <Link href="/admin" className="font-display text-heading">
            {siteConfig.name}
          </Link>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden text-ink-muted sm:inline">{admin.email}</span>
            <Link href="/" className={buttonClass("ghost")}>
              View shop
            </Link>
            <form action={signOut}>
              <button type="submit" className={buttonClass("secondary")}>
                Sign out
              </button>
            </form>
          </div>
        </div>
        <div className="mx-auto w-full max-w-6xl px-4 pb-2 sm:px-7">
          <AdminNav />
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-8 sm:px-8">{children}</main>
    </>
  );
}
