# Forgot password

**Entry** `/forgot-password`

Request a password reset email.

## What to show

- One labeled email input, Send reset link, and Back to sign in.
- A pending state and a neutral confirmation that an email will arrive if the address can be used to reset a password.
- A retry path for request failures and a link back to sign in after confirmation.

## Acceptance checks

- Existing and unknown addresses receive the same confirmation wording.
- Keyboard submission works and the result is announced to assistive technology.

**Reference** OWASP recommends consistent responses for password reset requests to protect account privacy. [Forgot Password Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html)
