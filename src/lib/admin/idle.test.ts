import { describe, expect, it } from "vitest";
import { decideIdle, IDLE_LIMIT_MS, readStamp, signStamp } from "./idle";

const SECRET = "test-secret-key";
const T = 1_800_000_000_000;
const MIN = 60 * 1000;

describe("the activity stamp", () => {
  it("reads back what was signed", async () => {
    expect(await readStamp(await signStamp(T, SECRET), SECRET)).toBe(T);
  });

  it("is refused when edited, forged or signed with another key", async () => {
    const good = await signStamp(T, SECRET);
    const sig = good.split(".")[1];
    expect(await readStamp(`${T + 1}.${sig}`, SECRET)).toBeNull(); // time changed to buy more
    expect(await readStamp(`${T}.${"0".repeat(64)}`, SECRET)).toBeNull();
    expect(await readStamp(good, "another-key")).toBeNull();
    for (const bad of ["", "abc", `${T}`, `${T}.`, `.${sig}`, `${T}.${sig}.x`, `12.${sig}`, `${"9".repeat(20)}.${sig}`]) {
      expect(await readStamp(bad, SECRET)).toBeNull();
    }
  });
});

describe("decideIdle", () => {
  const stamped = (at: number) => signStamp(at, SECRET);

  it("keeps an admin who was active within the hour", async () => {
    expect((await decideIdle(await stamped(T), T + 59 * MIN, SECRET)).expired).toBe(false);
    expect((await decideIdle(await stamped(T), T + IDLE_LIMIT_MS, SECRET)).expired).toBe(false);
  });

  it("signs out after more than an hour of nothing", async () => {
    const d = await decideIdle(await stamped(T), T + IDLE_LIMIT_MS + 1, SECRET);
    expect(d).toEqual({ expired: true, touch: false });
    expect((await decideIdle(await stamped(T), T + 5 * 60 * MIN, SECRET)).expired).toBe(true);
  });

  it("refreshes the stamp at most once a minute", async () => {
    expect((await decideIdle(await stamped(T), T + 30 * 1000, SECRET)).touch).toBe(false);
    expect((await decideIdle(await stamped(T), T + MIN, SECRET)).touch).toBe(true);
    expect((await decideIdle(await stamped(T), T + 30 * MIN, SECRET)).touch).toBe(true);
  });

  it("starts the clock for a session that has no stamp yet, instead of locking the admin out", async () => {
    expect(await decideIdle(undefined, T, SECRET)).toEqual({ expired: false, touch: true });
  });

  it("treats a forged, unreadable or future stamp as expired", async () => {
    expect((await decideIdle("garbage", T, SECRET)).expired).toBe(true);
    expect((await decideIdle(`${T}.${"0".repeat(64)}`, T, SECRET)).expired).toBe(true);
    expect((await decideIdle(await stamped(T + 60 * MIN), T, SECRET)).expired).toBe(true);
    expect((await decideIdle(await stamped(T + 2 * MIN), T, SECRET)).expired).toBe(false); // small clock drift is fine
  });
});
