# Security and production-readiness checklist

- Authenticated server layouts and server actions call Supabase Auth's verified `getUser` endpoint. RLS remains the database-side authorization boundary.
- Public signup does not accept a role. The authenticated `create_workspace` RPC creates an owner of a new separate organization; direct membership writes are not granted.
- Owner-only RLS controls record access; managers and tenants cannot access owner records. Tenant-specific access and manager property-scoping must be implemented and verified before inviting those roles.
- Composite foreign keys stop cross-organization linking. Financial and membership tables have no direct authenticated mutation grant. Future transactional procedures must enforce amount reconciliation and idempotency.
- Plan checks serialize on the organization row; only existing active/grace plans permit inserts within their limits. There is no subscription checkout yet.
- Production: test RLS against two organizations with separate users and anonymous clients, check cross-organization ID injection, test quota races, signup throttling, OAuth review, cookie behavior, CSRF and session expiry. Configure Supabase Auth rate limits and CAPTCHA as appropriate.
- Before uploads: private buckets, signed URLs, content type/size validation and malware handling. Before integrations: provider webhook signature and replay protection, idempotent jobs and provider-specific secrets server-side only.
- Before launch: data protection impact review, accurate privacy notice, consent controls where required, backup/restore testing, data exports and deletion requests, retention policy, security monitoring, incident-response and audit procedures.

This is a foundational implementation, not an independently audited production security system. Do not enter real personal or financial data before completing the checks.
