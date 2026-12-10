import { describe, expect, it } from "vitest";
import { isDeleteConfirmed, parseProfile } from "./profile";

describe("parseProfile", () => {
  it("tidies the name and stores the phone in international form", () => {
    expect(parseProfile({ name: "  Ama   Mensah ", phone: "024 123 4567" }, "233")).toEqual({
      ok: true,
      data: { name: "Ama Mensah", phone: "+233241234567" },
    });
  });

  it("lets the phone number be left empty", () => {
    expect(parseProfile({ name: "Ama", phone: "  " }, "233")).toEqual({ ok: true, data: { name: "Ama", phone: null } });
  });

  it("asks for a name and a usable phone number", () => {
    const r = parseProfile({ name: "", phone: "abc" }, "233");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["name", "phone"]);
    const long = parseProfile({ name: "x".repeat(121) }, "233");
    expect(long.ok).toBe(false);
  });
});

describe("isDeleteConfirmed", () => {
  it("needs the word DELETE, in any case", () => {
    expect(isDeleteConfirmed("DELETE")).toBe(true);
    expect(isDeleteConfirmed(" delete ")).toBe(true);
    expect(isDeleteConfirmed("")).toBe(false);
    expect(isDeleteConfirmed("yes")).toBe(false);
    expect(isDeleteConfirmed(undefined)).toBe(false);
  });
});
