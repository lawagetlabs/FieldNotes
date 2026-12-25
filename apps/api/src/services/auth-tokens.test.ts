import assert from "node:assert/strict";
import test from "node:test";
import { AUTH_TOKEN_LIFETIME_MS, createAuthToken, hashAuthToken } from "./auth-tokens";
import { passwordResetEmailTemplate, verificationEmailTemplate } from "./auth-email";

test("auth tokens are random, hashed, and expire after 30 minutes", () => {
  const now = new Date("2026-01-01T00:00:00.000Z");
  const first = createAuthToken(now);
  const second = createAuthToken(now);

  assert.notEqual(first.token, second.token);
  assert.notEqual(first.tokenHash, first.token);
  assert.equal(first.tokenHash, hashAuthToken(first.token));
  assert.equal(first.expiresAt.getTime() - now.getTime(), AUTH_TOKEN_LIFETIME_MS);
});

test("transactional email templates include plain text and escape HTML values", () => {
  const verification = verificationEmailTemplate("<Reporter>", "https://fieldnotes.test/verify?token=abc");
  const reset = passwordResetEmailTemplate("<Reporter>", "https://fieldnotes.test/reset?token=def");

  assert.match(verification.text, /<Reporter>/);
  assert.match(verification.html, /&lt;Reporter&gt;/);
  assert.doesNotMatch(verification.html, /<Reporter>/);
  assert.match(reset.text, /https:\/\/fieldnotes\.test\/reset\?token=def/);
  assert.match(reset.html, /href="https:\/\/fieldnotes\.test\/reset\?token=def"/);
});
