import { HttpError } from "../middleware/errors";

type GoogleIdentityAccount = {
  id: string;
  googleSubject: string | null;
};

export function resolveGoogleAccount<T extends GoogleIdentityAccount>(
  accountBySubject: T | null,
  accountByEmail: T | null
): T | null {
  if (accountBySubject) return accountBySubject;
  if (accountByEmail) {
    throw new HttpError(409, "An account already exists for this email; sign in with that account before linking Google");
  }
  return null;
}
