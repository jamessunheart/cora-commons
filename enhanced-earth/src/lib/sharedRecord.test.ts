import assert from "node:assert/strict";
import test from "node:test";
import { sharedRecordTokenOk } from "./sharedRecordMirror.ts";

test("the Shared Record mirror rejects a missing or wrong owner token", () => {
  const previous = process.env.SHARED_RECORD_TOKEN;
  delete process.env.SHARED_RECORD_TOKEN;
  assert.equal(sharedRecordTokenOk("Bearer anything"), false);
  process.env.SHARED_RECORD_TOKEN = "owner-token-for-test";
  assert.equal(sharedRecordTokenOk(null), false);
  assert.equal(sharedRecordTokenOk("Bearer wrong"), false);
  assert.equal(sharedRecordTokenOk("Bearer owner-token-for-test"), true);
  if (previous === undefined) delete process.env.SHARED_RECORD_TOKEN;
  else process.env.SHARED_RECORD_TOKEN = previous;
});
