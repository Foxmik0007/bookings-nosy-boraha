import { describe, expect, it } from "vitest";
import {
  datesOverlap,
  eachDateInRange,
  isBookingWindowValid,
  isIsoDate,
  rentalDays,
} from "@/app/lib/dates";

describe("rentalDays", () => {
  it("counts both the first and last day", () => {
    expect(rentalDays("2027-01-10", "2027-01-10")).toBe(1);
    expect(rentalDays("2027-01-10", "2027-01-12")).toBe(3);
  });
  it("crosses months, years and DST changes", () => {
    expect(rentalDays("2027-01-30", "2027-02-02")).toBe(4);
    expect(rentalDays("2026-12-30", "2027-01-02")).toBe(4);
    expect(rentalDays("2027-03-27", "2027-03-29")).toBe(3); // EU DST
    expect(rentalDays("2027-03-13", "2027-03-15")).toBe(3); // US DST
  });
  it("handles leap years", () => {
    expect(rentalDays("2028-02-28", "2028-03-01")).toBe(3);
  });
});

describe("isBookingWindowValid", () => {
  const now = new Date(2027, 0, 15, 14, 30); // 15 Jan 2027, afternoon
  it("accepts today through one year ahead", () => {
    expect(isBookingWindowValid("2027-01-15", "2027-01-15", now)).toBe(true);
    expect(isBookingWindowValid("2027-06-01", "2028-01-15", now)).toBe(true);
  });
  it("rejects past dates, reversed ranges and > 1 year", () => {
    expect(isBookingWindowValid("2027-01-14", "2027-01-16", now)).toBe(false);
    expect(isBookingWindowValid("2027-02-10", "2027-02-01", now)).toBe(false);
    expect(isBookingWindowValid("2027-06-01", "2028-01-16", now)).toBe(false);
  });
  it("rejects malformed or impossible dates", () => {
    expect(isBookingWindowValid("2027-1-20", "2027-01-21", now)).toBe(false);
    expect(isBookingWindowValid("2027-02-30", "2027-03-01", now)).toBe(false);
    expect(isIsoDate("2027-02-30")).toBe(false);
  });
});

describe("datesOverlap / eachDateInRange", () => {
  it("treats ranges as inclusive", () => {
    expect(datesOverlap("2027-01-10", "2027-01-12", "2027-01-12", "2027-01-14")).toBe(true);
    expect(datesOverlap("2027-01-10", "2027-01-12", "2027-01-13", "2027-01-14")).toBe(false);
    expect(datesOverlap("2027-01-01", "2027-01-31", "2027-01-10", "2027-01-11")).toBe(true);
  });
  it("lists every day in a range", () => {
    expect(eachDateInRange("2027-01-30", "2027-02-02")).toEqual([
      "2027-01-30", "2027-01-31", "2027-02-01", "2027-02-02",
    ]);
  });
});
