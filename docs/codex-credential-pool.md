# Codex Credential Pool

This fork integrates the credential lifecycle boundary used by
`BFanSYe/K12-Space-Automation` into the existing New API channel control plane.
It does not embed mailbox, SMS, account registration, or anti-bot automation.

## Managed workflow

1. Export authorized Codex OAuth JSON records from the upstream provisioning
   process.
2. Open the channel management page and choose **Import Codex Credentials**.
3. Import one JSON object, an array, a `{ "credentials": [...] }` wrapper, JSON
   Lines, or multiple JSON files.
4. New API creates one Codex channel per `account_id`. Re-imports can either be
   skipped or update the existing channel credential.
5. Existing Codex refresh, usage, auto-disable, routing, audit, and quota
   features manage the imported channels from that point onward.

The accepted record shape follows the K12 `SavedAuthRecord` contract:

```json
{
  "access_token": "...",
  "refresh_token": "...",
  "id_token": "...",
  "account_id": "...",
  "email": "member@example.com",
  "expired": "2026-07-14T12:00:00Z",
  "last_refresh": "2026-07-13T12:00:00Z",
  "disabled": false,
  "type": "codex"
}
```

`chatgpt_account_id` and `expires_at` are accepted as aliases. Missing account,
email, and expiration fields are derived from the access-token JWT when
available. Unknown K12 fields such as `websockets` are ignored.

## API

`POST /api/channel/codex/import` requires the existing
`ChannelSensitiveWrite` administrator permission. The request is limited to 8
MiB and 1,000 records. Import results report created, updated, skipped, and
invalid counts without returning credential values.

## Security boundary

Only import accounts and credentials that the operator is authorized to use.
Credentials remain in the existing channel key storage and are never written to
audit messages. Use TLS for remote administration and protect database backups
as secrets.
