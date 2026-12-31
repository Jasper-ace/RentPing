# RentPing

Manage rentals. Collect smarter. RentPing is a Philippine-focused rental management SaaS foundation, built with Next.js App Router, TypeScript, Tailwind CSS and Supabase.

## Run locally

Requirements: Node.js 24 LTS (or compatible supported Node version), npm, and a Supabase project for actual authentication and database-backed workspace features.

```powershell
npm install
npm run dev
```

Visit `http://localhost:3000`. The public pages and read-only sample dashboard at `/demo` do not require external credentials. All demo statistics and names are illustrative. A Supabase account is required to use the real dashboard.

## Connect Supabase

The existing RentPing Supabase project is configured; the foundation, account-deletion, and tenant invitation migrations were applied on 2026-12-30 (Asia/Manila). Do not rerun them against that project. `.env.local` contains the project URL and publishable key and is ignored by Git.

1. For a new development project only, create a Supabase project. Do not use a live database containing unrelated application tables.
2. Apply the timestamped migrations in `supabase/migrations/` in order via Supabase CLI or SQL editor, recording the migration history. For local development `supabase/seed.sql` can seed the subscription plan reference data. The hardening migration assumes Supabase's `public.rls_auto_enable()` event-trigger function is present.
3. For a new project, copy `.env.example` to `.env.local` and enter your Supabase Project URL and **publishable key** (the legacy anon key is also accepted). Do not use a service role or secret key.
4. The existing project's Site URL is `http://localhost:3000` and its Auth redirect allowlist contains `http://localhost:3000/auth/callback`, `http://localhost:3000/auth/callback?next=/onboarding`, and `http://localhost:3000/auth/callback?next=/reset-password`. Add the actual HTTPS production URL when deploying.
5. Email/password authentication and email confirmation are enabled in the existing project. Google OAuth is disabled; configure OAuth in Supabase and Google Cloud first, then set `SUPABASE_GOOGLE_AUTH_ENABLED=true` to display Google sign-in. Email link flows use PKCE and should be tested in the browser that initiated the request. Supabase's default email service may restrict recipient addresses; configure production SMTP before opening signup to customers.
6. Restart `npm run dev`, register, verify account, sign in and create your organization. Create a property and up to three units on the Free plan.

## Current scope

**Implemented in source:** public site, FAQ and pricing, demo, auth actions, OAuth callback, protected workspace routing, basic owner onboarding, organization RLS, starter tables, plan reference data and database-side property/unit limits, owner overview, property creation/list/details, unit creation/list, settings readout, responsive navigation, theme switching, account deletion, email-bound tenant invitations, tenant-only portal, rental agreements, invoice and payment history views.

**Not implemented:** manager and super-admin portals, lease editing/termination, automated billing, online payment submission and verification, notification jobs, utilities, maintenance, reports, paid subscription changes, PayMongo, Resend or Semaphore. These are next-phase tasks, not simulated live functionality. Public privacy/terms are development drafts, not launch-ready legal documents.

### Interactive product tour

The owner dashboard welcomes first-time visitors with four personalized, animated chat bubbles. The seven-step walkthrough visits the actual overview, properties, units, tenants and settings screens and demonstrates the theme and navigation controls without submitting forms or modifying rental data. The question-mark help button in the top bar opens or replays the tour; the public demo provides a five-step walkthrough without authentication. Completion or dismissal is remembered per user and role in the current browser's local storage. The tenant guide walks through the tenant rental overview, invoices and account settings.

Typing, motion, spotlighting and placement are implemented in `src/components/tour/` and `src/app/tour.css`. Bubble dimensions follow the visible graphemes, using ResizeObserver and native CSS/Web Animations; the guide observes reduced-motion preferences and provides keyboard dismissal and instant reveals. Geometry tests run with `npm test`, and desktop, tablet and mobile Playwright scenarios run with `npm run test:e2e -- e2e/tour.spec.ts`.

### Portal sign-in

- Landlords: http://localhost:3000/landlord/login (dashboard: /dashboard).
- Tenants: http://localhost:3000/tenant/login (portal: /tenant).
- Both sign-in pages use the same Supabase Auth; access is determined by organization membership, not the selected login page. Supabase stores a persistent, HTTP-only session cookie for the entire site. New tabs in the same browser profile and hostname reuse the session; visiting the homepage or either login/registration page while signed in redirects to the current authorized portal. Accounts with both roles remember the most recently selected portal; invitation and password-reset destinations remain available. Sign-out clears the shared session. Use the same hostname (e.g. localhost, not 127.0.0.1) in all tabs. A tenant with no rental membership sees /tenant/connect until they accept an invitation.

### Connecting a tenant
1. As a landlord, create a property and rental unit, then open **Tenants** in the dashboard.
2. Enter the tenant's email, choose the unit, rental start date and monthly due day. Generate a link and copy it immediately.
3. Share it directly with the tenant. The link is one-time, email-bound, expiring in seven days, and revocable. Only the token hash is stored.
4. The tenant opens the invitation, signs in or registers with the invited email, verifies their email, reviews the rental terms, and accepts. Email verification must complete in the same browser (PKCE).
5. RentPing atomically links the account to the organization/unit and creates a rental agreement; the tenant goes to /tenant. Signing in afterwards also redirects tenant-only accounts there. Owners with a separate tenant membership can switch portals.
6. Tenants can view only their own agreements, issued invoices, and recorded payments. Accepting does not bill rent; online payments are not implemented yet.

Run supabase/tests/tenant_invitations.sql in the development database to verify cross-organization isolation and invitation use. It rolls back all synthetic records.

### Rental inclusions and move-out requests

- In **Rental units**, select a property to see its type-specific amenity checklist, enter the maximum number of people, and create the unit. One active tenant agreement consumes one occupancy slot. Existing units have no inclusions until configured on creation of a new unit.
- Tenants can see the amenities and maximum occupancy under **My rentals**. They can request to leave from their active rental; the agreement remains active while the request is pending.
- Landlords review requests under **Tenants → Leave requests**. Approving ends the agreement immediately (or cancels a future-start agreement); declining keeps it active. Past invoices and payments stay available, and shared units remain occupied until their last active agreement ends.
- **Delete** on an unoccupied rental unit removes it from active lists and plan usage by archiving it. Existing leases and invoices are retained, and outstanding invitation links are revoked. A unit with an active agreement or pending leave request cannot be removed.
- Apply `supabase/migrations/20261231025300_rental_lifecycle.sql` to environments that do not yet have it. `supabase/tests/rental_lifecycle.sql` verifies the lifecycle and authorization using rollback-only fixture records.

### Rental marketplace

- Public catalog: `/marketplace`. Anyone can browse published, available units and filter by location, property type, monthly budget and amenity. No demonstration rentals are inserted into the live marketplace.
- Landlords: open **Rental listings** (`/dashboard/listings`), choose an existing rental unit, create a draft, enter its public location and description, set deposit/advance and due day. Open **Edit details & media** to upload up to five photos (JPG, PNG or WebP, 5 MB each) and optionally one MP4 walkthrough (20 MB maximum). Remove a video before replacing it. Photos and video can be used together or separately; publish when ready. Rent, capacity, occupancy and amenities come from the unit; full or archived units are automatically excluded from the catalog. Unpublish to hide a listing manually.
- Tenants: open **Find rentals**, save favorites or submit an application with a proposed move-in date and optional message. A verified account is required to apply. The **My applications** page tracks decisions and permits withdrawing a pending request.
- Landlords review applications in **Rental listings**. Approval transactionally creates the rental agreement and links the applicant's existing account, subject to current availability and the agreed terms. Rejected and withdrawn requests do not reserve occupancy. A future approved move-in reserves a slot. Existing invitation links still work independently.
- Public listings include only deliberately published rental information, not tenant data or internal property addresses. Photos and videos are stored in private Supabase buckets and served with short-lived signed URLs. Photo and video transfers go directly to Storage using a signed upload instead of sending large files through a Vercel server action. The gallery provides native playback controls and photo selection without autoplay. Use H.264/AAC MP4 for best compatibility; no transcoding or caption generation is performed. Interrupted video uploads can be retried or discarded. Only attach media that is yours to publish; previously issued viewing links can remain usable for up to five minutes after unpublishing.
- Rental inquiries use application messages and landlord replies. Real-time messaging, payment collection, boosted listings and email notification delivery are not implemented here.
- Apply `supabase/migrations/20261231033643_marketplace.sql`, then `supabase/migrations/20261231041057_marketplace_video.sql`, then `supabase/migrations/20261231043437_marketplace_photo_limit.sql` on new environments. All are already applied to the configured RentPing database; do not reapply them there. Run `supabase/tests/marketplace.sql`, `supabase/tests/marketplace_video.sql` and `supabase/tests/marketplace_photo_limit.sql` to verify publication, authorization, applications, occupancy and media access using rollback-only fictional records.

## Validation

```powershell
npm run lint
npm run typecheck
npm test
npm run test:unit
npm run build
npx playwright install chromium webkit
npm run test:e2e
```

Dependency installation and lockfile are now present. Lint, TypeScript, Node tests, Vitest and the production build passed (see `docs/PROGRESS.md`). Supabase SQL tests verified onboarding, organization isolation and plan limits without storing test data; run `supabase/tests/foundation_isolation.sql` on a development project to repeat. Direct HTTP smoke test was blocked by the agent environment's network, and automated browser testing was blocked by the existing development server; full signup and email delivery still need testing. Commit the lockfile in version control.

## Vercel deployment (after validation)

Push the source and generated lockfile to GitHub, import the repository into Vercel as a Next.js project, and set all three environment variables for the deployment environment. Set `NEXT_PUBLIC_SITE_URL` to the canonical HTTPS domain. Configure Supabase Auth redirect URLs, execute migrations against the development/staging project first, and verify organization isolation, email verification and Google auth. Do not deploy real tenant information until production security and privacy checks are complete.

## Documentation

- `docs/ROADMAP.md` — phased roadmap and architecture
- `docs/DATABASE.md` — ER diagram and migration scope
- `docs/PROGRESS.md` — development status and test notes
- `docs/SECURITY.md` — security review checklist
- `docs/API.md` — implemented server actions and data access
