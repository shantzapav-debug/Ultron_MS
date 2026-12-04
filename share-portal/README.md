# Ultron invite gate

Share Ultron with friends using **one-time invite codes**.

1. Friend opens the public gate URL and redeems a code with their email.
2. That code is permanently used and bound to that email — resharing fails.
3. You mint codes at `/admin` with `INVITE_ADMIN_SECRET`.
4. `/admin` list shows who redeemed what.

## Secrets (set in Cursor app Secrets)

| Name | Purpose |
| --- | --- |
| `INVITE_ADMIN_SECRET` | Mint / list invites |
| `SESSION_SIGNING_SECRET` | Sign browser sessions after redeem |
| `ULTRON_BASE_URL` | Hosted Ultron alias URL (after `agent-sdk deploy`) |
| `ULTRON_ALIAS_TOKEN` | Alias token from first deploy (never share with friends) |

Friends never see the Ultron alias token. Only your one-time codes.
