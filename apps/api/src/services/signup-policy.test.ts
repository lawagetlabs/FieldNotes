import assert from "node:assert/strict";
import test from "node:test";
import { isPasswordSignupAllowed, isPublicSignupAllowed } from "./signup-policy";

test("production blocks public and password registration by default", () => {
  assert.equal(isPublicSignupAllowed("production", undefined), false);
  assert.equal(isPasswordSignupAllowed("production", undefined, undefined), false);
});

test("password signup requires both public signup and its explicit production opt-in", () => {
  assert.equal(isPasswordSignupAllowed("production", "true", undefined), false);
  assert.equal(isPasswordSignupAllowed("production", "true", "true"), true);
  assert.equal(isPasswordSignupAllowed("production", "false", "true"), false);
});

test("development keeps signup enabled unless explicitly disabled", () => {
  assert.equal(isPublicSignupAllowed("development", undefined), true);
  assert.equal(isPasswordSignupAllowed("development", undefined, undefined), true);
  assert.equal(isPasswordSignupAllowed("development", "false", undefined), false);
});
