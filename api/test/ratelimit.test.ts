import { describe, expect, it } from "vitest";
import { __resetRateLimitMemory, dailyCount, dailySalt, hashIp, utcDay } from "../src/ratelimit.js";

describe("rate limiting (in-memory fallback)", () => {
  it("hashes IPs with a daily salt and never returns the raw IP", () => {
    const salt = "somesalt";
    const h1 = hashIp("1.2.3.4", salt);
    expect(h1).not.toContain("1.2.3.4");
    expect(h1).toBe(hashIp("1.2.3.4", salt));
    expect(h1).not.toBe(hashIp("1.2.3.4", "othersalt"));
    expect(h1).not.toBe(hashIp("5.6.7.8", salt));
  });
  it("enforces a daily per-hash limit", async () => {
    __resetRateLimitMemory();
    const salt = await dailySalt();
    expect(salt.length).toBe(32);
    expect(await dailySalt()).toBe(salt); // same salt within the day
    const id = hashIp("9.9.9.9", salt);
    expect((await dailyCount("fund-ip", id, 3)).limited).toBe(false);
    expect((await dailyCount("fund-ip", id, 3)).limited).toBe(false);
    expect((await dailyCount("fund-ip", id, 3)).limited).toBe(false);
    expect((await dailyCount("fund-ip", id, 3)).limited).toBe(true);
    expect(utcDay()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
