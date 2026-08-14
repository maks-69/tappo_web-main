# Tappo database migrations

The `migrations` directory is the source of truth for the Tappo application
schema and database authorization rules.

- `20260814140304_initial_schema_snapshot.sql` is an idempotent baseline of the
  live application tables, indexes, grants, and legacy policies captured on
  2026-08-14.
- `20260814140308_harden_rls_and_privileges.sql` replaces the legacy policies
  with the owner/public/server model used by the current application.
- `tests/rls_access_matrix.sql` verifies guest, user A, user B, and public-page
  behavior inside a transaction that is always rolled back.

## Access model

- Public visitors can read only the columns required to render public pages,
  blocks, and resolve NFC codes.
- Authenticated users can read and change only pages, blocks, and NFC tags they
  own. They can read only their own analytics and review snapshots.
- Leads and analytics writes are server-only through the existing API routes
  and the Supabase service role.
- The client-side session check remains a navigation/UX guard. Authorization is
  enforced by Postgres RLS and table/column privileges.

`/api/yandex/sync` is intentionally outside the scope of these migrations and
was not changed.

