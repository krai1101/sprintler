# Personal settings

**Entry** `/settings/preferences` from Personal settings in the account menu or Preferences in the settings sidebar

## Profile

Profile shows the account email alongside inline fields for full name, optional title, and optional username. Save and Cancel appear after a field changes. The profile picture opens its upload and removal actions when available. If transactional email is configured, the email edit action sends a verification link to the new address. Organization access lets members leave the selected organization after confirmation. Owners transfer ownership before leaving.

Give the signed-in user control of how the app opens and looks. Preferences apply across organizations in the current browser.

## What to show

- A Preferences heading and a route back to the app.
- **General** includes where to land after sign-in and the default tab when opening a space.
- **Appearance** includes System, Light, and Dark, with System selected by default.

## Acceptance checks

- System responds to changes in the device theme. An explicit Light or Dark choice persists across reload.
- Direct sign-in destination links and links to specific space tabs take precedence over the saved defaults.
- Backlog falls back to Board in a Kanban space. Automatic uses the space’s normal default.
- Controls announce the selected choice and work by keyboard. Organization billing and member settings are on separate screens.

**References** [Circle Preferences](https://circle.lndev.me/lndev-ui/settings/preferences) and [Linear preferences](https://linear.app/docs/account-preferences)
