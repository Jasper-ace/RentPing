# Navigation performance

## What changed

- Landlord workspace membership, organization details, and the tenant-membership flag are loaded by one embedded, RLS-protected Supabase query.
- Authenticated server renders share verified user/workspace lookups via React request-scoped memoization. No cross-user/server-persistent cache is introduced.
- The proxy uses Supabase's verified access-token claims and refreshes sessions as required; protected pages and mutations still call `getUser()` and check membership.
- Production navigation fully prefetches the likely Overview/Properties destination and intentionally hovered/focused sidebar links. Unprefetched dynamic pages remain fresh; prefetched payloads expire after 30 seconds. Server mutations continue to revalidate affected routes.
- Loading skeletons and pending link indicators provide feedback without hiding navigation. Reduced-motion settings are respected.

The existing organization membership foreign key, RLS policies and lookup indexes were verified; no database migration or paid service was needed.

## Repeatable local benchmark

From the project root:

```powershell
npm run benchmark:navigation
```

The script builds an isolated production app, runs it with fictional data on ports 3173/3174, simulates a 120 ms delay per Supabase request, and writes timings to `test-results/navigation-current.json`. It does not use your Supabase credentials or customer data. It uses installed Chrome on Windows, Playwright Chromium otherwise, or a custom `CHROME_PATH`. If necessary install browsers with `npx playwright install chromium`.

## Measured results (three runs, median)

| Metric | Before | After |
| --- | ---: | ---: |
| Cold authenticated Properties page | 666 ms | 529 ms |
| Supabase requests on cold page | 6 | 4 |
| Dashboard to Properties after warm prefetch | 683 ms | 31 ms |
| Supabase requests after warm navigation click | 5 | 0 |

These results are from the controlled local fixture with symmetric JWT signing (remote authentication fallback). Warm results depend on the destination having finished prefetching, and include only time after the click; prefetch performs its requests beforehand. Actual timings vary with network latency, account size, and environment.

Next.js automatic prefetching is a production-mode optimization. When testing real navigation speed locally, stop the development server first, then run:

```powershell
npm run build
npm start
```

Development mode includes on-demand compilation and may still be slower on a page's first visit.
