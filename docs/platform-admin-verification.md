# Platform administration and landlord identity review

## Local access

- `npm run dev`
- Admin: http://localhost:3000/admin/login
- Landlord: http://localhost:3000/dashboard/verification

Super admins are explicitly provisioned by a trusted Supabase operator, never through public signup. A separate confirmed account without workspace memberships is recommended. The operator adds its verified auth user ID to `private.platform_admins` and assigns the dedicated `admin` account portal. These grants are privileged operations; do not embed a service-role key or admin credentials in the frontend. Any explicitly authorized dual-role account keeps its existing portal and cannot review its own workspace. The admin signs in with their password then enrolls or verifies a TOTP authenticator. If an authenticator is lost, a trusted operator must verify the administrator through an independent channel and arrange secure recovery in Supabase Auth.

## Workflow

1. Owner submits a redacted government ID image (JPEG or PNG, at most 2 MiB).
2. An authenticated, MFA-verified administrator opens the pending request and inspects the document.
3. Admin approves or rejects. Approval requires opening the evidence; rejection and revocation require a reason. An admin may revoke a previous approval.
4. An identity-reviewed badge appears on approved workspaces' public listings while the applicant remains an owner.
5. Evidence is removed on resolution or withdrawal; retry failed deletion through the request. Decision records and audit events remain; accounts with unremoved evidence must resolve it before deletion.

This is a manual identity review only, not automated KYC, property-ownership verification, payment-gateway onboarding, or a guarantee of landlord conduct. No payment integration is enabled. The admin directory is read-only; no account deletion or suspension is exposed through the admin UI.

## Privacy

The privacy notice is a development draft. Use fictional documents during testing. Before accepting actual identity documents, finalize the privacy notice, legal basis, retention and deletion procedures, reviewer training, and a documented fallback for cleanup failures. Do not copy ID numbers into decision notes. Evidence is kept in a private bucket; access by reviewers is audited, requires an MFA session, and the viewer sends no-store responses. The application normalizes uploaded images and removes embedded metadata.

## Tests

Apply migrations in order on nonproduction projects. Run `npm run typecheck`, `npm run lint`, `npm test` and `npm run test:admin-verification`. The browser suite uses fictional fixtures and simulated Auth/MFA (no real ID uploads); validate a dedicated real admin's MFA enrollment after provisioning before allowing production reviews.
## Password recovery

For the hosted Supabase project, set the Reset password email template to the contents of `supabase/templates/password-recovery.html` (subject: Reset your RentPing password). This template contains a six-digit Auth recovery OTP rather than a one-time verification URL, so email link scanners and a different browser cannot consume or break the recovery link. Request a fresh code from /forgot-password, verify it at /recover-password, then choose a new password. Supabase verifies the code server-side and enforces expiry and one-time use; admin authentication still requires MFA.
