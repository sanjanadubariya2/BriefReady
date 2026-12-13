# BriefReady

**Know what you're agreeing to before you quote.**

Clients rarely send a real brief. They send *"Need a modern website quickly, something like Etsy"* on chat, or a three-line email. BriefReady reads that message and sorts every point into:

- **Confirmed:** what the client actually said, quoting their exact words
- **Unclear:** words that can mean many things ("modern", "ASAP", "premium", "like Etsy")
- **Missing:** decisions you need before you can quote, which the message never mentions

Then it writes the reply that asks the right questions, most important first. When the client answers, paste their reply and BriefReady shows what's now settled, until the project is ready to quote.

No account is needed to try it. Sign in (email link or Google) to save projects, share a read-only link and keep your settings.

Built by **Team BitCrew** for the TryHackingMe Hackathon.

---

## Contents

- [Who it's for](#who-its-for)
- [Features](#features)
- [How it works](#how-it-works)
- [Tech stack](#tech-stack)
- [Run it locally](#run-it-locally)
- [Setup guides](#setup-guides): Gemini API key, Supabase, Google sign-in, SMTP, Vercel
- [Project structure](#project-structure)
- [Testing](#testing)
- [Security and privacy](#security-and-privacy)
- [Coming next](#coming-next)
- [Known limits](#known-limits)
- [Disclosures](#disclosures)
- [Licence](#licence)

---

## Who it's for

Anyone who gets vague requests and has to turn them into a scope or a quote. A short onboarding (`/welcome`) asks what you do, and BriefReady adapts the checks, the flags and the reply to you.

| You are | BriefReady also checks |
| --- | --- |
| Web & app developer | Tech stack, logins, hosting, integrations |
| UI/UX & product designer | Screen count, breakpoints, design system, revision limits |
| Graphic & brand designer | File formats, brand guidelines, usage rights |
| Writer & content creator | Word count, tone, SEO keywords, source material |
| Video editor & motion designer | Aspect ratio, duration, music licensing, subtitles |
| No-code & automation builder | Accounts and access, edge cases, data ownership |
| Marketing, PR & social | Ad budget, audience, posting schedule, sign-off |
| In-house team (IT, design, data, ops) | Metrics, date ranges, data sources, approvals (no budget) |
| Events & production | Guest count, venue, vendor responsibilities |
| Consultant or coach | Engagement goals, success measures |

The onboarding also asks:
- **How you work:** solo, agency or studio, in-house, or student.
- **Your rules:** minimum budget, usual notice period and included revisions.
- **Your voice:** friendly or formal, plus a sign-off.

Every missing point also says *why* it matters, which helps students and new freelancers.

## Features

**Review a request**
- Paste a message, or try a sample for your role. 15 project types: website, online store, mobile app, logo or brand, UI/UX design, graphics and decks, content, video, automation, marketing campaign, data and reports, event, consulting, bug fix, other.
- Every Confirmed and Unclear point quotes the client's words, highlighted in the original message.
- A **"ready to quote" meter** shows how many must-have decisions are settled.

**Flags from your rules.** A "Breaks your rules" panel warns you about:
- a budget below your minimum, or no budget yet
- a deadline that has already passed, or one tighter than your usual notice
- rush requests ("ASAP", "urgent")
- unlimited revisions, or more revisions than you include

**Reply to the client**
- **The reply:** a drafted message that plays back what you understood, offers choices for unclear points and asks for what's missing.
- **Your voice:** "I" or "we", "quote" or "start" for in-house teams, your usual terms and your sign-off.
- **Sending:** open it as an email draft or copy it. Nothing is ever sent for you.

**Follow the conversation**
- **Client replied:** paste the client's answer, and a *What changed* panel shows which points it settled. Questions already answered are not asked again.
- **Export:** download a printable scope sheet (PDF via print) or the brief as Markdown.

**Accounts (optional)**
- **Sign in:** with an email link or Google.
- **Projects:**
  - **History:** saved projects with search, sort, rename, duplicate and delete. Edits save automatically.
  - **Share:** a read-only link you can turn off at any time.
- **Account page:** edit your work profile, export all your data as JSON, delete all briefs or delete the account.
- **Without Supabase:** if it isn't configured, account features switch off and the guest flow works as normal.

**Works without AI.** With no API key, or if the AI fails, a rules engine still produces the review, clearly labelled "Basic analysis".

## How it works

```
Browser --POST /api/analyze--> API route (validate input, rate limit)
                                  |
             +--------------------+--------------------+
             |                                         |
     Rules engine (always runs)              AI extraction (Gemini)
     vague terms, dates, money,              findings + exact quotes,
     counts, keywords                        your work profile as context
             |                                         |
             +---------------> Quote validator <-------+
                               - the quote must appear in the message
                               - vague words or invented numbers -> Unclear
                                  |
                       Checklist for project type + your role -> Missing
                                  |
                       Questions, brief, flags from your rules -> Browser
```

**The AI never decides what is Confirmed.** It only reports findings with quotes. The server drops any finding whose quote isn't in the message, downgrades vague or invented values to Unclear, and builds the gaps, questions, flags and reply itself. If the AI times out (20 s) or errors, the rules engine result is used.

## Tech stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router), React 19, TypeScript |
| Styling | Tailwind CSS 4, fonts via `next/font` (Newsreader, Geist, Caveat) |
| AI | Vercel AI SDK 7 with Google Gemini (`gemini-2.5-flash`). OpenAI, Anthropic and Groq also supported |
| Validation | Zod 4 on every API input and database write |
| Dates | chrono-node |
| Accounts and database | Supabase Auth and Postgres with Row Level Security, via `@supabase/ssr` |
| Rate limiting | Upstash Redis (optional), in-memory fallback |
| Tests | Vitest |
| Hosting | Vercel |

---

## Run it locally

**You need:** Node.js 20.9 or newer (`node -v`), npm and git.

```bash
git clone https://github.com/<your-github-user>/briefready.git
cd briefready
npm install

cp .env.example .env.local      # Windows PowerShell: Copy-Item .env.example .env.local
# open .env.local and set GOOGLE_GENERATIVE_AI_API_KEY (optional, see below)

npm run dev
```

Open http://localhost:3000 and click **Try a sample**. Under the result title you'll see **AI-read, checked against the client's words** when the AI is working, or **Basic analysis (rules only)** when it isn't.

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server with hot reload |
| `npm test` | All tests, with no AI calls and no cost |
| `npm run golden` | Runs the golden set against the real model (uses your key) |
| `npm run build` then `npm start` | Production build and server |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript checks |

### Environment variables

All variables are listed in [`.env.example`](.env.example).

| Variable | Needed for | Notes |
| --- | --- | --- |
| `GOOGLE_GENERATIVE_AI_API_KEY` | AI mode | Without it the app runs rules-only |
| `LLM_MODEL` | No | Override the model (default `gemini-2.5-flash`) |
| `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` / `GROQ_API_KEY`, `LLM_PROVIDER` | No | Use another provider instead |
| `DISABLE_AI` | No | `true` forces rules-only mode, to demo the fallback |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | No | Rate limits shared across serverless instances |
| `NEXT_PUBLIC_SUPABASE_URL` | Accounts | Supabase project URL. Leave blank for guest-only |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Accounts | Publishable key (`sb_publishable_…`), safe in the browser |
| `SUPABASE_SERVICE_ROLE_KEY` | Deleting an account | Secret key (`sb_secret_…`). Server-only. **Never** prefix it with `NEXT_PUBLIC_` |

---

## Setup guides

Do them in this order. Steps 2 to 4 are only needed for accounts. The app works without them.

1. [Gemini API key](#1-gemini-api-key)
2. [Supabase](#2-supabase)
3. [Google sign-in](#3-google-sign-in-sso)
4. [Email sign-in with your own SMTP](#4-email-sign-in-with-your-own-smtp)
5. [Deploy to Vercel](#5-deploy-to-vercel), then finish the links in steps 2 to 4

### 1. Gemini API key

1. Go to https://aistudio.google.com/apikey and click **Create API key**.
2. Put it in `.env.local`:
   ```env
   GOOGLE_GENERATIVE_AI_API_KEY=your-key
   ```
3. Restart `npm run dev`. The result should now say **AI-read, checked against the client's words**.

> **Before judging:** on the free tier, Google may use API inputs to improve its products. If you turn on billing for the key (paid tier), it doesn't. Set a monthly budget in Google Cloud, and keep the key valid until judging ends.

### 2. Supabase

1. Create a free project at https://supabase.com. Pick a region near your users, for example Mumbai.
2. Run the migrations **in order** under **SQL Editor → New query → paste → Run**:
   1. `supabase/migrations/20261211000000_accounts.sql`: tables, Row Level Security and share links
   2. `supabase/migrations/20261213000000_work_profile.sql`: onboarding answers
3. **Project Settings → API Keys:** copy the Project URL, the **publishable** key and the **secret** key into `.env.local`:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   SUPABASE_SERVICE_ROLE_KEY=sb_secret_...
   ```
4. **Authentication → URL Configuration:**
   - **Site URL:** `http://localhost:3000` for now. Change it to your Vercel URL after step 5.
   - **Redirect URLs:** add `http://localhost:3000/**`. Add your Vercel URL after step 5.
5. Restart `npm run dev`. A **Sign in** button appears in the header.

<details>
<summary>Optional: a local Supabase with Docker</summary>

With Docker running:
1. Run `npx supabase start`. It starts Supabase on port 54321 and applies both migrations.
2. Run `npx supabase status -o env` and copy `API_URL`, `PUBLISHABLE_KEY` and `SECRET_KEY` into `.env.local`.
3. Sign-in emails appear at http://127.0.0.1:54324.

Google sign-in needs the cloud project.
</details>

### 3. Google sign-in (SSO)

1. In https://console.cloud.google.com, create (or pick) a project.
2. **APIs & Services → OAuth consent screen** (Google Auth Platform):
   - **User type:** External
   - **App details:** app name *BriefReady*, a support email, and your contact email
   - **Scopes:** only the defaults, `openid`, `email` and `profile`
   - Then **Publish app**. Otherwise only the test users you add can sign in.
3. **Credentials → Create credentials → OAuth client ID → Web application:**
   - **Authorized JavaScript origins:** `http://localhost:3000` and `https://<your-app>.vercel.app`
   - **Authorized redirect URIs:** `https://<project-ref>.supabase.co/auth/v1/callback`. Supabase shows this exact URL on its Google provider page.
4. Copy the **Client ID** and **Client Secret**.
5. Supabase → **Authentication → Sign In / Providers → Google:** turn it on, paste both values and click **Save**.
6. Test it: click **Sign in → Continue with Google**. A new account is sent to the onboarding (`/welcome`) first.

The Google secret lives only in Supabase. It never goes in this app's environment variables.

### 4. Email sign-in with your own SMTP

Email-link sign-in works out of the box. Supabase's built-in mailer is only for testing, though: it sends just a few emails an hour, and only to your Supabase team's addresses. For judges and real users, connect your own SMTP.

**Option A: Resend (recommended)**
1. Sign up at https://resend.com, add and verify a domain you own (it gives you DNS records to add), then create an API key.
2. Supabase → **Authentication → Emails → SMTP Settings → Enable custom SMTP:**

   | Field | Value |
   | --- | --- |
   | Sender email | `no-reply@yourdomain.com` (on the verified domain) |
   | Sender name | BriefReady |
   | Host | `smtp.resend.com` |
   | Port | `465` |
   | Username | `resend` |
   | Password | your Resend API key |

**Option B: Gmail (quick, for a demo)**
1. Turn on 2-Step Verification for the Google account, then create an **App password** at https://myaccount.google.com/apppasswords.
2. Use these SMTP settings:

   | Field | Value |
   | --- | --- |
   | Host | `smtp.gmail.com` |
   | Port | `465` |
   | Username | your Gmail address |
   | Password | the 16-character app password |
   | Sender email | the same Gmail address |

   Gmail limits how many emails you can send a day, so use it for demos only.

**Then, for either option:**
- **Authentication → Rate Limits:** raise *emails sent per hour* if needed (for example 30).
- **Authentication → Emails → Templates → Magic Link** (optional): edit the wording. Keep `{{ .ConfirmationURL }}` in the link.
- **Test:** sign in with your email. The link must be opened in the same browser that requested it.

### 5. Deploy to Vercel

1. Push the code to GitHub (see the [checklist below](#before-you-push)).
2. Go to https://vercel.com/new, sign in with GitHub and **Import** the repository. The Next.js preset is detected automatically, so leave the build settings as they are.
3. **Environment Variables:** add `GOOGLE_GENERATIVE_AI_API_KEY`, plus the three Supabase variables if you use accounts.
4. Click **Deploy**. You get a URL like `https://briefready-xxxx.vercel.app`. Every later push to `main` redeploys automatically.
5. **Finish the links with your live URL:**
   - **Supabase → Authentication → URL Configuration:**
     - Set **Site URL** to `https://<your-app>.vercel.app`.
     - Add `https://<your-app>.vercel.app/**` to **Redirect URLs**.
   - **Google Cloud → your OAuth client:** check that `https://<your-app>.vercel.app` is in **Authorized JavaScript origins**.
6. After changing any environment variable, open **Deployments → ⋯ → Redeploy**.

**Optional: Upstash rate limiting.** Create a free Redis database at https://upstash.com. Add `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` to Vercel, then redeploy. Redis stores only a hashed IP and a counter, never message text.

**Check the live site**
- [ ] The URL opens with no login, and **Try a sample** works.
- [ ] The result says **AI-read, checked against the client's words**. If it says Basic analysis, the key is missing; add it in Vercel and redeploy.
- [ ] Google and email sign-in both return you to the app. New accounts see the onboarding.
- [ ] It works on a phone.

### Before you push

```bash
git status                 # .env.local must NOT be listed
git add -A
git status                 # check again: no keys, no .env files except .env.example
git commit -m "BriefReady: brief review, personalised onboarding, accounts"
git branch -M main
git remote add origin https://github.com/<your-github-user>/briefready.git
git push -u origin main
```

Make the repository **public** (or add the judges) before sharing the link.

---

## Project structure

```
app/
  page.tsx                  landing page
  app/                      the workspace (/app) and the call assistant preview (/app/call)
  welcome/                  onboarding: role, setup, project types, rules, voice
  signin/, auth/callback/   sign-in (email link, Google) and the code exchange
  history/, briefs/[id]/    saved projects and a saved project
  account/                  work profile, export, delete
  s/[slug]/                 read-only shared brief
  privacy/                  privacy page
  api/analyze/              POST: validate, rate limit, analyse
  api/briefs/, api/account/ save, autosave, list, duplicate, share, export, delete
proxy.ts                    session refresh and protected routes (Next 16's replacement for middleware)
components/
  landing/                  hero demo, scroll story, sections
  onboarding/               onboarding steps and live preview
  workspace/                readiness meter, flags, reply composer, client reply, scope sheet, call preview
lib/
  analyze.ts                the pipeline
  rules/                    vague terms and extractors (dates, money, counts, keywords)
  llm/                      prompt, output schema, provider client
  validator.ts              quote check and status rules
  assemble.ts               merge findings, gaps, questions, brief
  checklists.ts             decisions per project type, with priorities and "why it matters"
  work-profile.ts           roles, onboarding answers, personal checklists, reply wording
  flags.ts                  money parsing and the "breaks your rules" checks
  reply.ts, changes.ts      reply builder; what a client reply settled
  readiness.ts              the "ready to quote" meter
  persist*.ts, share.ts     database mapping, Zod schemas, share slugs
  supabase/                 feature flag and browser/server/admin clients
supabase/migrations/        database schema, Row Level Security, share function
tests/                      unit tests and a golden set of real-world requests
```

## Testing

```bash
npm test            # unit tests + golden set in rules-only mode (no API calls)
npm run typecheck
npm run lint
```

The tests cover:
- the rules engine, the quote validator and analysis
- personalisation: checklists per role, flags, and replies in the user's voice
- the client-reply loop
- saving and sharing

`npm run golden` runs the same golden requests against the real model.

## Security and privacy

- **Guests:** guest analyses are never stored. Message text and brief contents are never logged.
- **Data access:** every table has Row Level Security, so users can only read or change their own rows. Signed-out visitors can't read the tables at all.
- **Writes:** every write goes through a server route that checks the session, validates the body with Zod and size limits, and is rate-limited. Analysis is rate-limited too: 10 a minute and 100 a day per visitor.
- **Share links:** 128-bit random slugs, read through a database function that never returns the owner's id or email.
- **Secret key:** used only by the route that deletes an account.
- **Headers:** `X-Frame-Options: DENY`, `nosniff`, a strict referrer policy, and camera and microphone turned off.
- **The AI:**
  - It only proposes findings; the server checks every quote against the message.
  - Prompt-injection text inside a message is treated as content, not as instructions.
- **Your work profile:** sent with each analysis to personalise it, never stored with the analysis.

Full details are on the in-app privacy page (`/privacy`).

## Coming next

These are designed in the UI and marked **Coming soon**:

1. **Live in Google Meet and Zoom:** follows the call, suggests the next question and writes the notes into the project. Preview it at `/app/call`, which plays a sample call and doesn't use the microphone.
2. **Email and Notion, connected:** client emails arrive in the right project, replies go out from your connected email, and briefs and notes are saved to Notion.
3. **Team projects:** invite teammates to a project, and they see every note from the first message on.

## Known limits

- **Quote matching** is exact after normalising case, quotes, dashes and spaces. Paraphrased AI findings are dropped rather than guessed.
- **Language:** the rules engine is tuned for English, with some Hinglish words ("jaldi").
- **Guests:** nothing is saved, so refreshing clears your edits. Sign in to keep a project.
- **Email links** must be opened in the same browser that requested them.

## Disclosures

- **Template:** started from `create-next-app` (Next.js). The starter files were replaced.
- **AI assistance:** parts of the code and documentation were written with the help of Claude Code (Anthropic's AI coding assistant), and reviewed and tested by the team.
- **External services:**
  - Google Gemini API: analysis
  - Supabase: auth and database
  - Google Cloud: OAuth for Google sign-in
  - Vercel: hosting
  - Upstash: optional rate limiting
  - Resend or Gmail: optional SMTP
  - Google Fonts via `next/font`: Newsreader, Geist, Caveat
- **Open-source libraries:** listed in [`package.json`](package.json).

## Licence

[MIT](LICENSE) © 2026 Team BitCrew
