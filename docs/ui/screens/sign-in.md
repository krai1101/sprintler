# Sign in

**Entry** `/sign-in`

Return someone to Sprintler or the page that brought them here.

## What to show

- Email, password, Sign in, Forgot password, and Create account.
- Accurate pending, invalid credentials, and verification-required states. Keep the email field so a user can correct an error.
- A single form using password-manager autofill and normal keyboard submission.

## Acceptance checks

- After signing in from an invitation or an issue link, the user resumes the permitted destination. Regular sign-in opens the appropriate [workspace entry](workspaces.md).
- Destination validation confines redirects to the app. The sign-in form and error text are usable with a keyboard.

**Reference** Linear documents workspace entry and pending invitations as routes a signed-in user can resume. [Linear login methods](https://linear.app/docs/login-methods)
