# RentPing implementation roadmap

## Architecture
Next.js App Router hosts public pages, authenticated server-rendered routes, and Server Actions. Supabase Auth issues sessions; PostgreSQL is the source of truth. Browser clients never receive service-role credentials. RLS is enforced even for direct API requests. Each tenant-owned row carries organization_id and cross-table references include organization_id. Supabase Storage, payment and notification providers will be integrated only in later phases after configuration and review.

## Priorities
1. **Foundation:** responsive design, public site, demo, authentication, organization creation, onboarding, role model, RLS, protected owner workspace, plan definitions and core schema.
2. **Core MVP:** property and unit CRUD, tenant registration/invitation, lease lifecycle, recurring invoice generation, proof storage and transactional payment approvals, tenant portal.
3. **Monetization and automation:** subscription renewals, usage enforcement, email reminders, background jobs, notification history, reports.
4. **Advanced:** utility meter billing, maintenance, expenses, manager assignments, admin, SMS, exports.
5. **Production readiness:** integration, security and isolation tests, WCAG audit, rate limits, monitoring, backup/restore, deployment, privacy review.

## Security decisions
- Owner membership is created atomically with organization via an authenticated, least-privilege RPC; client cannot self-assign roles.
- Owner queries scope by organization; RLS is the enforcement layer. Manager privileges are intentionally withheld until assignment policies exist. Tenant records may only expose the user's own profile and bills; tenant portal not yet enabled.
- Money is stored as integer centavos. No screenshot verifies a payment. Financial changes must use transaction-safe RPCs in phase 2, not arbitrary client writes.
- No live provider credentials, paid services, or fake production metrics. Demo is visibly separate from authenticated workspaces.
- Initial UI uses custom reusable Tailwind/CSS components and inline CSS charts. shadcn/ui, Recharts, Framer Motion and React Hook Form are deferred until dependencies are available and the core interactions are expanded.
