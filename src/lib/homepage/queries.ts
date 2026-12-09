import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { hasPublicSupabaseEnv } from "@/lib/env";
import { publicImageUrl } from "@/lib/images";
import { createPublicClient } from "@/lib/supabase/public";

/**
 * The homepage content the owner edits in /admin/homepage. Cached and tagged "homepage"; the admin
 * actions call updateTag("homepage"), so a change shows on the shop straight away. Anything empty
 * means "use the standard wording", so the homepage works before anything has been saved.
 */

export type HomepageContent = {
  headline: string | null;
  subheadline: string | null;
  heroImageUrl: string | null;
  heroImageAlt: string | null;
  primary: { label: string; href: string } | null;
  secondary: { label: string; href: string } | null;
};

export type HomepageCollection = {
  id: string;
  title: string;
  description: string | null;
  imageUrl: string | null;
  imageAlt: string | null;
  href: string;
};

const EMPTY: HomepageContent = {
  headline: null,
  subheadline: null,
  heroImageUrl: null,
  heroImageAlt: null,
  primary: null,
  secondary: null,
};

function enabled(): boolean {
  // The sample catalogue (development only) has no editable homepage.
  if (process.env.CATALOGUE_FIXTURES === "1" && process.env.NODE_ENV !== "production") return false;
  return hasPublicSupabaseEnv();
}

export async function getHomepageContent(): Promise<HomepageContent> {
  "use cache";
  cacheTag("homepage");
  cacheLife("hours");
  if (!enabled()) return EMPTY;
  const { data, error } = await createPublicClient()
    .from("homepage_content")
    .select("headline, subheadline, hero_image_path, hero_image_alt, primary_label, primary_href, secondary_label, secondary_href")
    .maybeSingle();
  if (error) {
    console.error("Homepage content failed", error.message);
    return EMPTY;
  }
  if (!data) return EMPTY;
  return {
    headline: data.headline,
    subheadline: data.subheadline,
    heroImageUrl: data.hero_image_path ? publicImageUrl(data.hero_image_path) : null,
    heroImageAlt: data.hero_image_alt,
    primary: data.primary_label && data.primary_href ? { label: data.primary_label, href: data.primary_href } : null,
    secondary: data.secondary_label && data.secondary_href ? { label: data.secondary_label, href: data.secondary_href } : null,
  };
}

export async function getHomepageCollections(): Promise<HomepageCollection[]> {
  "use cache";
  cacheTag("homepage");
  cacheLife("hours");
  if (!enabled()) return [];
  const { data, error } = await createPublicClient()
    .from("homepage_collections")
    .select("id, title, description, image_path, image_alt, href")
    .eq("is_active", true)
    .order("position")
    .order("title");
  if (error) {
    console.error("Homepage collections failed", error.message);
    return [];
  }
  return (data ?? []).map((c) => ({
    id: c.id,
    title: c.title,
    description: c.description,
    imageUrl: c.image_path ? publicImageUrl(c.image_path) : null,
    imageAlt: c.image_alt,
    href: c.href,
  }));
}
