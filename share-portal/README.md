# Ultron invite gate

Express app (`server.ts`) with **one-time invite codes** for sharing Ultron.

- Home page loads even when secrets are unset.
- Mint at `/admin` with `INVITE_ADMIN_SECRET`.
- Each code redeems once and binds to email.

## Secrets (never commit)

| Name | Purpose |
| --- | --- |
| `INVITE_ADMIN_SECRET` | Mint / list (min 16 chars) |
| `SESSION_SIGNING_SECRET` | Session cookies (min 24 chars) |
| `ULTRON_BASE_URL` | Hosted Ultron URL |
| `ULTRON_ALIAS_TOKEN` | Hosted Ultron alias token |

Local: `export` secrets, then `npm start`.
