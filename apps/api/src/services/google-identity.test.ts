import assert from "node:assert/strict";
import test from "node:test";
import { HttpError } from "../middleware/errors";
import { resolveGoogleAccount } from "./google-identity";

test("Google sign-in refuses to auto-link an existing account by email", () => {
  assert.throws(
    () => resolveGoogleAccount(null, { id: "email-account", googleSubject: null }),
    (error) => error instanceof HttpError && error.status === 409
  );
});

test("Google sign-in selects only the account with the matching Google subject", () => {
  const subjectAccount = { id: "google-account", googleSubject: "google-subject" };
  const differentEmailAccount = { id: "email-account", googleSubject: "another-subject" };

  assert.equal(resolveGoogleAccount(subjectAccount, differentEmailAccount), subjectAccount);
  assert.equal(resolveGoogleAccount(null, null), null);
});
