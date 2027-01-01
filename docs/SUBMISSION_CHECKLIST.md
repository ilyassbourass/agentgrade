# Open Agentic Web Challenge — submission checklist (owner actions)

Deadline: **Mon Jan 11, 2027 08:00 PT = 16:00 UTC**. Do not leave this to the last hour.

Status: the site is **deployed** at https://ilyassbourass.github.io/agentgrade/ (public repo
https://github.com/ilyassbourass/agentgrade), unit tests 24/24, fresh-context verifier PASS
(`verdicts/track6_oaw_site_submit_r3.md`), local **and live** judges' conformance PASS
(`tools/conformance_live_PASS.txt`), screenshots 01–03 captured. **Owner actions remaining:**
Step 0 (Devpost registration), Step 2 (record + upload video), Step 3 (upload screenshots),
Step 4/5 (paste fields, submit).

## Step 0 — Register on Devpost (free, 1 min)

1. Go to https://cognizant-agenticweb.devpost.com/ and click **Join hackathon**.
2. When prompted, sign in or create a free Devpost account (Google/GitHub/email).
3. Complete the registration questions (if any), accept the Official Rules, submit.
4. Confirm the page shows you as a participant ("Joined") and the button becomes
   "Submit project" / "Manage team".

## Step 1 — Confirm the live site

- Live URL: **https://ilyassbourass.github.io/agentgrade/**
- Open it in a normal browser tab. You should see the AgentGrade hero, "Run audit",
  and "Ask AgentGrade".
- Required public files (all served from the same origin, with CORS):
  - https://ilyassbourass.github.io/agentgrade/agent-manifest.json
  - https://ilyassbourass.github.io/agentgrade/agentgrade.network.json
  - https://ilyassbourass.github.io/agentgrade/links.json
- Local conformance log: `open-agentic-web/tools/conformance_local_2_PASS.txt` (PASS).
- Live conformance log: `open-agentic-web/tools/conformance_live_PASS.txt` — **PASS** against
  the live URL (102 lines, 2027-01-01 17:06 UTC; published files + page checks P1/P3/P6 pass;
  P2 INFO no key; P4 INFO stale expectedVersion; P5 WARN warn-only).

## Step 2 — Record + upload the demo video (< 2:00, public YouTube)

Follow `demo_script.md` (≈1:40 script). Requirements: shows the project running in a web
browser, entrant explains it, uploaded **publicly to YouTube**, under 2 minutes. Record at
1080p; no keys/emails/private tabs on screen. Paste the YouTube watch URL below:

- Demo video URL: `https://www.youtube.com/watch?v=___________________`

## Step 3 — Screenshots (at least 1 required; 3 recommended)

Files are in `open-agentic-web/docs/screenshots/` (capture fresh ones from the live site if
you prefer):

- [x] `01-hero.png` — landing page + audit form (1440×1000, local site)
- [x] `02-audit-report.png` — audit result: AgentGrade auditing itself → 97 / A+, S2 WARN
      (http loopback) + S1 PASS visible (1440×1100). Captured from the local site; you can
      re-capture from the live URL.
- [x] `03-assistant.png` — Ask AgentGrade section + AI model settings (no key) (1440×1100).
      Optional: with an LLM key you can also capture a publish-confirmation dialog screenshot.

## Step 4 — Devpost submission form (copy/paste fields)

**Project name:** `AgentGrade`

**Tagline (≤140 chars — this one is 139):**
`Grade open agentic websites in your browser: 20 spec checks, fixes for every finding, and an assistant that runs on the site's own actions.`

**Inspiration / What it does:**
```
The Open Agentic Web spec gives websites a standard way to expose a manifest, a network of agents, and grounded site actions. But builders had no quick way to know whether their site actually passes the browser-checkable Stage 1 criteria. AgentGrade turns those criteria into a tool.

Paste a URL. Your browser fetches that site's public agent-manifest.json, links.json and network file cross-origin — no server, no account, no key — and runs 20 weighted checks (HTTPS, CORS, manifest fields, LLM router, peer policy, agents, instructions, tool references, grounding, private-context allow rules, leaked keys; codes S2, S1, M1–M5, L1, N1–N11, F1). You get a 0–100 score, a letter grade, and for every finding a code, a plain-language reason and a fix. Audits stay in the tab so you can compare before/after. Audited sites can be pinned to the tab's Community Roll after a confirmation prompt.

AgentGrade is also a conforming open agentic site itself: agent-manifest.json, agentgrade.network.json, a reference-runtime assistant and four grounded site actions — get_audit_state, run_audit, compare_recent_audits, publish_to_roll (irreversible, visitor-confirmed). The assistant runs on the visitor's own model-router key (Otari by default, OpenRouter BYOK supported) and is grounded: it may only report what its tools return and never invents scores, codes or spec text.
```

**How I built it:**
```
Static site, no build step: hand-written HTML/CSS/ES modules. audit-engine.js is a DOM-free rulebook + fetcher/grader with a stub-fetch test suite; app.js owns page state (audit, history, compare, roll, version); site-actions.js registers the four site actions with the published reference runtime; site.js mounts the runtime and customises the confirmation dialog for publish_to_roll. Manifest, network JSON and links.json follow the spec from cognizant-ai-labs/agentic-web. Tested with node:test (24 tests) and the judges' conformance/check_site.mjs (PASS).
```

**Challenges / Accomplishments / What I learned:**
```
Making every rule honest and testable: the engine distinguishes blocking failures from warnings and skips, never echoes secret-looking values it finds, and cannot fetch cross-origin sites that omit CORS. Matching the manifest's agentTools exactly to the registered actions is enforced by tests that boot the real runtime. The judges' conformance script passes the published files and the scripted page check (the page runs its published network on a model, calls grounded tools, keeps the visitor's key on the model router, and marks publish_to_roll irreversible). In that scripted run the publish call was refused on a stale expectedVersion, so the confirmation dialog itself was not exercised by the script — the confirm/decline paths are covered by the unit tests instead.
```

**What's next:**
```
Add a shareable report card, parse HOCON network files in a sandbox, and publish a hosted Community Roll of audited open agentic sites.
```

**Built with (tags):** `agentic-web`, `javascript`, `html`, `css`, `node.js`, `web-standards`, `ai-agents`

**"Try it out" links:**
- Live site: `https://ilyassbourass.github.io/agentgrade/`
- Public manifest: `https://ilyassbourass.github.io/agentgrade/agent-manifest.json`
- Source repo: `https://github.com/ilyassbourass/agentgrade`

**Video demo link:** (YouTube URL from Step 2)

**Screenshots:** upload the PNGs from Step 3.

**AI disclosure (if the form asks):** Built with AI coding assistance (OpenCode agent) using the
public spec, `agentify-website` skill and reference runtime from cognizant-ai-labs/agentic-web
(Apache-2.0). Product code is original; owner records the demo and operates the entry.

## Step 5 — Final checks before clicking Submit

- [ ] Live site loads over HTTPS and the audit button works on the live URL.
- [ ] `conformance_live_PASS.txt` exists and ends with `Result: PASS`.
- [ ] Video is **Public** on YouTube, duration **< 2:00**, shows the browser + your voice.
- [ ] ≥1 screenshot uploaded; text description filled in; repo link public.
- [ ] No API keys, tokens, emails or cookies visible in the video or screenshots.
- [ ] Submit, then confirm the project page shows "Submitted" and the deadline countdown.
- [ ] Optional: share the project link with the community on Devpost (not required).

## Key rules recap

- Free entry, no purchase necessary. Morocco eligible (not on the excluded list).
- Solo or team; entrant's original work; third-party technical assistance/AI tools allowed.
- Judging: Stage 1 conformance (pass/fail) → Stage 2 equally weighted: Technological
  Implementation · Design · Potential Impact · Quality of the Idea.
- Judging Jan 11–18, winners announced ~Jan 19. No live pitch required — the video + written
  description carry the entry.
- Deadline: **Jan 11, 2027, 16:00 UTC**.
