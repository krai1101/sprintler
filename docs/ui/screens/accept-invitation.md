# Accept invitation

**Entry** `/invite/[token]`

Let an invited person join the intended workspace with their invited account.

## What to show

- A Join workspace page with the workspace name when the invitation and session allow it.
- Sign in or Create account for signed-out visitors. Preserve the invitation through authentication and email verification.
- Join for an eligible signed-in visitor. Offer account switching if the signed-in email does not match.
- An explanation and a route back to the app for an expired or revoked invitation. Someone who already joined can open the workspace.

## Acceptance checks

- An eligible invite joins the correct workspace exactly once. Wrong-account and revoked links cannot add membership.
- Billing treats the invitation as a seat only after acceptance.

**Reference** Linear offers account onboarding and workspace joining through emailed invitations. [Linear invite members](https://linear.app/docs/invite-members)
