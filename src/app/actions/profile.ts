"use server";

import { redirect } from "next/navigation";
import { siteConfig } from "@/config/site";
import { getCustomer } from "@/lib/account/auth";
import { isDeleteConfirmed, parseProfile } from "@/lib/account/profile";
import type { AccountState } from "@/lib/account/state";
import { errorState, formValues } from "@/lib/admin/form-state";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const SIGNED_OUT = "Your session has ended. Sign in again to continue.";
const GENERIC = "Something went wrong. Please try again.";

/** Where the customer's last order went, for filling in the same answers again. */
export type LastDelivery = {
  zoneId: string | null;
  address: string;
  digitalAddress: string;
  town: string;
  station: string;
  altPhone: string;
};

export type CheckoutDetails = { name: string; phone: string; email: string; last?: LastDelivery | null };

/**
 * The signed-in customer's most recent order's delivery answers. The id comes from the verified session, never
 * from the browser. Anything that goes wrong just means nothing is filled in.
 */
async function lastDelivery(userId: string): Promise<LastDelivery | null> {
  try {
    const { data, error } = await createAdminClient()
      .from("orders")
      .select("delivery_zone_id, delivery_kind, delivery_address, delivery_town, delivery_station, delivery_digital_address, alt_phone")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error || !data) return null;
    return {
      zoneId: data.delivery_zone_id ?? null,
      // A pick-up or station order's address is made up from other answers: not worth filling in.
      address: data.delivery_kind === "rider" ? (data.delivery_address ?? "") : "",
      digitalAddress: data.delivery_digital_address ?? "",
      town: data.delivery_town ?? "",
      station: data.delivery_station ?? "",
      altPhone: data.alt_phone ?? "",
    };
  } catch {
    return null;
  }
}

/**
 * The signed-in customer's details for filling in checkout, or null for guests. Checkout calls this from the
 * browser after the page loads, so the page itself stays the same cached page for everyone.
 */
export async function getCheckoutDetails(): Promise<CheckoutDetails | null> {
  try {
    const customer = await getCustomer();
    if (!customer) return null;
    return { name: customer.name ?? "", phone: customer.phone ?? "", email: customer.email ?? "", last: await lastDelivery(customer.id) };
  } catch (e) {
    console.error("getCheckoutDetails failed", e instanceof Error ? e.message : e);
    return null;
  }
}

/** Saves the customer's name and phone number. Row level security limits the update to their own profile. */
export async function updateProfile(_prev: AccountState, formData: FormData): Promise<AccountState> {
  const values = formValues(formData);
  const keep = { name: values.name ?? "", phone: values.phone ?? "" };
  const customer = await getCustomer();
  if (!customer) return errorState(SIGNED_OUT, undefined, keep);

  const parsed = parseProfile(values, siteConfig.phoneCallingCode);
  if (!parsed.ok) return errorState("Check the highlighted fields.", parsed.errors, keep);

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: parsed.data.name, phone: parsed.data.phone })
    .eq("id", customer.id);
  if (error) {
    console.error("updateProfile failed", error.code, error.message);
    return errorState(GENERIC, undefined, keep);
  }
  return { status: "success", message: "Your details are saved.", values: { name: parsed.data.name, phone: parsed.data.phone ?? "" } };
}

/**
 * Deletes the signed-in customer's account: their sign-in and profile. Their past orders stay, because the
 * shop needs them for its records, but are no longer linked to any account. Owner and staff accounts can't be
 * deleted here, so the shop can't lock itself out of its own admin.
 */
export async function deleteAccount(_prev: AccountState, formData: FormData): Promise<AccountState> {
  const values = formValues(formData);
  if (!isDeleteConfirmed(values.confirm)) {
    return errorState("Type DELETE to confirm.", { confirm: "Type DELETE, in capitals or not, to confirm." });
  }
  const customer = await getCustomer();
  if (!customer) return errorState(SIGNED_OUT);
  if (customer.isAdmin) return errorState("Owner and staff accounts can't be deleted here.");

  // The id comes from the verified session, never from the form.
  const { error } = await createAdminClient().auth.admin.deleteUser(customer.id);
  if (error) {
    console.error("deleteAccount failed", error.code, error.message);
    return errorState(GENERIC);
  }
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/account/deleted");
}
