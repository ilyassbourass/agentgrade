// AgentGrade audit engine.
//
// Reads a public open agentic website's files the way another site's browser would
// (cross-origin fetch), and grades them against the browser-checkable part of the
// Open Agentic Web MVP specification's Stage 1 criteria.
//
// The official checker, `conformance/check_site.mjs` from cognizant-ai-labs/agentic-web,
// remains the authority for Stage 1: it also runs a headless Chrome page check
// (page.runs, page.grounded, page.asks, page.key) that a browser page cannot do for
// other origins. AgentGrade says which checks it ran and what it could not see.
//
// This module has no DOM dependency and no network side effects beyond `fetchImpl`.

export const ENGINE_VERSION = "1.0.0";
export const MAX_NETWORKS = 3;

//** The rulebook: every check AgentGrade can run, in report order. Weights total 47. */
export const RULEBOOK = [
  { code: "S2", id: "site.https", group: "Site", weight: 3, title: "The site's URL uses https", spec: "§3.2, §3.3" },
  { code: "S1", id: "site.manifest", group: "Site", weight: 3, title: "agent-manifest.json is reachable at the site's folder", spec: "§3.2, §3.3" },
  { code: "M1", id: "manifest.read", group: "Manifest", weight: 2, title: "The manifest is a JSON object", spec: "§3.3" },
  { code: "M2", id: "manifest.cors", group: "Manifest", weight: 3, title: "Other sites can read agent-manifest.json (CORS)", spec: "§3.2, §3.3" },
  { code: "M3", id: "manifest.networks", group: "Manifest", weight: 3, title: "networks lists valid entries with a unique name", spec: "§3.3" },
  { code: "M4", id: "manifest.router", group: "Manifest", weight: 2, title: "A path runs the network on a model (llm_router)", spec: "§3.3, §4" },
  { code: "M5", id: "manifest.peer_policy", group: "Manifest", weight: 1, title: "Peer policy: allowed_peers or peer_policy is present", spec: "§3.3" },
  { code: "L1", id: "links.read", group: "Links", weight: 1, title: "links.json, if present, is JSON other sites can read", spec: "§3.3" },
  { code: "N1", id: "network.read", group: "Network", weight: 3, title: "The manifest's hocon loads over https and answers 200", spec: "§3.3" },
  { code: "N2", id: "network.cors", group: "Network", weight: 3, title: "Other sites can read the network file (CORS)", spec: "§3.2, §3.3" },
  { code: "N3", id: "network.parse", group: "Network", weight: 3, title: "The network file is JSON (or HOCON) that parses", spec: "§2, §3.3" },
  { code: "N4", id: "network.data_only", group: "Network", weight: 1, title: "No unresolved substitutions or local paths in the network", spec: "§2, §2.2" },
  { code: "N5", id: "network.agents", group: "Network", weight: 2, title: "tools lists one or more agents with unique names", spec: "§2.1" },
  { code: "N6", id: "network.front_agent", group: "Network", weight: 2, title: "The manifest's front_man is an agent in the network", spec: "§1.2, §3.1, §3.3" },
  { code: "N7", id: "network.model", group: "Network", weight: 2, title: "At least one agent has instructions", spec: "§2.1, §6" },
  { code: "N8", id: "network.references", group: "Network", weight: 3, title: "Every tool an agent lists can be found", spec: "§2.1, §3.1" },
  { code: "N9", id: "network.peers", group: "Network", weight: 1, title: "Partner URLs use https and end in a network name", spec: "§3.2" },
  { code: "N10", id: "network.grounded", group: "Network", weight: 3, title: "The agents can use a grounded capability", spec: "§6" },
  { code: "N11", id: "network.private_context", group: "Network", weight: 2, title: "Every sly_data allow rule names its fields", spec: "§2.1, §3.2, §5" },
  { code: "F1", id: "files.secrets", group: "Files", weight: 4, title: "No API key in the agent files", spec: "§4" },
];

const WEIGHT = Object.fromEntries(RULEBOOK.map((r) => [r.code, r.weight]));
const TITLE = Object.fromEntries(RULEBOOK.map((r) => [r.code, r]));
const GROUP = { S: "Site", M: "Manifest", L: "Links", N: "Network", F: "Files" };

/** Patterns for the key formats the official conformance check scans for. */
const SECRET_PATTERNS = [
  { family: "Anthropic", re: /\bsk-ant-[A-Za-z0-9_-]{24,}/ },
  { family: "OpenRouter", re: /\bsk-or-[A-Za-z0-9_-]{24,}/ },
  { family: "OpenAI", re: /\bsk-(?:proj-)?[A-Za-z0-9_-]{24,}/ },
  { family: "Google", re: /\bAIza[0-9A-Za-z_-]{30,}/ },
  { family: "Groq", re: /\bgsk_[A-Za-z0-9]{30,}/ },
  { family: "Otari", re: /\botk_[A-Za-z0-9_-]{16,}/ },
  { family: "Hugging Face", re: /\bhf_[A-Za-z0-9]{20,}/ },
  { family: "xAI", re: /\bxai-[A-Za-z0-9]{20,}/ },
  { family: "GitHub", re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}|\bgithub_pat_[A-Za-z0-9_]{20,}/ },
  { family: "Bearer token", re: /"authorization"\s*:\s*"Bearer\s+[A-Za-z0-9._-]{12,}"/i },
];

const PLACEHOLDER_RE = /example|placeholder|your[_-]?key|xxxx|000000|123456|dummy|sample|redacted/i;

/**
 * Turn what the visitor typed into a folder URL, a manifest URL and candidate manifest URLs.
 *
 * @param {string} raw The URL (or bare host) the visitor gave.
 * @returns {{ok: boolean, reason?: string, url?: string, folder?: string, manifestUrl?: string, candidates?: string[]}}
 */
export function normalizeTarget(raw) {
  if (typeof raw !== "string") {
    return { ok: false, reason: "Give the site's address as text, for example https://your-site.example/." };
  }
  let s = raw.trim();
  if (!s) {
    return { ok: false, reason: "The address is empty. Paste the site's URL, such as https://your-site.example/." };
  }
  if (s.length > 500) {
    return { ok: false, reason: "That address is too long. Paste the site's root URL, such as https://your-site.example/." };
  }
  if (!/^https?:\/\//i.test(s)) {
    s = "https://" + s;
  }
  let u;
  try {
    u = new URL(s);
  } catch {
    return { ok: false, reason: `"${raw.trim().slice(0, 80)}" is not a valid web address. Example: https://your-site.example/.` };
  }
  if (!/^https?:$/.test(u.protocol)) {
    return { ok: false, reason: "Only http(s) addresses can be audited." };
  }
  if (u.username || u.password) {
    return { ok: false, reason: "Remove the username and password from the address; AgentGrade only reads public pages." };
  }
  u.hash = "";
  u.search = "";

  const segments = u.pathname.split("/").filter(Boolean);
  const last = segments.length ? segments[segments.length - 1] : "";
  let folder;

  if (last === "agent-manifest.json") {
    segments.pop();
    folder = u.origin + "/" + (segments.length ? segments.join("/") + "/" : "");
  } else if (/\.(json|hocon)$/i.test(last)) {
    // A network file (or another json): the folder is its parent.
    segments.pop();
    folder = u.origin + "/" + (segments.length ? segments.join("/") + "/" : "");
  } else if (last && /\.[a-z0-9]+$/i.test(last)) {
    // A page such as index.html: the folder is its parent.
    segments.pop();
    folder = u.origin + "/" + (segments.length ? segments.join("/") + "/" : "");
  } else {
    folder = u.origin + "/" + (segments.length ? segments.join("/") + "/" : "");
  }

  const candidates = [folder + "agent-manifest.json"];
  // A bare name without a dot may be a network URL: the manifest may sit one folder up.
  if (last && !/\.[a-z0-9]+$/i.test(last)) {
    const parent = segments.slice(0, -1);
    const parentFolder = u.origin + "/" + (parent.length ? parent.join("/") + "/" : "");
    if (parentFolder !== folder) {
      candidates.push(parentFolder + "agent-manifest.json");
    }
  }
  return { ok: true, url: u.origin + u.pathname, folder, manifestUrl: candidates[0], candidates };
}

function isLoopback(url) {
  try {
    const h = new URL(url).hostname;
    return h === "localhost" || h === "127.0.0.1" || h === "[::1]" || h === "::1";
  } catch {
    return false;
  }
}

function isHttpsUrl(s) {
  return typeof s === "string" && /^https:\/\//i.test(s);
}

function isUrl(s) {
  return typeof s === "string" && /^https?:\/\//i.test(s);
}

function isMcpUrl(s) {
  return isUrl(s) && /\/mcp(\/|$)|[./-]mcp[./-]|\.mcp\./i.test(s);
}

function isWebActionName(s) {
  return typeof s === "string" && (/^website_[A-Za-z0-9_]+$/.test(s) || /^action:/.test(s) || /^site_action[:_]/.test(s));
}

function isAgentObject(t) {
  return t && typeof t === "object" && typeof t.name === "string" && !t.class && !t.toolbox;
}

function isNonAgentTool(t) {
  return t && typeof t === "object" && typeof t.name === "string" && (!!t.class || !!t.toolbox);
}

function walk(value, fn, path = "$", depth = 0) {
  if (depth > 64) return;
  if (typeof value === "string") {
    fn(value, path);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((v, i) => walk(v, fn, `${path}[${i}]`, depth + 1));
    return;
  }
  if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      fn(k, `${path}.${k}`, true);
      walk(v, fn, `${path}.${k}`, depth + 1);
    }
  }
}

function scanSecrets(text, where, findings) {
  for (const { family, re } of SECRET_PATTERNS) {
    const m = re.exec(text);
    if (m && !PLACEHOLDER_RE.test(m[0])) {
      findings.push({ family, where });
      return;
    }
  }
}

function statusOf(checks, code) {
  return checks.filter((c) => c.code === code);
}

/**
 * Grade a site: fetch its public agent files from the visitor's browser and check them.
 *
 * @param {string} rawUrl The address the visitor typed.
 * @param {{fetchImpl?: Function, now?: () => Date}} [opts]
 * @returns {Promise<object>} The report. Never throws for a bad site; fetch failures become findings.
 */
export async function auditSite(rawUrl, opts = {}) {
  const fetchImpl = opts.fetchImpl || globalThis.fetch;
  const now = opts.now || (() => new Date());
  const target = normalizeTarget(rawUrl);
  if (!target.ok) {
    return { tool: "AgentGrade", engineVersion: ENGINE_VERSION, query: String(rawUrl).slice(0, 200), ok: false, reason: target.reason, checks: [], score: 0, grade: "—", counts: { pass: 0, warn: 0, fail: 0, skip: 0 } };
  }

  const checks = [];
  const add = (code, status, detail, fix) => {
    const meta = TITLE[code] || { title: code, id: code, spec: "", group: GROUP[code[0]] || "Site" };
    checks.push({ code, id: meta.id, title: meta.title, group: meta.group || GROUP[code[0]] || "Site", spec: meta.spec, status, detail, fix: fix || "" });
  };
  const skip = (code, detail) => add(code, "skip", detail, "");

  const at = now().toISOString();
  const base = { tool: "AgentGrade", engineVersion: ENGINE_VERSION, query: String(rawUrl).trim().slice(0, 200), url: target.url, folder: target.folder, at };

  // S2 — https.
  const httpsOk = target.folder.startsWith("https://") || isLoopback(target.folder);
  if (target.folder.startsWith("https://")) {
    add("S2", "pass", "The site's URL uses https.");
  } else if (isLoopback(target.folder)) {
    add("S2", "warn", "This is a loopback address (your own computer). Real visitors and the judges' check need https.", "Host the site on an https address before submitting.");
  } else {
    add("S2", "fail", "The URL uses http, not https. Browsers refuse it from an https page and the official check FAILs an http site without reading it.", "Serve the site over https (any static host does this for you).");
  }

  // Fetch the manifest (try candidates in order).
  let manifestText = null;
  let manifestUrlUsed = null;
  let manifestErr = null;
  for (const cand of target.candidates) {
    try {
      const res = await fetchImpl(cand, { headers: { Accept: "application/json" }, cache: "no-store" });
      const text = await res.text().catch(() => "");
      if (res.ok) {
        manifestText = text;
        manifestUrlUsed = cand;
        break;
      }
      manifestErr = `HTTP ${res.status} for ${cand}`;
    } catch (e) {
      manifestErr = `the browser could not read ${cand} (network error or no CORS header)`;
    }
  }

  if (manifestText === null) {
    add("S1", "fail", `agent-manifest.json could not be read. ${manifestErr || "No answer."} The three usual causes: the file is not there, the host does not send Access-Control-Allow-Origin: * with it, or the site is offline (a bot challenge, 5xx or timeout).`, "Publish agent-manifest.json at the site's folder and serve it with Access-Control-Allow-Origin: *.");
    for (const c of ["M1", "M2", "M3", "M4", "M5", "L1", "N1", "N2", "N3", "N4", "N5", "N6", "N7", "N8", "N9", "N10", "N11", "F1"]) skip(c, "Not checked: agent-manifest.json could not be read.");
    return finalize(base, checks, manifestUrlUsed || target.manifestUrl, 0);
  }

  add("S1", "pass", `Read ${manifestUrlUsed} from this page (cross-origin fetch succeeded).`, "");

  // M1 — JSON object.
  let manifest;
  try {
    manifest = JSON.parse(manifestText);
  } catch (e) {
    add("M1", "fail", `agent-manifest.json is not valid JSON (${String(e.message).slice(0, 120)}).`, "Fix the JSON syntax: double quotes, no trailing commas.");
  }
  if (manifest !== undefined && (manifest === null || typeof manifest !== "object" || Array.isArray(manifest))) {
    add("M1", "fail", "agent-manifest.json must be a JSON object.", "Wrap the manifest's fields in one JSON object.");
    manifest = undefined;
  } else if (manifest !== undefined) {
    add("M1", "pass", "agent-manifest.json parsed as a JSON object.");
  }
  if (manifest === undefined) {
    for (const c of ["M2", "M3", "M4", "M5", "L1", "N1", "N2", "N3", "N4", "N5", "N6", "N7", "N8", "N9", "N10", "N11", "F1"]) skip(c, "Not checked: the manifest could not be parsed.");
    return finalize(base, checks, manifestUrlUsed, 0);
  }

  // M2 — CORS inference: the fetch above succeeded cross-origin from this page.
  add("M2", "pass", "agent-manifest.json was readable across origins from this page, so Access-Control-Allow-Origin allows this site. The official check also accepts only * or the calling origin.", "Keep Access-Control-Allow-Origin: * on agent-manifest.json and on every redirect to it.");

  // M3 — networks.
  const manifestActions = collectManifestActions(manifest);
  const nets = Array.isArray(manifest.networks) ? manifest.networks : null;
  const netErrors = [];
  if (!nets || nets.length === 0) {
    netErrors.push("networks is missing or empty");
  } else {
    if (nets.length > 20) netErrors.push("more than 20 networks");
    const seen = new Set();
    nets.forEach((n, i) => {
      if (!n || typeof n !== "object") { netErrors.push(`networks[${i}] is not an object`); return; }
      for (const k of ["name", "front_man", "hocon"]) {
        if (typeof n[k] !== "string" || !n[k].trim()) netErrors.push(`networks[${i}].${k} must be a non-empty string`);
      }
      if (typeof n.name === "string" && n.name.trim()) {
        if (seen.has(n.name)) netErrors.push(`network name "${n.name}" appears twice`);
        seen.add(n.name);
      }
    });
  }
  if (netErrors.length) {
    add("M3", "fail", `networks: ${netErrors.slice(0, 4).join("; ")}.`, "Give networks entries with name, front_man and hocon strings, each name once.");
  } else {
    add("M3", "pass", `networks lists ${nets.length} network${nets.length === 1 ? "" : "s"}: ${nets.map((n) => n.name).join(", ")}.`);
  }

  // M4 — router.
  const router = manifest.llm_router;
  if (!router || typeof router !== "object") {
    add("M4", "warn", "No llm_router in the manifest. The page must let visitors pick a provider and paste their own key; the judges' page check settles whether a model runs.", "Add llm_router with a default base_url (for example hosted Otari) and a byok_router visitors' keys use.");
  } else {
    const bu = typeof router.base_url === "string" ? router.base_url.trim() : "";
    const byok = typeof router.byok_router === "string" && (/^https:\/\//i.test(router.byok_router) || /^[/.]{1,2}\//.test(router.byok_router));
    if (/^https:\/\//i.test(bu)) {
      add("M4", "pass", `llm_router.base_url is https (${new URL(bu).host}). ${router.publisher_funded ? "The site pays for model calls." : router.mock ? "It is marked mock." : "Visitors' own keys run the network there."}`);
    } else if (bu.startsWith("/") || bu.startsWith("./") || bu.startsWith("../")) {
      add("M4", "pass", "llm_router.base_url is a path on this site.");
    } else if (bu && isLoopback(bu)) {
      add("M4", "warn", "llm_router.base_url points at a loopback host (a local model server). Most visitors run none; they need their own key.", byok ? "Fine to keep with a byok_router." : "Add a usable byok_router so visitors can run the network with their own key.");
    } else if (bu && !/^https:/i.test(bu)) {
      add("M4", "warn", "llm_router.base_url is not an https URL. Browsers refuse it from an https page; only a visitor's own key can run the network.", "Use an https base_url, or a path on this site.");
    } else if (byok) {
      add("M4", "pass", "No default base_url; visitors' own keys run the network at byok_router. The page check settles it.");
    } else {
      add("M4", "warn", "llm_router has no usable base_url or byok_router. The judges' page check settles whether any model runs.", "Set llm_router.base_url to an https OpenAI-compatible router, and byok_router for visitor keys.");
    }
  }

  // M5 — peer policy.
  if (Array.isArray(manifest.allowed_peers)) {
    add("M5", "pass", `allowed_peers lists ${manifest.allowed_peers.length} origin${manifest.allowed_peers.length === 1 ? "" : "s"}.`);
  } else if (manifest.peer_policy && typeof manifest.peer_policy === "object") {
    add("M5", "pass", `peer_policy is present (mode: ${String(manifest.peer_policy.mode || "closed")}).`);
  } else {
    add("M5", "warn", "Neither allowed_peers nor peer_policy is in the manifest. The judges' page check warns about any partner contact before the visitor agrees.", "Add \"allowed_peers\": [] (or the partner origins) or a peer_policy object.");
  }

  let secretFindings = [];
  scanSecrets(manifestText, "agent-manifest.json", secretFindings);

  // L1 — links.json (optional).
  let linkNames = new Set();
  let linksText = null;
  try {
    const res = await fetchImpl(target.folder + "links.json", { headers: { Accept: "application/json" }, cache: "no-store" });
    if (res.ok) {
      linksText = await res.text();
      try {
        const links = JSON.parse(linksText);
        if (links && typeof links === "object" && !Array.isArray(links)) {
          if (links.networks && typeof links.networks === "object") linkNames = new Set(Object.keys(links.networks));
          add("L1", "pass", `links.json is readable JSON${linkNames.size ? `, binding: ${[...linkNames].join(", ")}` : ""}.`);
          scanSecrets(linksText, "links.json", secretFindings);
        } else {
          add("L1", "warn", "links.json is not a JSON object. Callers ignore it.", "Make links.json an object such as {\"version\": 1, \"networks\": {}}.");
        }
      } catch {
        add("L1", "warn", "links.json is not valid JSON. Callers ignore it.", "Fix the JSON or remove the file.");
      }
    } else {
      add("L1", "skip", `No links.json at this folder (HTTP ${res.status}). The file is optional.`);
    }
  } catch {
    add("L1", "skip", "links.json could not be read (missing, no CORS header, or offline). The file is optional.");
  }

  // Networks (up to MAX_NETWORKS).
  const list = (nets || []).filter((n) => n && typeof n === "object" && typeof n.name === "string").slice(0, MAX_NETWORKS);
  if (list.length === 0) {
    for (const c of ["N1", "N2", "N3", "N4", "N5", "N6", "N7", "N8", "N9", "N10", "N11"]) skip(c, "Not checked: the manifest lists no usable network.");
  }

  for (const net of list) {
    const label = net.name;
    const tag = (s) => `[${label}] ${s}`;
    let netUrl;
    try {
      const ref = String(net.hocon || "");
      netUrl = /^https?:\/\//i.test(ref) ? ref : new URL(ref, target.folder).href;
    } catch {
      add("N1", "fail", tag(`hocon "${String(net.hocon).slice(0, 80)}" is not a usable URL.`), "Set hocon to ./<network>.network.json (or a full https URL).");
      for (const c of ["N2", "N3", "N4", "N5", "N6", "N7", "N8", "N9", "N10", "N11"]) skip(c, tag("Not checked: hocon could not be resolved."));
      continue;
    }

    if (netUrl.startsWith("http://") && !isLoopback(netUrl)) {
      add("N1", "fail", tag("hocon points at an http URL that is not loopback. The official check FAILs it without reading it."), "Use an https URL.");
      for (const c of ["N2", "N3", "N4", "N5", "N6", "N7", "N8", "N9", "N10", "N11"]) skip(c, tag("Not checked: hocon must be https."));
      continue;
    }

    let netText = null;
    let netErr = null;
    try {
      const res = await fetchImpl(netUrl, { headers: { Accept: "application/json" }, cache: "no-store" });
      if (res.ok) netText = await res.text();
      else netErr = `HTTP ${res.status}`;
    } catch {
      netErr = "fetch was blocked (network error, or no CORS header)";
    }
    if (netText === null) {
      add("N1", "fail", tag(`The network file at ${netUrl} could not be read (${netErr}).`), "Publish the network file at the manifest's hocon URL and serve it with Access-Control-Allow-Origin: *.");
      add("N2", "fail", tag("Cross-origin fetch of the network file did not succeed, so other sites cannot read it (missing Access-Control-Allow-Origin, or the file is not there)."), "Send Access-Control-Allow-Origin: * with <network>.network.json.");
      for (const c of ["N3", "N4", "N5", "N6", "N7", "N8", "N9", "N10", "N11"]) skip(c, tag("Not checked: the network file could not be read."));
      continue;
    }
    add("N1", "pass", tag(`Loaded ${netUrl} from this page.`), "");
    add("N2", "pass", tag("The network file was readable across origins from this page."));

    let J;
    let isJson = true;
    try {
      J = JSON.parse(netText);
    } catch {
      isJson = false;
    }
    if (!isJson) {
      const looksHocon = /\{/.test(netText) && !/^\s*</.test(netText);
      add("N3", "warn", tag(looksHocon ? "The network file is not JSON. The spec also accepts HOCON (the official checker parses it with the reference parser), but AgentGrade reads JSON in the browser, so the network checks below were skipped." : "The network file is neither JSON nor readable text."), "Publish <network>.network.json as JSON (what build_network.mjs writes) for the in-browser audit to work.");
      for (const c of ["N4", "N5", "N6", "N7", "N8", "N9", "N10", "N11"]) skip(c, tag("Not checked: the network file is not JSON."));
      continue;
    }
    if (!J || typeof J !== "object" || Array.isArray(J)) {
      add("N3", "fail", tag("The network file must be a JSON object."), "Fix the file's top-level structure.");
      for (const c of ["N4", "N5", "N6", "N7", "N8", "N9", "N10", "N11"]) skip(c, tag("Not checked: the network file is not a JSON object."));
      continue;
    }
    add("N3", "pass", tag("Parsed as JSON."));
    scanSecrets(netText, `${label}.network.json`, secretFindings);

    // N4 — data only.
    const subs = [];
    const localPaths = [];
    walk(J, (s, p) => {
      if (/\$\{[^}]+\}/.test(s)) subs.push(p);
      if (/(\/Users\/|\/home\/[a-z]|[A-Za-z]:\\|file:\/\/)/.test(s)) localPaths.push(p);
    });
    if (subs.length) add("N4", "fail", tag(`Unresolved substitutions such as \${...} at ${subs.slice(0, 3).join(", ")}. The published file must be data only.`), "Build the published .network.json with build_network.mjs so includes and substitutions are resolved.");
    else if (localPaths.length) add("N4", "warn", tag(`A value looks like a path on the publisher's computer (${localPaths.slice(0, 3).join(", ")}).`), "Use a URL instead of a local path.");
    else add("N4", "pass", tag("No unresolved substitutions or local paths."));

    // N5 — agents.
    const toolsList = Array.isArray(J.tools) ? J.tools : [];
    const agents = toolsList.filter(isAgentObject);
    const nonAgents = toolsList.filter(isNonAgentTool);
    const names = agents.map((a) => a.name);
    const dupes = names.filter((n, i) => names.indexOf(n) !== i);
    if (agents.length === 0) {
      add("N5", "fail", tag("tools lists no agent objects (each needs a name, and no class or toolbox)."), "Add one or more agent objects under tools.");
    } else if (dupes.length) {
      add("N5", "fail", tag(`Agent names must be unique; repeated: ${[...new Set(dupes)].join(", ")}.`), "Give every agent its own name.");
    } else {
      add("N5", "pass", tag(`${agents.length} agent${agents.length === 1 ? "" : "s"}: ${names.join(", ")}${nonAgents.length ? ` (+${nonAgents.length} coded/toolbox tool${nonAgents.length === 1 ? "" : "s"})` : ""}.${agents.length === 1 ? " One agent gets an INFO in the official check." : ""}`));
    }

    // N6 — front_man.
    if (typeof net.front_man === "string" && names.includes(net.front_man)) {
      add("N6", "pass", tag(`front_man "${net.front_man}" is an agent in the network.`));
    } else {
      add("N6", "fail", tag(`The manifest's front_man "${String(net.front_man)}" is not an agent in the network (agents: ${names.join(", ") || "none"}).`), "Set front_man to one of the agent names in the network file.");
    }

    // N7 — instructions.
    const withInstr = agents.filter((a) => typeof a.instructions === "string" && a.instructions.trim().length > 0);
    if (withInstr.length > 0) {
      add("N7", "pass", tag(`${withInstr.length} of ${agents.length} agent${agents.length === 1 ? "" : "s"} carr${withInstr.length === 1 ? "ies" : "y"} instructions.`));
    } else {
      add("N7", "fail", tag("No agent has instructions. A network runs on a model through its agents' instructions."), "Write instructions for the front agent (and every agent meant to run on a model).");
    }

    // N8 — references.
    const netLinks = J.links && typeof J.links === "object" ? new Set(Object.keys(J.links)) : new Set();
    const linkSlots = Array.isArray(J.link_slots) ? new Set(J.link_slots) : new Set();
    const toolNames = new Set(nonAgents.map((t) => t.name));
    const known = new Set([...names, ...toolNames, ...netLinks, ...linkSlots, ...linkNames, ...manifestActions]);
    const unknownRefs = [];
    const badObjects = [];
    const checkTools = (owner, list) => {
      if (!Array.isArray(list)) return;
      for (const t of list) {
        if (typeof t === "string") {
          if (known.has(t) || isWebActionName(t) || isUrl(t) || /^\/[A-Za-z0-9_.-]+$/.test(t)) continue;
          unknownRefs.push(`${owner} → "${t.slice(0, 60)}"`);
        } else if (t && typeof t === "object") {
          if (typeof t.url === "string" && (isUrl(t.url) || /^[./]/.test(t.url))) continue;
          badObjects.push(`${owner} → an object entry with no usable url`);
        } else {
          unknownRefs.push(`${owner} → an entry that is neither a name nor an object`);
        }
      }
    };
    for (const a of agents) checkTools(a.name, a.tools);
    for (const t of nonAgents) checkTools(t.name, t.tools);
    if (unknownRefs.length || badObjects.length) {
      add("N8", "fail", tag(`Unresolved tool references: ${[...unknownRefs, ...badObjects].slice(0, 5).join("; ")}.`), "Each entry in an agent's tools must be a local agent/tool name, a website_<action> from actions.agentTools, a peer network URL, an MCP URL/descriptor, or a name links.json binds.");
    } else {
      add("N8", "pass", tag("Every tool an agent lists resolves (local agents/tools, website_* actions, URLs or linked names)."));
    }

    // N9 — peers.
    const peerUrls = [];
    const collect = (list) => {
      if (!Array.isArray(list)) return;
      for (const t of list) if (isUrl(t) && !isMcpUrl(t)) peerUrls.push(t);
    };
    for (const a of agents) collect(a.tools);
    const peerProblems = peerUrls.filter((u) => !isHttpsUrl(u) || /\/$/.test(u) || /\.(json|hocon)$/i.test(u));
    if (peerProblems.length) {
      add("N9", "warn", tag(`Partner URLs should use https, have no trailing slash and no file name: ${peerProblems.slice(0, 3).join(", ")}.`), "Name a partner by its network URL, e.g. https://partner.example/partner_network.");
    } else {
      add("N9", "pass", tag(peerUrls.length ? `${peerUrls.length} partner URL${peerUrls.length === 1 ? "" : "s"} look right.` : "No partner URLs to check."));
    }

    // N10 — grounded.
    let grounded = false;
    for (const a of agents) {
      const list = Array.isArray(a.tools) ? a.tools : [];
      for (const t of list) {
        if (typeof t === "string") {
          if (isWebActionName(t) || isUrl(t)) grounded = true;
          if (manifestActions.has(t)) grounded = true;
          if (toolNames.has(t)) grounded = true; // a coded or toolbox tool the agent lists
        } else if (t && typeof t === "object" && typeof t.url === "string") {
          grounded = true;
        }
      }
    }
    if (manifestActions.size > 0) grounded = true;
    if (grounded) {
      add("N10", "pass", tag("The agents can use a grounded capability (a website_* action, a URL tool, a coded/toolbox tool, or actions.agentTools)."));
    } else {
      add("N10", "warn", tag("The files show no grounded capability for any agent. Add a website_* action (listed in actions.agentTools), an MCP server, a coded tool or a toolbox tool; the judges' page check also settles this at runtime."), "Register a site action whose name is in manifest actions.agentTools and list website_<name> in the agent's tools.");
    }

    // N11 — private context: every sly_data allow rule names its fields.
    const privateBad = [];
    const checkSly = (val) => {
      if (val === true || val === "*") return true;
      if (Array.isArray(val) && val.some((x) => x === "*" || x === true)) return true;
      if (val && typeof val === "object" && Object.prototype.hasOwnProperty.call(val, "*")) return true;
      return false;
    };
    const scanAllow = (obj, path) => {
      if (!obj || typeof obj !== "object") return;
      if (Object.prototype.hasOwnProperty.call(obj, "sly_data") && checkSly(obj.sly_data)) privateBad.push(`${path}.sly_data`);
      for (const [k, v] of Object.entries(obj)) {
        if (v && typeof v === "object") scanAllow(v, `${path}.${k}`);
      }
    };
    scanAllow(J, "$");
    if (privateBad.length) {
      add("N11", "fail", tag(`sly_data allow rules pass every field (true or "*") at ${privateBad.slice(0, 3).join(", ")}.`), "Name the fields each rule passes, or set false.");
    } else {
      add("N11", "pass", tag("No sly_data rule passes every field (true or \"*\")."));
    }
  }

  // F1 — secrets across every file read.
  if (secretFindings.length) {
    const fam = [...new Set(secretFindings.map((s) => `${s.family} in ${s.where}`))];
    add("F1", "fail", `A value that looks like an API key was found: ${fam.join("; ")}. Anyone can read these public files.`, "Revoke the key, then remove it from the published files and keep keys in the page's settings at runtime.");
  } else {
    add("F1", "pass", "No API key pattern found in the manifest, links.json or the network files read.");
  }

  return finalize(base, checks, manifestUrlUsed, list.length);
}

function collectManifestActions(manifest) {
  const out = new Set();
  const add = (v) => {
    if (typeof v === "string") out.add(v);
    else if (v && typeof v === "object" && typeof v.name === "string") out.add(v.name);
  };
  const scan = (obj) => {
    if (!obj || typeof obj !== "object") return;
    for (const [k, v] of Object.entries(obj)) {
      const key = k.toLowerCase();
      if (key === "agenttools" || key === "agent_tools") {
        if (Array.isArray(v)) v.forEach(add);
      } else if ((key.includes("action") || key === "x-site-actions") && Array.isArray(v)) {
        v.forEach(add);
      } else if (v && typeof v === "object") {
        scan(v);
      }
    }
  };
  scan(manifest.actions || {});
  scan(manifest);
  return out;
}

function finalize(base, checks, manifestUrl, networkCount) {
  let earned = 0;
  let total = 0;
  const counts = { pass: 0, warn: 0, fail: 0, skip: 0 };
  for (const c of checks) {
    counts[c.status] = (counts[c.status] || 0) + 1;
    if (c.status === "pass" || c.status === "warn" || c.status === "fail") {
      const w = WEIGHT[c.code] || 1;
      total += w;
      earned += c.status === "pass" ? w : c.status === "warn" ? w * 0.5 : 0;
    }
  }
  const score = total > 0 ? Math.round((100 * earned) / total) : 0;
  const grade = gradeFor(score, counts);
  let verdict;
  if (counts.fail === 0 && counts.warn === 0) {
    verdict = "No problems found in the checks AgentGrade ran.";
  } else if (counts.fail === 0) {
    verdict = `No blocking issue found in the browser checks — ${counts.warn} warning${counts.warn === 1 ? "" : "s"} to review.`;
  } else {
    verdict = `${counts.fail} blocking issue${counts.fail === 1 ? "" : "s"} found — fix ${counts.fail === 1 ? "it" : "them"}, then re-run.`;
  }
  return {
    ...base,
    ok: true,
    manifestUrl: manifestUrl || base.manifestUrl,
    networksChecked: networkCount,
    score,
    grade,
    verdict,
    counts,
    checks,
    note: "AgentGrade runs the browser-checkable part of Stage 1 from this page. The official conformance/check_site.mjs also runs a headless-Chrome page check (page.runs, page.grounded, page.asks, page.key) on your public URL.",
  };
}

/** Letter grade from the weighted score. */
export function gradeFor(score, counts = {}) {
  if (counts.fail > 0 && score > 84) return "C+";
  if (score >= 97) return "A+";
  if (score >= 88) return "A";
  if (score >= 78) return "B";
  if (score >= 65) return "C";
  if (score >= 50) return "D";
  return "F";
}

