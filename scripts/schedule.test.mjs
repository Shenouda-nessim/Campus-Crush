// Run with: node --test scripts/schedule.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { lastReveal, nextReveal } from "../app/schedule.js";

const ny = (iso) => Date.parse(iso);

test("reveal is Friday 6 PM New York time (winter, EST = UTC-5)", () => {
  // Tuesday Oct 20 2026 is before the first reveal of the week; the next reveal is Fri Oct 23, 6 PM EDT = 22:00 UTC.
  assert.equal(nextReveal(ny("2026-10-20T15:00:00Z")), ny("2026-10-23T22:00:00Z"));
  // Friday Nov 13 2026, 6 PM EST = 23:00 UTC (after clocks went back on Nov 1)
  assert.equal(nextReveal(ny("2026-11-10T12:00:00Z")), ny("2026-11-13T23:00:00Z"));
});

test("right at the reveal time it counts as revealed; one second earlier it does not", () => {
  const t = ny("2026-11-13T23:00:00Z");
  assert.equal(lastReveal(t), t);
  assert.equal(lastReveal(t - 1000), ny("2026-11-06T23:00:00Z"));
  assert.equal(nextReveal(t), ny("2026-11-20T23:00:00Z"));
});

test("weekend and Monday use the previous Friday", () => {
  assert.equal(lastReveal(ny("2026-11-15T14:00:00Z")), ny("2026-11-13T23:00:00Z")); // Sunday
  assert.equal(lastReveal(ny("2026-11-16T14:00:00Z")), ny("2026-11-13T23:00:00Z")); // Monday
});

test("daylight saving changes keep the reveal at 6 PM local", () => {
  // Fri Mar 12 2027 is EST (23:00 UTC); Fri Mar 19 2027 is EDT (22:00 UTC) after clocks go forward on Mar 14.
  assert.equal(lastReveal(ny("2027-03-13T12:00:00Z")), ny("2027-03-12T23:00:00Z"));
  assert.equal(nextReveal(ny("2027-03-13T12:00:00Z")), ny("2027-03-19T22:00:00Z"));
});
