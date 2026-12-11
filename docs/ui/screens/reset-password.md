# Reset password

**Entry** `/reset-password` from the reset email

Allow someone with a valid reset token to choose a new password.

## What to show

- A new password input with the same length rule as signup, Save password, and a clear completion message with a sign-in link.
- A recovery link to [request a new reset email](forgot-password.md) for expired, invalid, or already used links.
- An inline message when a password fails validation or saving fails.

## Acceptance checks

- A valid link allows one successful reset and returns the user to sign-in.
- An invalid or expired link shows the recovery action. Tokens and passwords never appear in user-visible diagnostics.

**Reference** OWASP covers token expiry, single use, and the return to sign-in after reset. [Forgot Password Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html)
