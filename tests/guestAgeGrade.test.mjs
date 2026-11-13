import assert from "node:assert/strict";
import { test } from "node:test";
import { formatAgeGrade } from "../src/utils/ageGrade.js";

test("guest age group and level render as 30C", () => {
  assert.equal(formatAgeGrade({ guestAgeGroup: "30대", level: "C" }), "30C");
  assert.equal(formatAgeGrade({ guest_age_group: "20대", member_level: "D" }), "20D");
  assert.equal(formatAgeGrade({ guestAgeGroup: "40대", level: "B" }), "40B");
});

test("existing guest without age never receives an invented age", () => {
  assert.equal(formatAgeGrade({ level: "C", memberType: "게스트" }), "C");
  assert.equal(formatAgeGrade({ level: "C", member_type: "guest", birth_year: 1996 }), "C");
  assert.equal(formatAgeGrade({ guestAgeGroup: "", level: "" }), "");
});

test("regular member can display age band derived from birth year", () => {
  const year = new Date().getFullYear() - 36;
  assert.equal(formatAgeGrade({ birthYear: String(year), level: "A" }), "30A");
});

test("explicit guest band takes precedence over birth year", () => {
  assert.equal(formatAgeGrade({ guestAgeGroup: "40대", birthYear: "2001", level: "B" }), "40B");
});
