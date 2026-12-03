import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Notice } from "@/components/admin/ui";
import { getAdmin, safeAdminNext } from "@/lib/admin/auth";
import { hasPublicSupabaseEnv } from "@/lib/env";
import { siteConfig } from "@/config/site";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in" };

export default function AdminLoginPage({ searchParams }: PageProps<"/admin/login">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 py-16">
      <p className="font-display text-heading">{siteConfig.name}</p>
      <h1 className="mt-6 text-title">Admin sign in</h1>
      <div className="mt-8">
        <Suspense fallback={<p className="text-ink-muted">Loading…</p>}>
          <LoginBody searchParams={searchParams} />
        </Suspense>
      </div>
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

  return <LoginForm next={next} />;
}
