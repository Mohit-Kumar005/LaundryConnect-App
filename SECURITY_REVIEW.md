# Security Review — Helper Functions Executable by Signed-in Users

Reviewed the 4 open warnings about database helper functions granted
`EXECUTE` to `authenticated` (and in one case `anon`). Verdict for each below.

## 1. `public.has_role(uuid, app_role)` — SAFE
- `STABLE SECURITY DEFINER`, `SET search_path = public`.
- Read-only `EXISTS` lookup on `user_roles`; returns only a boolean.
- Takes an arbitrary `_user_id`, but only reveals whether a user holds a role —
  no PII, no writes. Required by RLS policies across the schema.
- Not exploitable: no parameters are interpolated into SQL (language `sql`
  with typed args), and it cannot escalate privileges.

## 2. `public.owns_vendor(uuid)` — SAFE
- `STABLE SECURITY DEFINER`, fixed `search_path`.
- Returns a boolean for "does the current user own this vendor" using
  `auth.uid()` — the caller cannot impersonate another user.
- Read-only; used by RLS policies.

## 3. `public.can_access_order(uuid)` — SAFE
- `STABLE SECURITY DEFINER`, fixed `search_path`.
- Boolean access check scoped to `auth.uid()` (customer, owning vendor,
  assigned delivery partner, or admin). `EXECUTE` revoked from `PUBLIC`/`anon`.
- Read-only; reveals nothing beyond what RLS already allows the caller to see.

## 4. `public.vendor_slot_load(uuid, date)` — SAFE
- `STABLE SECURITY DEFINER`, fixed `search_path`.
- Returns aggregated per-slot booking counts for a vendor/date — no customer
  data, no order details. Granted to `anon` intentionally so the public
  checkout slot picker works; the exposed data (remaining capacity) is
  business-public by design.
- Read-only aggregate; not exploitable.

## Common hardening already in place
- All four are `LANGUAGE sql STABLE` with typed parameters (no SQL injection
  surface) and explicit `SET search_path = public` (no search-path hijack).
- None perform writes; authorization for mutations is enforced by RLS policies
  and server functions, not by these helpers.

No code changes were required; the warnings are documented as safe.
