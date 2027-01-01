# AgentGrade — demo video script (owner records; must stay under 2:00)

Challenge rule: a demo video **under 2 minutes**, uploaded **publicly to YouTube**, showing
the project running in a web browser with the entrant explaining it. Target runtime
**1:35–1:45** so there is buffer under the 2:00 limit. No face needed: screen recording +
your voice. Do not show any API key, email, cookie or Devpost/other private tab.

## Before you hit record (2 minutes of prep)

1. Open Chrome/Brave in a clean window, 1920×1080, zoom 100%.
2. Open the live site: **https://ilyassbourass.github.io/agentgrade/** (live since
   2027-01-01 17:02 UTC; local fallback for development only: `http://127.0.0.1:8791/`).
3. If you have an Otari or OpenRouter API key (free credits / your own): open
   **Ask AgentGrade → AI model settings**, paste the key there so the assistant is ready.
   Keys are typed into a password field; the recording must not show the value (click
   outside to collapse the settings panel before recording). If you have no key, record the
   **no-key version** below (the audit, history, rulebook and confirmation UI all work
   without a key) and mention the assistant runs on the visitor's own key.
4. Keep a second tab with `https://ilyassbourass.github.io/agentgrade/agent-manifest.json`
   open for the 10-second architecture shot (optional).
5. Close email/Devpost/other private tabs. Turn off notifications (Focus assist).
6. Test microphone and record with OBS / Loom / Xbox Game Bar, 1080p.

## Script (times are targets; total ≈ 1:40)

| Time | On screen | Narration (say it naturally) |
|---|---|---|
| 0:00–0:10 | Landing page hero: "Grade any open agentic website." | "The Open Agentic Web lets websites talk to AI agents. But how do you know your site is actually ready? I built AgentGrade — paste any site's URL and it grades its agentic readiness in your browser." |
| 0:10–0:20 | Click the chip **"this site itself"**; the audit runs. | "Let's audit AgentGrade itself. No account, no server, no API key — the page reads the public agent-manifest and network files straight from the browser." |
| 0:20–0:38 | Point at the score/grade and the check list; scroll the rulebook briefly, hover a FAIL/WARN row to show code + fix. | "It runs twenty weighted checks that mirror the official Stage 1 criteria — HTTPS, CORS, manifest fields, the model router, agents, tools, grounding and leaked keys — and every finding names the check code and exactly how to fix it." |
| 0:38–0:52 | Scroll to **This tab's audits**, click **Compare last two** after running a second audit (e.g. an example URL). | "Audits stay in this tab's memory. Run another site, hit Compare, and you get before, after, the point delta, and only the checks that changed." |
| 0:52–1:20 | Scroll to **Ask AgentGrade**. *(With key)* ask: "Audit https://ilyassbourass.github.io/agentgrade/ and tell me what to fix." Let the tool call run, show the answer. Then ask: "What does M2 mean and how do I fix it?" Then: "Compare my last two audits." | "This is an agent network running on the reference runtime. The assistant calls four grounded site actions: read state, run an audit, compare audits, and publish. It can only report what its tools return — it is told never to invent scores or spec text — and the visitor's key goes only to the model router they chose." |
| 1:20–1:32 | Ask: "Publish the audited site to the Community Roll." **Confirmation dialog appears** — pause, then click **Publish to the roll**. Roll entry appears. | "Irreversible actions need consent. Publishing to the Community Roll triggers a confirmation dialog first, and the receipt shows exactly what changed. Declining changes nothing." |
| 1:32–1:42 | Switch to the manifest tab (or scroll to footer) showing `agent-manifest.json`, `agentgrade.network.json`, `site-actions.js`. | "Everything the judges check is public: manifest, network, action bridge and the standard runtime. AgentGrade is itself an open agentic site — built to make the open agentic web easier to join." |

**No-key variant (0:52–1:20 replacement):** open the **AI model settings** panel, show that
it accepts the visitor's own Otari or OpenRouter key, and say: "The assistant runs on the
visitor's own key, chosen in settings — the site itself never stores or sees it. With a key,
it can audit from chat, explain any check, compare audits and ask before publishing to the
Community Roll." Then click **Run audit** again to show the page still works with no key.

## After recording

1. Trim to **< 1:55** (hard limit is 2:00 — leave a 5s margin). Check audio is clear and no
   key/email/private tab is visible.
2. Upload to YouTube as **Public** (not Unlisted/Private). Title suggestion:
   `AgentGrade — audit any open agentic website in your browser (Open Agentic Web Challenge)`.
   Description: one paragraph + live URL `https://ilyassbourass.github.io/agentgrade/` +
   source repo. Category Science & Technology. Not made for kids.
3. Copy the YouTube watch URL into the Devpost submission form (video field) — see
   `SUBMISSION_CHECKLIST.md`.
4. Save 2–3 screenshots in `docs/screenshots/` (hero + audit report, assistant reply,
   confirm dialog) — at least one screenshot is required on the submission form.
