import { describe, expect, it } from "vitest";
import { formatRoomTime } from "./dailyApi.js";

describe("compact room schedule in Pacific time", () => {
  it.each([
    ["2026-11-29T18:30:00Z", "Sunday - 11:30am PT"],
    ["2026-11-29T19:00:00Z", "Sunday - 12:00pm PT"],
    ["2026-11-30T06:45:00Z", "Sunday - 11:45pm PT"],
    ["2026-11-30T07:00:00Z", "Monday - 12:00am PT"],
    ["2026-01-04T19:30:00Z", "Sunday - 11:30am PT"],
    ["2026-03-08T10:30:00Z", "Sunday - 3:30am PT"],
  ])("formats %s as %s using the existing Pacific clock rules", (value, expected) => {
    expect(formatRoomTime(value)).toBe(expected);
  });
});
