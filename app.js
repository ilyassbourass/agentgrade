// AgentGrade's page: the URL form, the report, the history, the Community Roll and the
// rulebook. Its buttons and the assistant (site-actions.js and site.js) call the same
// methods on App.page, so both follow one set of rules.
//
// Everything stays in this tab's memory: no server, no cookie, no analytics.

import { auditSite, normalizeTarget, RULEBOOK, ENGINE_VERSION } from "./audit-engine.js";

const MAX_HISTORY = 12;
const MAX_CHECKS_IN_STATE = 40;

function clip(s, n) {
  const t = String(s == null ? "" : s);
  return t.length > n ? t.slice(0, n - 1) + "…" : t;
}

export class App {
  /** Page facts and limits the assistant may quote. */
  static FACTS = {
    name: "AgentGrade",
    tagline: "Stage 1 readiness grader for open agentic websites",
    whatItDoes: [
      "Fetches a site's agent-manifest.json and its network file(s) straight from the visitor's browser.",
      "Checks them against the browser-checkable part of the Open Agentic Web MVP specification's Stage 1 criteria (codes S1, S2, M1-M5, L1, N1-N11, F1).",
      "Gives a weighted 0-100 score, a letter grade and a fix line for every finding.",
      "Keeps this tab's audit history and a Community Roll that the visitor publishes to.",
    ],
    whatItCannotDo: [
      "It cannot run the judges' headless-Chrome page check (page.runs, page.grounded, page.asks, page.key): that runs conformance/check_site.mjs from cognizant-ai-labs/agentic-web.",
      "It cannot audit a site behind a login, or read files from a host that sends no Access-Control-Allow-Origin header.",
      "It cannot see an HTTP status or header: a failed cross-origin fetch is reported as unreachable or missing CORS.",
      "It cannot parse HOCON network files in the browser; JSON network files (.network.json) only.",
      "It cannot store anything on a server, send reports anywhere, or publish a site for real: the Community Roll lives only in this tab.",
      "It cannot take payment, sign anyone in, or delete an audit from history one at a time (Clear history resets them all).",
    ],
    officialCheck: "The authoritative Stage 1 check is conformance/check_site.mjs from github.com/cognizant-ai-labs/agentic-web. Run it on the public URL before submitting.",
    scoreNote: "Score weights: F1 4; S1, S2, M2, M3, N1, N2, N3, N8, N10 3; M1, M4, N5, N6, N7, N11 2; M5, N4, N9, L1 1. pass = full, warn = half, fail = zero; skipped checks are not counted.",
  };

  constructor() {
    this.version = 0;
    this.draftUrl = "";
    this.audits = [];
    this.selectedId = null;
    this.roll = [];
    this.nextId = 1;
    this.busy = false;
  }

  // ---- state -------------------------------------------------------------------------

  /** A plain-JSON snapshot for the assistant and for tests. */
  getState() {
    const selected = this.selectedAudit();
    return {
      app: "AgentGrade",
      engineVersion: ENGINE_VERSION,
      version: this.version,
      busy: this.busy,
      draftUrl: this.draftUrl,
      rulebook: RULEBOOK.map((r) => ({ code: r.code, id: r.id, title: r.title, spec: r.spec, weight: r.weight })),
      selected: selected ? this.summarize(selected, true) : null,
      history: this.audits.map((a) => ({ id: a.id, url: a.url, score: a.score, grade: a.grade, at: a.at })),
      roll: this.roll.map((r) => ({ url: r.url, grade: r.grade, score: r.score, receipt: r.receipt })),
      facts: App.FACTS,
    };
  }

  selectedAudit() {
    return this.audits.find((a) => a.id === this.selectedId) || null;
  }

  summarize(a, withChecks) {
    const out = {
      id: a.id,
      url: a.url,
      at: a.at,
      score: a.score,
      grade: a.grade,
      verdict: a.verdict,
      counts: a.counts,
      pass: a.counts.pass,
      warnings: a.counts.warn,
      blocking: a.counts.fail,
    };
    if (withChecks) {
      out.checks = a.checks.slice(0, MAX_CHECKS_IN_STATE).map((c) => ({
        code: c.code,
        group: c.group,
        title: c.title,
        status: c.status,
        detail: clip(c.detail, 260),
        fix: c.fix ? clip(c.fix, 200) : "",
      }));
      out.note = a.note;
    }
    return out;
  }

  // ---- operations --------------------------------------------------------------------

  /**
   * Audit one public site URL. Fetches in the visitor's browser and stores the report.
   * @param {string} raw
   * @returns {Promise<object>} {ok:true, audit} or {ok:false, reason}
   */
  async runAudit(raw) {
    if (this.busy) {
      return { ok: false, reason: "An audit is already running. Wait for it to finish, then try again." };
    }
    const target = normalizeTarget(typeof raw === "string" ? raw : "");
    if (!target.ok) {
      return { ok: false, reason: target.reason };
    }
    this.busy = true;
    this.setStatus(`Auditing ${target.url} …`);
    this.renderBusy();
    let report;
    try {
      report = await auditSite(raw);
    } catch (e) {
      this.busy = false;
      this.setStatus("");
      this.renderBusy();
      return { ok: false, reason: `The audit stopped unexpectedly: ${clip(e && e.message ? e.message : e, 160)}` };
    }
    this.busy = false;
    if (!report.ok) {
      this.renderBusy();
      return { ok: false, reason: report.reason || "That address could not be audited." };
    }
    const audit = {
      id: `a${this.nextId++}`,
      url: report.url,
      folder: report.folder,
      manifestUrl: report.manifestUrl,
      at: report.at,
      score: report.score,
      grade: report.grade,
      verdict: report.verdict,
      counts: report.counts,
      checks: report.checks,
      networksChecked: report.networksChecked,
      note: report.note,
    };
    this.audits.unshift(audit);
    if (this.audits.length > MAX_HISTORY) this.audits.length = MAX_HISTORY;
    this.selectedId = audit.id;
    this.draftUrl = audit.url;
    this.version += 1;
    this.setStatus("");
    this.renderAll();
    return { ok: true, audit: this.summarize(audit, true) };
  }

  /**
   * Compare the two most recent audits (read-only). Useful after a fix.
   */
  compareLatest() {
    if (this.audits.length < 2) {
      return { ok: false, reason: "Two audits are needed to compare. Audit the same site again after a change." };
    }
    const [b, a] = this.audits; // newest first: b is newer
    const byCode = (list) => {
      const m = new Map();
      for (const c of list) m.set(c.code, c.status);
      return m;
    };
    const mapA = byCode(a.checks);
    const mapB = byCode(b.checks);
    const changes = [];
    for (const code of new Set([...mapA.keys(), ...mapB.keys()])) {
      const was = mapA.get(code) || "not run";
      const now = mapB.get(code) || "not run";
      if (was !== now) changes.push({ code, was, now });
    }
    return {
      ok: true,
      before: { id: a.id, url: a.url, score: a.score, grade: a.grade, at: a.at },
      after: { id: b.id, url: b.url, score: b.score, grade: b.grade, at: b.at },
      delta: b.score - a.score,
      changes,
      note: a.url !== b.url ? "The two most recent audits are of different URLs." : "Same URL.",
    };
  }

  /**
   * Read-only check used by the publish dialog and before publishing.
   * @param {{url?: string, expectedVersion?: number}} args
   */
  checkPublish(args) {
    const url = typeof args?.url === "string" ? args.url.trim() : "";
    if (!url) {
      return { ok: false, reason: "Say which audited site to publish, by its URL." };
    }
    const audit = this.audits.find((a) => a.url === url);
    if (!audit) {
      return { ok: false, reason: `No audit of "${url}" is in this tab's history. Run the audit first.` };
    }
    if (this.roll.some((r) => r.url === url)) {
      return { ok: false, reason: `${url} is already on the Community Roll.` };
    }
    if (args.expectedVersion !== this.version) {
      return { ok: false, reason: `The page changed since that read (version is now ${this.version}). Read the audit state again, then publish.` };
    }
    return {
      ok: true,
      url,
      auditId: audit.id,
      grade: audit.grade,
      score: audit.score,
      counts: audit.counts,
      verdict: audit.verdict,
    };
  }

  /**
   * Irreversible action: pin an audited site to this tab's Community Roll.
   * There is no unpublish tool; the roll is cleared only by closing the tab.
   * @param {{url: string, expectedVersion: number}} args
   */
  publishToRoll(args) {
    const check = this.checkPublish(args);
    if (!check.ok) {
      return { ok: false, reason: check.reason };
    }
    const receipt = `roll-${this.roll.length + 1}`;
    const entry = {
      url: check.url,
      grade: check.grade,
      score: check.score,
      at: new Date().toISOString(),
      receipt,
    };
    this.roll.push(entry);
    this.version += 1;
    this.renderAll();
    return { ok: true, receipt, entry };
  }

  /** Write: clear this tab's audit history and selection. The roll stays. */
  clearHistory() {
    if (this.audits.length === 0) {
      return { ok: false, reason: "There is no audit history to clear." };
    }
    const n = this.audits.length;
    this.audits = [];
    this.selectedId = null;
    this.version += 1;
    this.renderAll();
    return { ok: true, cleared: n };
  }

  // ---- page rendering ----------------------------------------------------------------

  $(sel) {
    return typeof document !== "undefined" ? document.querySelector(sel) : null;
  }

  start() {
    const form = this.$("#audit-form");
    const input = this.$("#site-url");
    if (input) {
      input.value = this.draftUrl;
      input.addEventListener("input", () => {
        this.draftUrl = input.value;
      });
    }
    if (form) {
      form.addEventListener("submit", async (ev) => {
        ev.preventDefault();
        if (input) this.draftUrl = input.value;
        const res = await this.runAudit(input ? input.value : this.draftUrl);
        if (!res.ok) this.setStatus(res.reason || "The audit could not run.");
      });
    }
    const clear = this.$("#clear-history");
    if (clear) {
      clear.addEventListener("click", () => {
        this.clearHistory();
      });
    }
    const compare = this.$("#compare-latest");
    if (compare) {
      compare.addEventListener("click", () => this.renderCompare(this.compareLatest()));
    }
    const examples = this.$("#examples");
    if (examples) {
      examples.querySelectorAll("[data-url]").forEach((b) => {
        b.addEventListener("click", async () => {
          if (input) input.value = b.getAttribute("data-url");
          this.draftUrl = input ? input.value : "";
          const res = await this.runAudit(b.getAttribute("data-url"));
          if (!res.ok) this.setStatus(res.reason || "The audit could not run.");
        });
      });
    }
    const versionEl = this.$("#engine-version");
    if (versionEl) versionEl.textContent = `engine v${ENGINE_VERSION}`;
    this.renderRulebook();
    this.renderAll();
  }

  setStatus(text) {
    const el = this.$("#audit-status");
    if (el) el.textContent = text || "";
  }

  renderBusy() {
    const btn = this.$("#run-audit");
    if (btn) {
      btn.disabled = this.busy;
      btn.textContent = this.busy ? "Auditing…" : "Run audit";
    }
    if (this.busy) this.setStatus(this.$("#audit-status")?.textContent || "Auditing…");
  }

  renderAll() {
    this.renderReport();
    this.renderHistory();
    this.renderRoll();
    this.renderBusy();
  }

  renderRulebook() {
    const list = this.$("#rulebook-list");
    if (!list) return;
    list.textContent = "";
    for (const r of RULEBOOK) {
      const row = document.createElement("div");
      row.className = "rule-row";
      const code = document.createElement("span");
      code.className = "rule-code";
      code.textContent = r.code;
      const body = document.createElement("div");
      const title = document.createElement("p");
      title.className = "rule-title";
      title.textContent = r.title;
      const meta = document.createElement("p");
      meta.className = "rule-meta";
      meta.textContent = `${r.group} · spec ${r.spec} · weight ${r.weight}`;
      body.append(title, meta);
      row.append(code, body);
      list.append(row);
    }
    const count = this.$("#rulebook-count");
    if (count) count.textContent = String(RULEBOOK.length);
  }

  renderReport() {
    const host = this.$("#report");
    if (!host) return;
    host.textContent = "";
    const audit = this.selectedAudit();
    if (!audit) {
      const p = document.createElement("p");
      p.className = "empty";
      p.textContent = "No audit yet. Paste a site's URL above and run the audit — or try the example buttons.";
      host.append(p);
      return;
    }
    const card = document.createElement("article");
    card.className = "report-card";

    const head = document.createElement("header");
    head.className = "report-head";
    const ring = document.createElement("div");
    ring.className = "ring";
    ring.style.setProperty("--pct", String(audit.score));
    ring.dataset.grade = audit.grade.replace("+", "p");
    const ringScore = document.createElement("span");
    ringScore.className = "ring-score";
    ringScore.textContent = String(audit.score);
    const ringGrade = document.createElement("span");
    ringGrade.className = "ring-grade";
    ringGrade.textContent = audit.grade;
    ring.append(ringScore, ringGrade);
    ring.setAttribute("aria-label", `Score ${audit.score} out of 100, grade ${audit.grade}`);

    const summary = document.createElement("div");
    summary.className = "report-summary";
    const url = document.createElement("h3");
    url.className = "report-url";
    url.textContent = audit.url;
    const verdict = document.createElement("p");
    verdict.className = "report-verdict";
    verdict.textContent = audit.verdict;
    const counts = document.createElement("p");
    counts.className = "report-counts";
    counts.textContent = `${audit.counts.pass} passed · ${audit.counts.warn} warning${audit.counts.warn === 1 ? "" : "s"} · ${audit.counts.fail} blocking · ${audit.counts.skip} skipped · ${audit.networksChecked} network${audit.networksChecked === 1 ? "" : "s"} read · ${new Date(audit.at).toLocaleTimeString()}`;
    summary.append(url, verdict, counts);
    head.append(ring, summary);

    const list = document.createElement("div");
    list.className = "checks";
    const groups = ["Site", "Manifest", "Links", "Network", "Files"];
    for (const g of groups) {
      const items = audit.checks.filter((c) => c.group === g);
      if (!items.length) continue;
      const h = document.createElement("h4");
      h.className = "checks-group";
      h.textContent = g;
      list.append(h);
      const ul = document.createElement("ul");
      ul.className = "check-list";
      for (const c of items) {
        const li = document.createElement("li");
        li.className = `check check-${c.status}`;
        const top = document.createElement("div");
        top.className = "check-top";
        const code = document.createElement("span");
        code.className = "check-code";
        code.textContent = c.code;
        const st = document.createElement("span");
        st.className = "check-status";
        st.textContent = c.status === "skip" ? "SKIPPED" : c.status.toUpperCase();
        const title = document.createElement("strong");
        title.className = "check-title";
        title.textContent = c.title;
        top.append(code, st, title);
        li.append(top);
        const d = document.createElement("p");
        d.className = "check-detail";
        d.textContent = c.detail;
        li.append(d);
        if (c.fix) {
          const f = document.createElement("p");
          f.className = "check-fix";
          f.textContent = `Fix: ${c.fix}`;
          li.append(f);
        }
        ul.append(li);
      }
      list.append(ul);
    }

    const note = document.createElement("p");
    note.className = "report-note";
    note.textContent = `${audit.note} Manifest: ${audit.manifestUrl || "—"}.`;

    card.append(head, list, note);
    host.append(card);
  }

  renderHistory() {
    const list = this.$("#history-list");
    if (!list) return;
    list.textContent = "";
    const empty = this.$("#history-empty");
    if (empty) empty.hidden = this.audits.length > 0;
    for (const a of this.audits) {
      const li = document.createElement("li");
      li.className = "history-item" + (a.id === this.selectedId ? " is-selected" : "");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "history-btn";
      btn.dataset.audit = a.id;
      const score = document.createElement("span");
      score.className = "history-score";
      score.textContent = String(a.score);
      const u = document.createElement("span");
      u.className = "history-url";
      u.textContent = a.url;
      const g = document.createElement("span");
      g.className = "history-grade";
      g.textContent = a.grade;
      btn.append(score, u, g);
      btn.addEventListener("click", () => {
        this.selectedId = a.id;
        if (this.$("#site-url")) this.$("#site-url").value = a.url;
        this.renderAll();
      });
      li.append(btn);
      list.append(li);
    }
  }

  renderCompare(result) {
    const out = this.$("#compare-output");
    if (!out) return;
    out.textContent = "";
    if (!result.ok) {
      out.textContent = result.reason;
      return;
    }
    const p = document.createElement("p");
    const sign = result.delta > 0 ? "+" : "";
    p.textContent = `${result.before.score} (${result.before.grade}) → ${result.after.score} (${result.after.grade}) · ${sign}${result.delta} points · ${result.note}`;
    out.append(p);
    if (result.changes.length) {
      const ul = document.createElement("ul");
      for (const ch of result.changes) {
        const li = document.createElement("li");
        li.textContent = `${ch.code}: ${ch.was} → ${ch.now}`;
        ul.append(li);
      }
      out.append(ul);
    }
  }

  renderRoll() {
    const list = this.$("#roll-list");
    if (!list) return;
    list.textContent = "";
    const empty = this.$("#roll-empty");
    if (empty) empty.hidden = this.roll.length > 0;
    for (const r of this.roll) {
      const li = document.createElement("li");
      li.className = "roll-item";
      const grade = document.createElement("span");
      grade.className = "roll-grade";
      grade.textContent = r.grade;
      const u = document.createElement("span");
      u.className = "roll-url";
      u.textContent = r.url;
      const rc = document.createElement("span");
      rc.className = "roll-receipt";
      rc.textContent = `${r.score}/100 · ${r.receipt}`;
      li.append(grade, u, rc);
      list.append(li);
    }
  }
}

if (typeof document !== "undefined" && document.querySelector("#audit-form")) {
  App.page = new App();
  App.page.start();
}
