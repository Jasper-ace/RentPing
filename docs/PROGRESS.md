# Development progress — Phase 1

Date: 2026-12-30

## Source implementation
- Initialized Next.js App Router, strict TypeScript, Tailwind CSS, Lucide icons and reusable responsive components.
- Built public pages, separate sample demo, sign-in/register/reset views, OAuth callback, owner onboarding, protected dashboard and initial property/unit creation and viewing.
- Applied the foundation and hardening migrations to the existing RentPing Supabase project. All 15 public tables have RLS enabled; four subscription plans are seeded. Local migration filenames match Supabase migration history.
- Created `.env.local` with only the publishable API key and project URL; confirmed email signups and email confirmation are enabled, anonymous sign-ins disabled, and configured the three localhost Auth callback URLs. Google sign-in is hidden pending provider configuration.
- Created ERD, roadmap, developer instructions, security and API docs, CI config, dependency-free tests, Vitest and Playwright specs.

## Checks executed
- `npm test`: 5 passing tests.
- `npm run test:unit`: 4 passing Vitest tests.
- `npm run lint`: passed, an initial PostCSS warning was addressed.
- `npm run typecheck`: passed.
- `npm run build`: passed with `.env.local`, all 22 routes generated.
- Supabase rollback-based SQL tests passed for owner onboarding, idempotency, quotas, RLS organization isolation, cross-organization references, anonymous access and payment write restrictions. Verified zero test users, organizations, properties and units remained.
- Supabase security advisor: no findings after hardening. Performance advisor: informational unused indexes on the new, empty tables; retained for anticipated query workloads.
- Direct Supabase HTTP smoke test failed because network access from the agent environment was unavailable; the existing local registration page was inspected in the user's browser. Playwright could not start while the user's current local dev server occupied port 3000.

## Remaining
- Retest full signup/email delivery, sign-in, password recovery, and authenticated UI flows in the user's browser. Run Playwright after stopping the existing dev server or configuring a dedicated test port. Verify local Data API access from an unrestricted network.
- Configure Google Cloud OAuth credentials and Supabase Google provider if desired. Set up SMTP for real customer email delivery before launch.
- Implement remaining core MVP phases in ROADMAP.md, review privacy and production policies, then deploy.

No new Supabase project, billing gateway, or paid service was created; no paid plan was enabled. Phase 1 is a foundation, not yet verified as production-ready.

## Marketplace — 2026-12-31

- Added public rental browsing, filters, listing details, favorites, and application tracking; landlord listing drafts, publication, photos, and application decisions; integrated approved applications into the existing tenancy lifecycle.
- Applied migration `20261231033643_marketplace` to the configured Supabase project. The rollback-only marketplace SQL test passed, including public exposure, cross-workspace isolation, acceptance, changed terms, occupancy limits, leave and withdrawal.
- TypeScript, lint, 35 Node tests, and an isolated Next.js production build passed. Playwright used a read-only local fixture with fictional accounts and listings; public browsing and filters, tenant registration/login return, favorites and applications views, landlord edit and confirmation controls, and tablet/mobile overflow checks passed. No real customer data was used. Actual Storage API image upload and real email verification remain to be tested using a dedicated test account.
- Security advisor reported leaked password protection disabled. Review and enable it before a production launch where supported by the project's plan. See https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection.
- No payment provider, real-time chat, paid listing promotion, or notification delivery was added. Source changes have not been deployed.

## Listing video walkthrough — 2026-12-31

- Applied `20261231041057_marketplace_video` to the configured Supabase project. Existing photo records are unchanged. The new private video bucket accepts MP4 files up to 20 MiB; a listing reserves one versioned path and exposes it only after successful attachment to a currently visible listing.
- Added owner video upload, retry, removal and playback; public catalog video labels and an accessible photo/video gallery with native playback, seeking and fullscreen. Video transfer uses an authorized direct Storage upload, avoiding large Next.js request bodies.
- 37 Node tests, TypeScript, lint and isolated production build passed. Both marketplace rollback SQL tests passed; the video test uses synthetic Storage metadata and verifies reservation, one-video enforcement, authorization and publication. No real object was written to live Storage in the test.
- Playwright exercised actual MP4 upload bytes, owner confirmation/playback, tenant photo/video selection and playback, mobile width, rejected invalid file and removal against an isolated fixture. Actual production Storage API upload/delete should still be checked with a dedicated landlord account. Video files are not transcoded and captions are not generated automatically; H.264/AAC MP4 is recommended. Deployment is still pending.

## Photo upload limit — 2026-12-31

- Applied `20261231043437_marketplace_photo_limit`: the private photo bucket now accepts up to 5 MiB per JPG, PNG or WebP file. Existing five-photo count and 20 MiB video limit are unchanged.
- Photo uploads now transfer directly to Storage using scoped signed uploads; the attachment RPC verifies stored size and MIME type. The Next.js action body limit remains small.
- TypeScript, lint, 38 unit tests, rollback SQL boundary/authorization tests, and isolated production build passed. Playwright rejected a 5 MiB + 1 byte file and transferred exactly 5 MiB through a local Storage fixture, then displayed the attached image on the public listing. Actual hosted upload still needs a landlord-account smoke test. Source is not deployed yet.
