import { describe, expect, it } from "vitest";
import { analyticsScript, ANALYTICS_SETUP } from "./analytics";

type Event = { type: string; url: string };

function filter() {
  const window: { va?: (...args: unknown[]) => void; vaq?: IArguments[] } = {};
  new Function("window", ANALYTICS_SETUP)(window);
  expect(window.vaq?.[0][0]).toBe("beforeSend");
  return window.vaq![0][1] as (event: Event) => Event | null;
}
const view = (path: string) => filter()({ type: "pageview", url: `https://shop.example${path}` });

describe("analytics", () => {
  it("never counts private pages", () => {
    for (const path of ["/orders/KW-001001?t=secret", "/account", "/account/orders/KW-001001", "/auth/confirm?token_hash=x", "/admin/orders"]) {
      expect(view(path)).toBeNull();
    }
  });

  it("removes query strings from the rest", () => {
    expect(view("/shop?q=pan#top")?.url).toBe("https://shop.example/shop");
    expect(view("/authentic-pans")?.url).toBe("https://shop.example/authentic-pans");
  });

  it("only loads a script from this site", () => {
    expect(analyticsScript("/abc123/script.js")).toBe("/abc123/script.js");
    for (const bad of [undefined, "", "https://evil.example/x.js", "//evil.example/x.js", "script.js"]) {
      expect(analyticsScript(bad)).toBeNull();
    }
  });
});
