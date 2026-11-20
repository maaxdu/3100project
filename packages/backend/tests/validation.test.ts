
import assert from "node:assert/strict";
import { test } from "node:test";
import { isUuid } from "../src/validation.mjs";

test("isUuid validates UUID strings", () => {
  assert.equal(isUuid("11111111-1111-4111-8111-111111111111"), true);
  assert.equal(isUuid("AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA"), true);

  assert.equal(isUuid("not-a-uuid"), false);
  assert.equal(isUuid(""), false);
  assert.equal(isUuid(123), false);
  assert.equal(isUuid(null), false);
  assert.equal(isUuid(undefined), false);
});

