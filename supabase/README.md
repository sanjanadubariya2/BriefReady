# Supabase

Database schema and local settings for BriefReady's optional accounts.

| File | What it does |
| --- | --- |
| `migrations/20261211000000_accounts.sql` | `profiles` and `briefs` tables, indexes, triggers, Row Level Security policies, and `get_shared_brief()` for share links |
| `migrations/20261213000000_work_profile.sql` | Adds the onboarding answers (`work_profile`) to `profiles` and widens the allowed project types |
| `migrations/20261219000000_team_notes_integrations.sql` | Team members and one-time invites (`accept_project_invite()`), the project notes timeline, the private email inbox token, the server-only Notion connection, and a 12,000-character limit for whole conversations |
| `migrations/20261220000000_api_grants.sql` | Explicit table privileges for `authenticated` and `service_role`. Newer Supabase projects don't grant new tables automatically; without this every signed-in request fails with `42501 permission denied`. RLS still decides which rows each user can reach |
| `migrations/20261221000000_email_send_updates_notion_sync.sql` | Gmail (send-only) connection columns, `project_updates` (email changes waiting for approval; people can only change their status), the `sent` note kind, and `notion_pages` (one page per project, so re-syncing never duplicates) |
| `config.jsonc` | Settings for the local Supabase CLI stack (`npx supabase start`). Secrets are read from environment variables, never stored here |

Run the migrations **in order**. Setup steps are in the main [README](../README.md#2-supabase).
