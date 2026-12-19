# Supabase

Database schema and local settings for BriefReady's optional accounts.

| File | What it does |
| --- | --- |
| `migrations/20261211000000_accounts.sql` | `profiles` and `briefs` tables, indexes, triggers, Row Level Security policies, and `get_shared_brief()` for share links |
| `migrations/20261213000000_work_profile.sql` | Adds the onboarding answers (`work_profile`) to `profiles` and widens the allowed project types |
| `migrations/20261219000000_team_notes_integrations.sql` | Team members and one-time invites (`accept_project_invite()`), the project notes timeline, the private email inbox token, the server-only Notion connection, and a 12,000-character limit for whole conversations |
| `config.jsonc` | Settings for the local Supabase CLI stack (`npx supabase start`). Secrets are read from environment variables, never stored here |

Run the migrations **in order**. Setup steps are in the main [README](../README.md#2-supabase).
