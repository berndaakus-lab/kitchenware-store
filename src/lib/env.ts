import { z } from "zod";

// Public values are safe in the browser bundle. Each must be read as a literal
// `process.env.NEXT_PUBLIC_*` expression below so Next.js can inline it.
const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  // The new "publishable" key or the legacy anon key. Both are safe to expose; RLS protects data.
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
});

export type PublicEnv = z.infer<typeof publicSchema>;

export function parsePublicEnv(source: Record<string, string | undefined>): PublicEnv {
  const parsed = publicSchema.safeParse(source);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(
      `Missing or invalid public environment variables: ${fields}. Copy .env.example to .env.local and fill them in.`,
    );
  }
  return parsed.data;
}

export function publicEnv(): PublicEnv {
  return parsePublicEnv({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
}

/** True when Supabase is configured. Lets the app and proxy run before keys exist. */
export function hasPublicSupabaseEnv(): boolean {
  return publicSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  }).success;
}
