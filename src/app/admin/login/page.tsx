import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LoadingMark, Notice } from "@/components/ui";
import { getAdmin, safeAdminNext } from "@/lib/admin/auth";
import { hasPublicSupabaseEnv } from "@/lib/env";
import { siteConfig } from "@/config/site";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in" };

const grid = {
  backgroundImage:
    "linear-gradient(rgb(255 255 255 / 0.06) 1px, transparent 1px), linear-gradient(90deg, rgb(255 255 255 / 0.06) 1px, transparent 1px)",
  backgroundSize: "56px 56px",
} as const;

const jobs = ["Orders and delivery details", "Products, photos and prices", "The homepage and delivery options"];

export default function AdminLoginPage({ searchParams }: PageProps<"/admin/login">) {
  const { logo } = siteConfig;
  return (
    <main className="grid flex-1 lg:grid-cols-[1.1fr_1fr]">
      {/* Brand panel: large screens only. */}
      <section aria-hidden="true" className="relative hidden overflow-hidden bg-enamel text-on-enamel lg:flex lg:flex-col lg:justify-between lg:p-14" style={grid}>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-on-enamel/80">{siteConfig.name}</p>
        <div className="max-w-md">
          <span className="mb-6 block h-0.5 w-14 bg-brass" />
          <p className="font-display text-display">Run the shop from one place.</p>
          <ul className="mt-10 space-y-3 text-lg text-on-enamel/90">
            {jobs.map((job) => (
              <li key={job} className="flex items-center gap-3">
                <span className="size-2 shrink-0 bg-brass" />
                {job}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-on-enamel/70">Private area for the shop owner.</p>
      </section>

      <section className="flex flex-col justify-center border-t-4 border-enamel bg-paper px-5 py-14 sm:px-10 lg:border-t-0">
        <div className="mx-auto w-full max-w-sm">
          <Image src={logo.src} alt={logo.alt} width={logo.width} height={logo.height} priority className="h-20 w-auto" />
          <span aria-hidden="true" className="mb-4 mt-10 block h-0.5 w-10 bg-brass" />
          <h1 className="text-title">Welcome back</h1>
          <p className="mt-2 text-ink-muted">Sign in to manage orders, products and the shop.</p>
          <div className="mt-8">
            <Suspense fallback={<LoadingMark />}>
              <LoginBody searchParams={searchParams} />
            </Suspense>
          </div>
          <p className="mt-10 border-t border-line pt-6 text-sm">
            <Link href="/" className="inline-flex min-h-11 items-center text-enamel underline underline-offset-4">
              Back to the shop
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}

async function LoginBody({ searchParams }: { searchParams: PageProps<"/admin/login">["searchParams"] }) {
  if (!hasPublicSupabaseEnv()) {
    return (
      <Notice kind="info">
        Supabase isn&apos;t connected yet. Copy <code>.env.example</code> to <code>.env.local</code> and add the project
        URL and keys, then restart the server.
      </Notice>
    );
  }

  const params = await searchParams;
  const rawNext = Array.isArray(params.next) ? params.next[0] : params.next;
  const next = safeAdminNext(rawNext);

  if (await getAdmin()) redirect(next);

  const expired = Array.isArray(params.expired) ? params.expired[0] : params.expired;
  return (
    <div className="flex flex-col gap-5">
      {expired ? (
        <Notice kind="info">
          {expired === "limit"
            ? "For safety, admin sign-ins end after 12 hours. Please sign in again."
            : "You were signed out because the admin area sat idle for a while. Please sign in again."}
        </Notice>
      ) : null}
      <LoginForm next={next} />
    </div>
  );
}
