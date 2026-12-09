import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
vi.mock("@/lib/env", () => ({ hasPublicSupabaseEnv: () => true }));
const allow = vi.hoisted(() => vi.fn<(name: string, subject?: string) => Promise<boolean>>(async () => true));
vi.mock("@/lib/rate-limit", () => ({ allow, visitor: async () => "203.0.113.7" }));

let userId: string | null = null;
vi.mock("@/lib/account/auth", () => ({ getUserId: async () => userId }));

const ok = { data: { session: null }, error: null };
const auth = {
  signUp: vi.fn(),
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
  verifyOtp: vi.fn(),
  updateUser: vi.fn(),
  resend: vi.fn(),
  resetPasswordForEmail: vi.fn(),
};
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth }) }));

import { idleAccountState } from "@/lib/account/state";
import { safeAccountNext } from "@/lib/account/validation";
import { confirmEmailLink, requestPasswordReset, signIn, signUp, updatePassword } from "./account";

const form = (values: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
};
const newAccount = { name: "Ama Mensah", email: " Ama@Example.com ", password: "long enough" };
const failure = (code: string) => ({ data: { session: null }, error: { code, message: code } });

beforeEach(() => {
  userId = null;
  for (const fn of Object.values(auth)) fn.mockReset().mockResolvedValue(ok);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("rate limits", () => {
  it("stops before Supabase is asked", async () => {
    allow.mockResolvedValue(false);
    const attempts = [
      await signUp(idleAccountState, form(newAccount)),
      await signIn(idleAccountState, form({ email: "ama@example.com", password: "guess" })),
      await requestPasswordReset(idleAccountState, form({ email: "ama@example.com" })),
    ];
    for (const state of attempts) expect(state.message).toContain("Too many attempts");
    expect(auth.signUp).not.toHaveBeenCalled();
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
    expect(auth.resetPasswordForEmail).not.toHaveBeenCalled();
    allow.mockResolvedValue(true);
  });

  it("locks one account after too many tries from any address", async () => {
    allow.mockImplementation(async (name) => name !== "signInAccount");
    const state = await signIn(idleAccountState, form({ email: " Ama@Example.com ", password: "guess" }));
    expect(state.message).toContain("Too many attempts");
    expect(allow).toHaveBeenCalledWith("signInAccount", "ama@example.com");
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
    allow.mockResolvedValue(true);
  });
});

describe("sign up", () => {
  it("asks the customer to confirm by email", async () => {
    const state = await signUp(idleAccountState, form(newAccount));
    expect(state.status).toBe("success");
    expect(state.message).toContain("ama@example.com");
    expect(auth.signUp.mock.calls[0][0]).toMatchObject({ email: "ama@example.com", options: { data: { full_name: "Ama Mensah" } } });
  });

  it("gives the same answer for an address that already has an account", async () => {
    const fresh = await signUp(idleAccountState, form(newAccount));
    auth.signUp.mockResolvedValue(failure("user_already_exists"));
    expect(await signUp(idleAccountState, form(newAccount))).toEqual(fresh);
  });

  it("refuses to sign anyone in without confirmation, even if Supabase is set up to allow it", async () => {
    auth.signUp.mockResolvedValue({ data: { session: { access_token: "x" } }, error: null });
    const state = await signUp(idleAccountState, form(newAccount));
    expect(state.status).toBe("error");
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("rejects a short password before calling Supabase and never echoes it back", async () => {
    const state = await signUp(idleAccountState, form({ ...newAccount, password: "short" }));
    expect(state.errors?.password).toBeDefined();
    expect(JSON.stringify(state.values)).not.toContain("short");
    expect(auth.signUp).not.toHaveBeenCalled();
  });
});

describe("sign in", () => {
  const credentials = { email: "ama@example.com", password: "long enough" };

  it("offers a new link when the email isn't confirmed", async () => {
    auth.signInWithPassword.mockResolvedValue(failure("email_not_confirmed"));
    const state = await signIn(idleAccountState, form(credentials));
    expect(state.status).toBe("error");
    expect(state.unconfirmedEmail).toBe("ama@example.com");
  });

  it("only redirects inside the site", async () => {
    await expect(signIn(idleAccountState, form({ ...credentials, next: "https://evil.example" }))).rejects.toThrow(
      /^REDIRECT \/account$/,
    );
    await expect(signIn(idleAccountState, form({ ...credentials, next: "/checkout" }))).rejects.toThrow(/^REDIRECT \/checkout$/);
    for (const bad of ["//evil.example", "/account//evil", "/account/../admin", "/account\\evil", "/admin"]) {
      expect(safeAccountNext(bad), bad).toBe("/account");
    }
  });
});

describe("email links and passwords", () => {
  const link = { token_hash: "abcdefghij1234567890" };

  it("sends a reset link to the new-password page and a confirmation to the account", async () => {
    await expect(confirmEmailLink(idleAccountState, form({ ...link, type: "recovery" }))).rejects.toThrow(
      "REDIRECT /account/password",
    );
    await expect(confirmEmailLink(idleAccountState, form({ ...link, type: "email" }))).rejects.toThrow(
      "REDIRECT /account?welcome=1",
    );
  });

  it("says so when a link is used up", async () => {
    auth.verifyOtp.mockResolvedValue(failure("otp_expired"));
    const state = await confirmEmailLink(idleAccountState, form({ ...link, type: "email" }));
    expect(state.message).toMatch(/expired or has already been used/);
  });

  it("never reveals whether an address has an account when resetting", async () => {
    const known = await requestPasswordReset(idleAccountState, form({ email: "ama@example.com" }));
    auth.resetPasswordForEmail.mockResolvedValue(failure("over_email_send_rate_limit"));
    expect(await requestPasswordReset(idleAccountState, form({ email: "ama@example.com" }))).toEqual(known);
  });

  it("changes a password only for a signed-in customer, and signs out other devices", async () => {
    const signedOut = await updatePassword(idleAccountState, form({ password: "a new password" }));
    expect(signedOut.status).toBe("error");
    expect(auth.updateUser).not.toHaveBeenCalled();

    userId = "user-1";
    await expect(updatePassword(idleAccountState, form({ password: "a new password" }))).rejects.toThrow(
      "REDIRECT /account?password=updated",
    );
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "others" });
  });
});
