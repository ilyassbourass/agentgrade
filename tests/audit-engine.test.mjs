// Unit tests for audit-engine.js: no DOM, no network — a stub fetch serves fixtures.
import { test } from "node:test";
import assert from "node:assert/strict";
import { auditSite, normalizeTarget, gradeFor, RULEBOOK, ENGINE_VERSION } from "../audit-engine.js";

const SITE = "https://fixture.example/";

function makeFetch(overrides = {}) {
  const files = {
    "https://fixture.example/agent-manifest.json": {
      status: 200,
      body: JSON.stringify({
        brand: "Fixture Assistant",
        networks: [{ name: "fixture", front_man: "fixture_assistant", hocon: "./fixture.network.json" }],
        llm_router: { base_url: "https://api.otari.ai/api/v1", mock: false, byok_router: "https://api.otari.ai/api/v1" },
        allowed_peers: [],
        peer_policy: { mode: "closed" },
        actions: { agentTools: ["get_state", "publish_it"] },
      }),
    },
    "https://fixture.example/links.json": { status: 200, body: JSON.stringify({ version: 1, networks: { fixture: {} } }) },
    "https://fixture.example/fixture.network.json": {
      status: 200,
      body: JSON.stringify({
        metadata: { description: "Fixture network" },
        tools: [
          {
            name: "fixture_assistant",
            function: { description: "Helps with the fixture.", parameters: { type: "object", properties: { request: { type: "string" } } } },
            instructions: "You are the fixture assistant. Use website_* tools only.",
            tools: ["website_get_state", "website_publish_it"],
          },
        ],
      }),
    },
  };
  for (const [k, v] of Object.entries(overrides)) files[k] = v;
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    const f = files[url];
    if (!f) return { ok: false, status: 404, text: async () => "not found" };
    if (f.throw) throw new TypeError("Failed to fetch");
    return { ok: f.status >= 200 && f.status < 300, status: f.status, text: async () => f.body };
  };
  fetchImpl.calls = calls;
  return fetchImpl;
}

const check = (report, code) => report.checks.find((c) => c.code === code);

test("RULEBOOK weights and engine version are stable", () => {
  assert.equal(ENGINE_VERSION, "1.0.0");
  const sum = RULEBOOK.reduce((a, r) => a + r.weight, 0);
  assert.equal(sum, 47);
  assert.equal(new Set(RULEBOOK.map((r) => r.code)).size, RULEBOOK.length);
});

test("normalizeTarget: bare host, page path, manifest path, network name, bad input", () => {
  let t = normalizeTarget("fixture.example");
  assert.equal(t.ok, true);
  assert.equal(t.folder, "https://fixture.example/");
  assert.equal(t.manifestUrl, "https://fixture.example/agent-manifest.json");

  t = normalizeTarget("https://fixture.example/app/index.html?x=1#top");
  assert.equal(t.folder, "https://fixture.example/app/");

  t = normalizeTarget("https://fixture.example/agent-manifest.json");
  assert.equal(t.folder, "https://fixture.example/");

  t = normalizeTarget("https://fixture.example/fixture.network.json");
  assert.equal(t.folder, "https://fixture.example/");

  t = normalizeTarget("https://fixture.example/sub/my_network");
  assert.equal(t.candidates[0], "https://fixture.example/sub/my_network/agent-manifest.json");
  assert.equal(t.candidates[1], "https://fixture.example/sub/agent-manifest.json");

  assert.equal(normalizeTarget("").ok, false);
  assert.equal(normalizeTarget("not a url at all").ok, false);
  assert.equal(normalizeTarget("https://user:pw@fixture.example/").ok, false);
});

test("a conforming fixture site grades A with no failures or warnings", async () => {
  const rep = await auditSite(SITE, { fetchImpl: makeFetch() });
  assert.equal(rep.ok, true);
  assert.equal(rep.counts.fail, 0);
  assert.equal(rep.counts.warn, 0);
  assert.ok(["A+", "A"].includes(rep.grade), `grade was ${rep.grade} (score ${rep.score})`);
  assert.equal(check(rep, "S1").status, "pass");
  assert.equal(check(rep, "M2").status, "pass");
  assert.equal(check(rep, "M3").status, "pass");
  assert.equal(check(rep, "N2").status, "pass");
  assert.equal(check(rep, "N3").status, "pass");
  assert.equal(check(rep, "N5").status, "pass");
  assert.equal(check(rep, "N6").status, "pass");
  assert.equal(check(rep, "N7").status, "pass");
  assert.equal(check(rep, "N8").status, "pass");
  assert.equal(check(rep, "N10").status, "pass");
  assert.equal(check(rep, "N11").status, "pass");
  assert.equal(check(rep, "F1").status, "pass");
  assert.equal(check(rep, "L1").status, "pass");
  assert.equal(rep.checks.length, 20); // one per RULEBOOK code
});

test("manifest unreachable: S1 fails and the rest are skipped, never thrown", async () => {
  const fetchImpl = async () => {
    throw new TypeError("Failed to fetch");
  };
  const rep = await auditSite(SITE, { fetchImpl });
  assert.equal(rep.ok, true);
  assert.equal(check(rep, "S1").status, "fail");
  assert.equal(check(rep, "M1").status, "skip");
  assert.equal(check(rep, "F1").status, "skip");
  assert.ok(rep.score <= 50);
});

test("missing CORS on the network file fails N1/N2 but keeps the manifest checks", async () => {
  const f = makeFetch({ "https://fixture.example/fixture.network.json": { throw: true } });
  const rep = await auditSite(SITE, { fetchImpl: f });
  assert.equal(check(rep, "S1").status, "pass");
  assert.equal(check(rep, "N1").status, "fail");
  assert.equal(check(rep, "N2").status, "fail");
  assert.equal(check(rep, "N3").status, "skip");
  assert.ok(rep.counts.fail >= 2);
});

test("http URL fails S2 (non-loopback) and still audits the https network file", async () => {
  const f = makeFetch({
    "http://fixture.example/agent-manifest.json": {
      status: 200,
      body: JSON.stringify({
        networks: [{ name: "fixture", front_man: "fixture_assistant", hocon: "https://fixture.example/fixture.network.json" }],
        llm_router: { base_url: "https://api.otari.ai/api/v1", byok_router: "https://api.otari.ai/api/v1" },
        allowed_peers: [],
      }),
    },
  });
  const rep = await auditSite("http://fixture.example/", { fetchImpl: f });
  assert.equal(check(rep, "S2").status, "fail");
});

test("bad manifest JSON fails M1", async () => {
  const f = makeFetch({ "https://fixture.example/agent-manifest.json": { status: 200, body: "{ not json" } });
  const rep = await auditSite(SITE, { fetchImpl: f });
  assert.equal(check(rep, "M1").status, "fail");
  assert.equal(check(rep, "M3").status, "skip");
});

test("networks must list name/front_man/hocon with unique names", async () => {
  const f = makeFetch({
    "https://fixture.example/agent-manifest.json": {
      status: 200,
      body: JSON.stringify({ networks: [{ name: "dup", front_man: "" }, { name: "dup", front_man: "x", hocon: "./x.json" }] }),
    },
  });
  const rep = await auditSite(SITE, { fetchImpl: f });
  assert.equal(check(rep, "M3").status, "fail");
  assert.match(check(rep, "M3").detail, /front_man|twice/);
});

test("no llm_router and no peer policy are warnings, not failures", async () => {
  const f = makeFetch({
    "https://fixture.example/agent-manifest.json": {
      status: 200,
      body: JSON.stringify({ networks: [{ name: "fixture", front_man: "fixture_assistant", hocon: "./fixture.network.json" }] }),
    },
  });
  const rep = await auditSite(SITE, { fetchImpl: f });
  assert.equal(check(rep, "M4").status, "warn");
  assert.equal(check(rep, "M5").status, "warn");
  assert.equal(check(rep, "M3").status, "pass");
});

test("network checks: front_man missing → N6 fail; no instructions → N7 fail", async () => {
  const body = JSON.stringify({
    tools: [{ name: "other_agent", function: { description: "x" }, tools: ["website_get_state"] }],
  });
  const f = makeFetch({ "https://fixture.example/fixture.network.json": { status: 200, body } });
  const rep = await auditSite(SITE, { fetchImpl: f });
  assert.equal(check(rep, "N6").status, "fail");
  assert.equal(check(rep, "N7").status, "fail");
  assert.equal(check(rep, "N5").status, "pass");
});

test("unresolved substitution fails N4; unknown tool reference fails N8", async () => {
  const body = JSON.stringify({
    tools: [
      {
        name: "fixture_assistant",
        instructions: "Hello ${MODEL_NAME}",
        tools: ["website_get_state", "mystery_tool"],
      },
    ],
  });
  const f = makeFetch({ "https://fixture.example/fixture.network.json": { status: 200, body } });
  const rep = await auditSite(SITE, { fetchImpl: f });
  assert.equal(check(rep, "N4").status, "fail");
  assert.equal(check(rep, "N8").status, "fail");
  assert.match(check(rep, "N8").detail, /mystery_tool/);
});

test("a coded tool listed by an agent grounds the network; sly_data true fails N11", async () => {
  const body = JSON.stringify({
    tools: [
      {
        name: "fixture_assistant",
        instructions: "Hi",
        allow: { to_downstream: { sly_data: true } },
        tools: ["price_check"],
      },
      { name: "price_check", class: "price.PriceTool", function: { description: "Checks a price." }, tools: [] },
    ],
  });
  const f = makeFetch({ "https://fixture.example/fixture.network.json": { status: 200, body } });
  const rep = await auditSite(SITE, { fetchImpl: f });
  assert.equal(check(rep, "N10").status, "pass");
  assert.equal(check(rep, "N11").status, "fail");
  assert.equal(check(rep, "N8").status, "pass");
});

test("secret patterns in public files fail F1 and never echo the key", async () => {
  const secret = "sk-proj-" + "A1b2C3d4E5f6G7h8I9j0K1l2M3n4";
  const f = makeFetch({
    "https://fixture.example/links.json": { status: 200, body: JSON.stringify({ version: 1, note: secret }) },
  });
  const rep = await auditSite(SITE, { fetchImpl: f });
  const c = check(rep, "F1");
  assert.equal(c.status, "fail");
  assert.match(c.detail, /OpenAI/);
  assert.ok(!c.detail.includes(secret), "the report must not echo the key");
  assert.ok(!JSON.stringify(rep).includes(secret), "the report must not contain the key anywhere");
});

test("a placeholder that looks like a key does not fail F1", async () => {
  const f = makeFetch({
    "https://fixture.example/links.json": { status: 200, body: JSON.stringify({ version: 1, note: "sk-proj-xxxxxxxxxxxxxxxxxxxxxxxxxxxx example placeholder" }) },
  });
  const rep = await auditSite(SITE, { fetchImpl: f });
  assert.equal(check(rep, "F1").status, "pass");
});

test("missing links.json is skipped, not failed", async () => {
  const f = makeFetch({ "https://fixture.example/links.json": { status: 404, body: "" } });
  const rep = await auditSite(SITE, { fetchImpl: f });
  assert.equal(check(rep, "L1").status, "skip");
  assert.equal(rep.counts.fail, 0);
});

test("HOCON-looking network file warns N3 and skips the JSON-only checks", async () => {
  const body = "{\n  // hocon\n  metadata { description: \"x\" }\n}";
  const f = makeFetch({ "https://fixture.example/fixture.network.json": { status: 200, body } });
  const rep = await auditSite(SITE, { fetchImpl: f });
  assert.equal(check(rep, "N3").status, "warn");
  assert.equal(check(rep, "N5").status, "skip");
});

test("gradeFor thresholds", () => {
  assert.equal(gradeFor(100, { fail: 0 }), "A+");
  assert.equal(gradeFor(90, { fail: 0 }), "A");
  assert.equal(gradeFor(80, { fail: 0 }), "B");
  assert.equal(gradeFor(70, { fail: 0 }), "C");
  assert.equal(gradeFor(55, { fail: 0 }), "D");
  assert.equal(gradeFor(30, { fail: 2 }), "F");
  assert.equal(gradeFor(95, { fail: 1 }), "C+");
});

