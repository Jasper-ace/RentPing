# Foundation API

The app uses Next.js Server Actions and Supabase authenticated queries rather than exposing a separate custom public REST API.

| Action | Input | Authentication / effect |
|---|---|---|
| `register` | fullName, email, password | Creates Supabase account; verify email |
| `signIn` | email, password | Creates authenticated session |
| `googleSignIn` | none | Redirects to configured Google OAuth |
| `GET /auth/callback` | code, optional approved next path | Exchanges PKCE code; allowed local redirect only |
| `forgotPassword` | email | Requests reset email; neutral response |
| `resetPassword` | password | Authenticated password update |
| `logout` | none | Destroys session |
| `createWorkspace` | ownerName, businessName, optional first property and instructions | Authenticated; atomic RPC, idempotent per initial owner |
| `addProperty` | name, kind, address | Owner only; RLS and insert quota |
| `addUnit` | property_id, name, capacity, rent | Owner only; same-org FK, centavos, insert quota |

Row-level access is enforced in PostgreSQL, not by user-supplied organization IDs. Server actions derive the active organization from the verified user. Direct invoice, payment and membership writes are intentionally unavailable until the transactional modules have been implemented.
