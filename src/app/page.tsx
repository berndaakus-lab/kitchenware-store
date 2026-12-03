import { siteConfig } from "@/config/site";

// Phase 1 placeholder. The real homepage is built in Phase 3.
export default function Home() {
  return (
    <>
      <header className="mx-auto w-full max-w-6xl px-5 py-6 sm:px-8">
        <span className="font-display text-heading">{siteConfig.name}</span>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-5 pb-24 sm:px-8">
        <h1 className="max-w-[16ch] text-display">The shop is being built.</h1>
        <p className="mt-6 max-w-[52ch] text-ink-muted">
          Cookware, bakeware and kitchen tools, delivered to your door. The full range opens here soon.
        </p>
        <hr className="mt-12 w-16 border-0 border-t-2 border-brass" />
      </main>
    </>
  );
}
