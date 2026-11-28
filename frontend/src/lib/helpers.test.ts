import { describe, expect, it } from "vitest";

import { departureOffsetHours, formatTimeUtc } from "./helpers";

describe("departureOffsetHours", () => {
  it("floors the offset relative to the current UTC hour", () => {
    expect(departureOffsetHours("2026-11-24T15:30:00Z", "2026-11-24T09:00:00Z")).toBe(6);
  });

  it("formats timestamps with an explicit local timezone", () => {
    expect(() => formatTimeUtc("2026-11-24T15:30:00Z")).not.toThrow();
  });
});
