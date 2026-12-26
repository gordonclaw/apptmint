import test from "node:test";
import assert from "node:assert/strict";
import { each, planFor } from "./plan.ts";

test("plan follows team size, shops and what they told us", () => {
  const base = { staff: 1, locations: 1, problems: [], hasWebsite: true };
  assert.deepEqual([planFor(base).name, planFor(base).monthly], ["Solo", 9]);
  assert.equal(planFor({ ...base, staff: 4 }).monthly, 29);
  assert.equal(planFor({ ...base, locations: 2 }).name, "Shop");
  const full = planFor({ ...base, staff: 4, problems: ["noshows", "phone"], hasWebsite: false });
  assert.deepEqual([full.monthly, full.upfront, full.extras.length], [49, 150, 2]);
  assert.equal(each(29, 4), "£7.25");
  assert.equal(each(29, 1), "£29");
});
