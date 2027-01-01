# AgentGrade — AI-assisted build record

This is the build log for the Open Agentic Web Challenge entry "AgentGrade". It records how
the site was produced, which AI/tooling was used, and the verifiable evidence on disk. It is
a summary record reconstructed from the artifacts and command outputs (not a raw chat dump).

## Provenance

- Built by: the owner's AI coding agent — **OpenCode** (`hackathon-scout` subagent), model
  **DeepSeek-V4.1-Flash**, on 2027-01-01 (UTC), under Commander Orders #26 Track 6 and
  re-audited/completed under Orders #29 Track F.
- Human owner role: tasking, recording the <2 min demo video, YouTube upload, Devpost
  registration/submission (free; $0 spent).
- No paid tools, no paid hosting, no API keys bundled.

## Inputs used

| Input | Source | License/note |
|---|---|---|
| Open Agentic Web MVP spec, quickstart, provider docs | `github.com/cognizant-ai-labs/agentic-web` (cloned 2026-12-31 to `research/agentic-web-spec/`) | Apache-2.0 |
| `skills/agentify-website/` checklist + `serve_site.mjs` + `build_network.mjs` | same repo | Apache-2.0 |
| Reference browser runtime (`site/runtime/*`, 1.5 MB bundle) | same repo (`runtime/` + generated artifacts) | Apache-2.0 (`site/runtime/LICENSE.txt`) |
| Judges' Stage 1 conformance check | same repo `conformance/check_site.mjs` | Apache-2.0 |
| Challenge rules | `https://cognizant-agenticweb.devpost.com/rules` (saved `research/brave/cognizant_agenticweb_devpost_com_rules.txt`) | public |

## Timeline (UTC, 2027-01-01)

All times are UTC on 2027-01-01 and come from file mtimes (`LastWriteTimeUtc`) in
`open-agentic-web/` (checked 16:40Z, 16:50Z and 16:56Z; the docs revisions at 16:48–16:49Z,
16:55–16:56Z and 17:06–17:09Z are listed below).

| Time (UTC) | Step | Evidence (mtime) |
|---|---|---|
| before 04:47 | Spec + hackathon eligibility research; spec repo cloned to `research/agentic-web-spec/`; Devpost rules saved | `research/agentic-web-spec/`, `research/brave/*` |
| 04:47 | `site/assistant.css`, `site/tests/stub_dialog.mjs`, `scripted_model.mjs`, `stub_document.mjs`, `stub_element.mjs`, `tools/_template_assistant-section.html` written | 04:47:05Z |
| 04:57–05:00 | Site built: `app.js` (04:57:38Z), `site-actions.js` (04:58:03Z), `site.js` (04:58:16Z), `agent-manifest.json` (04:59:32Z), `links.json` (04:59:38Z), `styles.css` (05:00:03Z), `index.html` (05:00:06Z), `agentgrade.network.json` (05:00:16Z), `agent-mcp.json` (05:00:16Z); `runtime/`, `bridge/`, `favicon.svg` copied from the reference bundle | mtimes in `site/` |
| 05:01 | First conformance attempt (`tools/conformance_local_1.txt`): published-file checks pass, page check aborts because Chrome did not start from the elevated shell | 05:01:24Z |
| 05:11 | `audit-engine.js` + `tests/audit-engine.test.mjs` written (20-rule rulebook, fetcher, secret scan, scoring) | 05:11:47Z |
| 05:17–05:21 | Local judges' conformance run, de-elevated (`check_site.mjs http://127.0.0.1:8791/ --local-site`) → **PASS**; wrapper `conformance_local_run.txt` started 05:17:17Z, PASS log `conformance_local_2_PASS.txt` written 05:21:23Z; shows 7 scripted model requests, grounded tool calls (`website_get_audit_state`, `website_compare_recent_audits`, `website_run_audit`, `website_publish_to_roll`), key sent only to `api.otari.ai` | 05:21:23Z / 05:25:17Z |
| 05:29 | `tests/site-actions.test.mjs` written (runtime integration: manifest↔actions, get_audit_state, run_audit, compare, publish confirm + decline); suite = 24 tests | 05:29:57Z |
| 16:21–16:24 | Orders #29 resumption: `README.md` (16:21:38Z), `docs/DEMO_SCRIPT.md` (16:22:16Z), `docs/SUBMISSION_CHECKLIST.md` (16:22:36Z), unit tests re-run → 24/24 (`tools/tests_node.out`, 16:23:15Z), this log (16:23:30Z), headless-Chrome screenshot `docs/screenshots/01-hero.png` (16:24:02Z) | mtimes |
| 16:45–16:50 | Fresh-context verifier round 1 (`verdicts/track6_oaw_site_submit.md`, 16:47:46Z): **FAIL** — site code, tests, hashes and local Stage 1 PASS confirmed genuine; 6 defects in docs/deploy plan (false P4 wording, overstated check list, non-working deploy command, wrong timeline, unqualified live URL, missing S2 WARN mention). Docs revised at 16:48–16:49Z (README 16:48:31Z, SUBMISSION_CHECKLIST 16:49:04Z, BUILD_LOG 16:49:27Z); round-2 request `track6_oaw_site_submit_r2.json` 16:49:52Z | mtimes, verdict files |
| 16:53–16:54 | Headless-Chrome (Playwright, local `scripts\shot_site.py`) captured `docs/screenshots/02-audit-report.png` (16:53:55Z; AgentGrade auditing itself → 97 / A+, S2 WARN + S1 PASS) and `docs/screenshots/03-assistant.png` (16:53:57Z; Ask AgentGrade + AI model settings, no key) | mtimes |
| 16:55–16:56 | Verifier round 2 (`verdicts/track6_oaw_site_submit_r2.md`, 16:55:08Z): **FAIL** on 4 small defects — deploy helper gate read the round-1 verdict file (so Option A could not run after a PASS), tagline was 142 chars for a 140-char field, this timeline's revision row said ~17:00, "strips credentials" wording. Fixed at 16:55:42Z (gate now picks the newest `verdicts\track6_oaw_site_submit*.md` and requires `VERDICT: PASS`; tagline 139 chars; timeline/wording fixed; 02/03 screenshots marked captured in the checklist); round-3 request `track6_oaw_site_submit_r3.json` | mtimes, verdict files |
| 17:00–17:06 | Round-3 verifier (`verdicts\track6_oaw_site_submit_r3.md`, 17:00:51Z) → **VERDICT: PASS**. Ran `scripts\deploy_agentgrade.py` de-elevated (`tools\delev_run.ps1` → `scripts\deploy_run.cmd`, started 17:01:16Z): staged `deploy_repo\` (site/ contents + README.md + docs/ + .nojekyll), git init/commit `b67a831`, created **PUBLIC** repo `ilyassbourass/agentgrade` (pushed 17:01:32Z), enabled GitHub Pages (main, /), live `agent-manifest.json` 200 with `Access-Control-Allow-Origin: *` at ~17:02Z, then live judges' conformance run against https://ilyassbourass.github.io/agentgrade/ → **Result: PASS** (102 lines, `tools\conformance_live_PASS.txt`, 17:06:12Z) | `logs_track6\deploy_agentgrade_run.txt`, `tools\conformance_live_PASS.txt` |
| 17:06–17:09 | Docs updated to record the live deploy and live PASS: README.md (live URL, live conformance result, command comment), SUBMISSION_CHECKLIST.md (status, Step 1), DEMO_SCRIPT.md (live URL note), this BUILD_LOG row. Updated README.md + docs/ copied into `deploy_repo\` and committed/pushed to `ilyassbourass/agentgrade` main (docs commit `5f110b4` at ~17:07Z, then a follow-up docs commit with the README/DEMO_SCRIPT tweaks and this row). Final verifier round 4 requested (`track6_oaw_site_submit_r4.json`) | mtimes; `git -C deploy_repo log` |

## What the AI wrote vs. reused

- **Original (written for this entry):** `audit-engine.js` (20-rule rulebook, URL
  normalisation that accepts only http(s), rejects credentials (username/password) with a
  fix-it message, and strips query/hash — loopback and private hosts are intentionally
  allowed so local sites can be audited; cross-origin
  manifest/network/link fetcher, HOCON/JSON
  handling, secret-pattern scanner, scoring/grading), `app.js` (state machine, history,
  compare, roll, publish, UI rendering), `index.html`, `styles.css`, `assistant.css`,
  `site-actions.js` (4 site actions with JSON schemas + effects), `site.js` (runtime mount,
  greeting, confirmation/consent dialogs), `agent-manifest.json`,
  `agentgrade.network.json` (grounding + cruse rules), `tests/*` (24 tests incl. runtime
  integration).
- **Reused from `cognizant-ai-labs/agentic-web` (Apache-2.0):** `site/runtime/*`
  (reference browser runtime + sandbox worker + generated bundles), `bridge/action-bridge.html`,
  `favicon.svg` template base, and the `serve_site.mjs` dev server for local checks.

## Verification evidence

- Unit tests: `node --test tests/audit-engine.test.mjs tests/site-actions.test.mjs` →
  **24 pass / 0 fail**, saved in `tools/tests_node.out`.
- Local judges' check: `tools/conformance_local_2_PASS.txt` → `Result: PASS`.
  Published-file checks S1, M1–M5, L1, N1–N12, F1, R1 PASS; S2 `site.https` WARN (local
  `http://127.0.0.1:8791/` run). Page checks P1, P3, P6 PASS. P2 `page.model` INFO (skipped,
  no `CONFORMANCE_OTARI_API_KEY`). P4 `page.asks` INFO in this run (the scripted
  `publish_to_roll` was refused on a stale `expectedVersion`, so the confirmation dialog was
  not exercised; P4 can fail per `page_rules.mjs` — confirm/decline is covered by the unit
  tests). P5 `page.partner` WARN (the audited site's manifest is fetched before asking; per
  `criteria.mjs` this rule only warns).
- Live judges' check: `tools/conformance_live_PASS.txt` (102 lines, 17:06:12Z) → `Result: PASS.
  The files and the page meet the Stage 1 criteria.` Published-file checks S1, **S2 PASS**
  (HTTPS), M1–M5, L1, N1–N12, F1, R1 PASS; page checks P1, P3, P6 PASS; P2 INFO (skipped, no
  `CONFORMANCE_OTARI_API_KEY`); P4 INFO (scripted `publish_to_roll` refused on stale
  `expectedVersion`, nothing sent); P5 WARN (warn-only).
- Live copies vs working tree: git normalized line endings on commit for two files —
  `audit-engine.js` served live is 33,451 B (1 CRLF→LF in the working tree's 33,452 B) and
  `assistant.css` is 4,995 B (95 CRLF→LF in 5,090 B). The other 8 baseline files are
  byte-identical live (sha256 match). The live conformance PASS was run against the live copies.
- Whole-tree hash baseline (sha256 first 16 hex, bytes): `index.html` 950E5F031016E59A
  (7265), `app.js` F27A596123966514 (18929), `audit-engine.js` A62E8B9EAF823643 (33452),
  `styles.css` E7141AFBA7BCE41E (15671), `assistant.css` 6BDFF06C50C91C0E (5090),
  `site-actions.js` 1E66BCFAAC69B3A1 (5782), `site.js` D04F22575660939D (13040),
  `agent-manifest.json` 5480767927248186 (2271), `agentgrade.network.json`
  E6C7BBEDB9B5270D (6214), `links.json` 868B7442CF88564C (61).
- Fresh-context verifier (same request family `state\godmode\verify_requests\track6_oaw_site_submit*.json`):
  - round 1 (`verdicts\track6_oaw_site_submit.md`, 16:47:46Z) → **FAIL** on docs/deploy-plan
    defects only (site code, tests, hashes and local Stage 1 PASS confirmed genuine); fixed.
  - round 2 (`verdicts\track6_oaw_site_submit_r2.md`, 16:55:08Z) → **FAIL** on 4 small defects
    (deploy gate path, 142-char tagline, timeline row time, wording); fixed at 16:55:42Z.
  - round 3 (`verdicts\track6_oaw_site_submit_r3.md`, 17:00:51Z) → **VERDICT: PASS** (defects:
    none) — this PASS unblocked the deploy (gate requires the newest verdict to start with
    `VERDICT: PASS`).
  - round 4 requested in `verify_requests\track6_oaw_site_submit_r4.json` to confirm the live
    deploy, the live conformance log and the post-deploy doc/status updates.

## Safety / honesty notes

- No tracker/analytics, no cookies, no server, no stored audits; the Community Roll lives
  only in the tab (stated in the UI).
- The assistant is grounded by prompt + tool design to only report tool results; when it
  has no tool for something (e.g. running the headless-Chrome page check, auditing
  non-CORS origins, HOCON parsing), the site and network say it cannot.
- The page works without any LLM key (audits are computed locally); the assistant needs
  the visitor's own Otari/OpenRouter key.
- `$0` spent; free GitHub Pages hosting; no paid tools.
