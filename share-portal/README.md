# Ultron invite gate

Share Ultron with friends using **one-time invite codes** (Next.js app for Cursor hosting).

1. Friend opens the public gate URL and redeems a code with their email.
2. That code is permanently used and bound to that email — resharing fails.
3. You mint codes at `/admin` with `INVITE_ADMIN_SECRET`.
4. `/admin` list shows who redeemed what.

The home page loads even when secrets are not set yet. Admin / redeem / chat need secrets.

## Secrets (Cursor app Secrets — never commit values)

| Name | Purpose |
| --- | --- |
| `INVITE_ADMIN_SECRET` | Mint / list invites (min 16 chars) |
| `SESSION_SIGNING_SECRET` | Sign browser sessions after redeem (min 24 chars) |
| `ULTRON_BASE_URL` | Hosted Ultron alias URL (after deploy) |
| `ULTRON_ALIAS_TOKEN` | Alias token from first deploy (never share) |

Local: `export` the secrets, then `npm run dev`.
