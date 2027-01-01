# AgentGrade — an open agentic website that grades open agentic websites

**Open Agentic Web Challenge** entry (Cognizant AI Labs × Mozilla × NANDA/MIT × AWS × UT Austin × AI Commons).

- **Live site: https://ilyassbourass.github.io/agentgrade/** — GitHub Pages, static, HTTPS,
  free hosting. Deployed 2027-01-01 ~17:02 UTC after the fresh-context verifier PASS; the live
  judges' conformance run then returned **Result: PASS** (`tools/conformance_live_PASS.txt`).
- Public repo: https://github.com/ilyassbourass/agentgrade — root = contents of `site/` +
  `README.md` + `docs/` (staged into `deploy_repo/` by the deploy helper). Local source: this
  folder; local server for development: `http://127.0.0.1:8791/`.
- Spec + reference runtime: https://github.com/cognizant-ai-labs/agentic-web (Apache-2.0)

AgentGrade turns the judges' own Stage 1 conformance criteria into a tool anyone can use:
paste the URL of an open agentic website, and your browser fetches that site's public
`agent-manifest.json`, `links.json` and network file, grades them against the
browser-checkable criteria of the Open Agentic Web MVP spec, and explains exactly what to
fix. Then the AgentGrade assistant can audit from chat, explain any check code, compare two
audits, and publish an audited site to this tab's Community Roll (with a confirmation
prompt before the irreversible action).

## What it does

1. **Audit (no account, no server, no key).** Enter a URL. The page normalises it, fetches
   `agent-manifest.json` cross-origin, follows the manifest to the network file (and
   optional `links.json`), and runs **20 weighted checks** mirroring the browser-checkable
   Stage 1 criteria: HTTPS, CORS, manifest fields, LLM router, peer policy, agent list,
   instructions, tool references, grounding, private-context allow rules, and leaked keys
   (codes `S2, S1, M1–M5, L1, N1–N11, F1`). Note: the official checker's
   `N12 network.coded_tools` (coded tools come with a declared bundle) is **not** among
   these 20 checks. It returns a 0–100 score, a letter grade, and for every
   failing/warning check a code, a plain-language detail and a concrete fix.
2. **History + compare.** Audits are kept in this tab's memory; "Compare last two" shows
   before → after, the point delta and each check that changed.
3. **Community Roll.** An audited site can be pinned to the tab's roll (irreversible on
   this page; lives only until the tab closes). The assistant calls the irreversible
   `publish_to_roll` action only after reading current state, and the runtime asks the
   visitor to confirm before anything is published.
4. **Ask AgentGrade (agentic layer).** The assistant is an agent network declared in
   `agent-manifest.json` / `agentgrade.network.json` and run by the reference runtime in
   the page:
   - front agent `agentgrade_assistant` with 4 grounded site actions:
     `get_audit_state` (read), `run_audit` (write), `compare_recent_audits` (read),
     `publish_to_roll` (irreversible, visitor-confirmed);
   - default LLM router `https://api.otari.ai/api/v1` (model `alibaba/qwen3.8-flash`),
     BYOK: the visitor's key goes only to the model router and is never stored by the site;
   - grounding rules forbid inventing scores, codes, receipts or spec text; the assistant
     may only report what `website_*` tools return.
5. **Honest limits.** It cannot run the judges' headless-Chrome page check (that is
   `conformance/check_site.mjs`), cannot audit behind a login or cross-origin without CORS,
   cannot parse HOCON in the browser (JSON `.network.json` only), does not store anything on
   a server and cannot publish outside this tab. The page says so in the UI and the
   assistant says so when asked.

## Stage 1 conformance

Checked with the judges' own script from `cognizant-ai-labs/agentic-web`:

```powershell
# local
node conformance\check_site.mjs http://127.0.0.1:8791/ --local-site --chrome "C:\Program Files\Google\Chrome\Application\chrome.exe"
# live site (this run returned Result: PASS -> tools/conformance_live_PASS.txt)
node conformance\check_site.mjs https://ilyassbourass.github.io/agentgrade/ --chrome "C:\Program Files\Google\Chrome\Application\chrome.exe"
```

Result on the local run (`tools/conformance_local_2_PASS.txt`, 99 lines, ends with
`Result: PASS. The files and the page meet the Stage 1 criteria.`): **PASS**.
- Published-file checks: S1, M1–M5, L1, N1–N12, F1, R1 all PASS; **S2 `site.https` is a WARN**
  in the local run because the local server is `http://127.0.0.1:8791/` (`--local-site`).
  `N12 network.coded_tools` is checked by the judges' script (and passes: no coded tools are
  declared); it is not one of the site's own 20 audit checks.
- Page checks: P1 `page.runs` PASS, P3 `page.grounded` PASS, P6 `page.key` PASS.
  - P2 `page.model` INFO — skipped because no `CONFORMANCE_OTARI_API_KEY` was set (no key on
    this machine). This is non-blocking and does not verify that a real model accepts the
    page's requests.
  - P4 `page.asks` INFO in this run — the scripted `publish_to_roll` call carried a stale
    `expectedVersion` (0 after `run_audit` bumped the version to 1), so the action returned
    an error, nothing was sent, and the confirmation dialog was **not** exercised by the
    script. P4 is **not** a never-fail check: `page.asks` fails if a page runs an irreversible
    action without asking or after the visitor said No (`page_rules.mjs`). AgentGrade's
    confirmation + decline behaviour is implemented in `site.js` and covered by the unit
    tests (`tests/site-actions.test.mjs`, publish confirmation + decline paths).
  - P5 `page.partner` WARN — the audited site's own manifest is fetched before the visitor
    is asked. Per `conformance/criteria.mjs` this check only ever warns; it never fails.
- The page runs its published network on a model, calls a grounded capability
  (`website_get_audit_state` … `website_run_audit`), keeps the visitor's key pointed only at
  the model router, and marks `publish_to_roll` irreversible.

Result on the **live** run against https://ilyassbourass.github.io/agentgrade/ (saved in
`tools/conformance_live_PASS.txt`, 102 lines, 2027-01-01 17:06 UTC, headless Chrome 159,
ends with the same `Result: PASS…` line): **PASS** — published-file checks S1, S2 (now PASS
over HTTPS), M1–M5, L1, N1–N12, F1, R1 all PASS; page checks P1, P3, P6 PASS; P2 INFO (no
`CONFORMANCE_OTARI_API_KEY`); P4 INFO (same stale-`expectedVersion` refusal of the scripted
`publish_to_roll` as the local run); P5 WARN (warn-only).

## Repository layout

```
open-agentic-web/
├─ README.md                     this file
├─ docs/
│  ├─ BUILD_LOG.md               AI-assisted build record (tools, steps, evidence)
│  ├─ DEMO_SCRIPT.md             < 2 min demo video script for the owner to record
│  ├─ SUBMISSION_CHECKLIST.md    exact Devpost submission fields + upload steps
│  └─ screenshots/               submission screenshots (>= 1 required)
├─ site/                         deployed static root (GitHub Pages)
│  ├─ index.html                 landing page (no build step)
│  ├─ styles.css, assistant.css  responsive UI, reduced-motion friendly
│  ├─ audit-engine.js            20-check rulebook + fetcher/grader (DOM-free, testable)
│  ├─ app.js                     App.page: audit state, history, compare, roll, publish
│  ├─ site-actions.js            site actions registered with the runtime
│  ├─ site.js                    mounts the reference runtime + assistant + confirm dialogs
│  ├─ agent-manifest.json        public manifest (networks, router, peer policy, actions)
│  ├─ agentgrade.network.json    agent network (1 agent, 4 toolbox tools, grounding rules)
│  ├─ links.json                 agentic links map
│  ├─ runtime/                   reference runtime bundle (Apache-2.0, see LICENSE.txt)
│  ├─ bridge/action-bridge.html  action bridge iframe for site actions
│  └─ tests/                     node:test unit tests (audit-engine, site-actions)
└─ tools/                        local conformance logs + helper probes (not deployed)
```

## Run locally

```powershell
# any static server works; the spec skill's serve_site.mjs adds CORS + wasm MIME
node "C:\Users\hp3\tools\hackathon-work\research\agentic-web-spec\skills\agentify-website\scripts\serve_site.mjs" "site" --port 8791
# then open http://127.0.0.1:8791/
```

## Tests

```powershell
cd site
node --test tests/audit-engine.test.mjs tests/site-actions.test.mjs
# -> 24 tests, 24 pass, 0 fail (audit engine rulebook/filters/secret scan; manifest<->actions
#    consistency through the real runtime; get_audit_state / run_audit / compare /
#    publish confirmation + decline paths)
```

The tests load `agent-manifest.json` and `agentgrade.network.json` through the reference
runtime's validation, so a network/tool mismatch fails the suite.

## Deploy (free static hosting)

GitHub Pages (public repo, HTTPS, CORS `Access-Control-Allow-Origin: *`).

What gets published: the **contents of `site/`** at the repo root, plus `README.md` and
`docs/` (staged into `deploy_repo/` by the helper script; `tests/` is included).

```powershell
# Option A — helper used for this entry. Gate: it picks the NEWEST file matching
# state\godmode\verdicts\track6_oaw_site_submit*.md (by mtime) and refuses to run unless that
# verdict's first line is "VERDICT: PASS":
python C:\Users\hp3\tools\hackathon-work\scripts\deploy_agentgrade.py

# Option B — manual, from a clean staging copy (site/ itself is NOT a git repo):
$stage = "C:\Users\hp3\tools\hackathon-work\open-agentic-web\deploy_repo"
if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
New-Item -ItemType Directory $stage | Out-Null
Copy-Item site\* $stage -Recurse
Copy-Item README.md $stage
Copy-Item docs $stage -Recurse
Set-Content "$stage\.nojekyll" ""
cd $stage
git init -b main
git add -A
git commit -m "AgentGrade: open agentic website readiness audit"
gh repo create ilyassbourass/agentgrade --public --description "AgentGrade - open agentic website readiness audit" --source . --remote origin --push
gh api -X POST repos/ilyassbourass/agentgrade/pages -f "source[branch]=main" -f "source[path]=/"
```

After Pages serves the site, run the live conformance check and save the log as
`tools/conformance_live_PASS.txt`:

```powershell
node conformance\check_site.mjs https://ilyassbourass.github.io/agentgrade/ --chrome "C:\Program Files\Google\Chrome\Application\chrome.exe"
```

Rollback: `gh api -X DELETE repos/ilyassbourass/agentgrade` (or delete the repo in GitHub
settings). Zero spend either way.

## AI disclosure (per challenge rules: original work; third-party assistance allowed)

Built by the owner's AI coding agent (OpenCode / DeepSeek-V4.1-Flash) using the public
spec, docs, `agentify-website` skill, templates and reference runtime from
`cognizant-ai-labs/agentic-web` (Apache-2.0). All product code (audit engine, UI, actions,
tests) was written for this entry. The owner records the demo video and submits/operates the
entry. Secrets/API keys are never bundled; the site is static and keyless by default.

## Privacy & safety

No accounts, no analytics, no cookies, no server, no uploads. Audits run in the visitor's
browser against public files only. The visitor's LLM key is used only for the model router
they choose and can be cleared at any time from "AI model settings".
