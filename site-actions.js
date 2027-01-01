// Registers AgentGrade's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
//
// Each action wraps a method on App.page, the page object app.js exports, so the
// assistant and the page's own buttons share one set of rules.
import { App } from "./app.js";

/**
 * Describes the page's operations as actions the agents can call.
 *
 * The runtime checks arguments against inputSchema before execute runs, and asks the
 * visitor to confirm "irreversible" actions first. Operations refuse bad input by
 * returning {ok: false, reason} and change nothing then.
 */
class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.stateAction());
    actions.register(SiteActions.runAuditAction());
    actions.register(SiteActions.compareAction());
    actions.register(SiteActions.publishAction());
  }

  /**
   * Read: the page's audit state.
   * :return: The action definition.
   */
  static stateAction() {
    return {
      name: "get_audit_state",
      description: "Read AgentGrade's state: the latest selected audit (URL, score, grade, verdict, counts and every check with its code, status, detail and fix), this tab's audit history, the Community Roll, the rulebook codes with their weights and spec sections, and the page's facts and limits. Call it before answering about any audit result, before comparing, and again in each turn that needs the current version.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.state,
    };
  }

  static state() {
    return App.page.getState();
  }

  /**
   * Write: run an audit and make its report the selected one (added to history).
   * :return: The action definition.
   */
  static runAuditAction() {
    return {
      name: "run_audit",
      description: "Audit a public open agentic website from this page: fetch its agent-manifest.json and network file in the visitor's browser and grade them against the browser-checkable Stage 1 criteria of the Open Agentic Web MVP spec. Call it when the visitor asks to audit a site or gives a URL; use the URL they gave. Returns ok true with the audit (score, grade, verdict, counts, checks), which also appears in the report and history, or ok false with a reason when the address is not a valid http(s) URL or an audit is already running. It only reads the remote site; nothing is uploaded.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["url"],
        properties: {
          url: {
            type: "string",
            maxLength: 500,
            description: "The site's address, such as https://your-site.example/ . Without a scheme, https:// is assumed.",
          },
        },
      },
      execute: SiteActions.runAudit,
    };
  }

  static runAudit(args) {
    return App.page.runAudit(args.url);
  }

  /**
   * Read: compare the two most recent audits.
   * :return: The action definition.
   */
  static compareAction() {
    return {
      name: "compare_recent_audits",
      description: "Compare the two most recent audits in this tab's history: scores before and after, the point delta, and each check whose status changed. Read-only. Returns ok false with a reason when fewer than two audits exist.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.compare,
    };
  }

  static compare() {
    return App.page.compareLatest();
  }

  /**
   * Irreversible: publish an audited site to this tab's Community Roll (visitor confirms).
   * :return: The action definition.
   */
  static publishAction() {
    return {
      name: "publish_to_roll",
      description: "Pin an audited site and its grade to the Community Roll on this page. Irreversible: the roll has no unpublish, and in this static site the roll lives only in this tab. Call it only when the visitor asks to publish or add a site to the roll. The URL must be an audit in this tab's history. In the turn you call it, first call website_get_audit_state and wait for its result: this needs the current version. The browser asks the visitor to confirm before anything is published. Returns a receipt and the roll entry, or ok false with a reason (no such audit, already on the roll, stale expectedVersion).",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["url", "expectedVersion"],
        properties: {
          url: {
            type: "string",
            maxLength: 500,
            description: "The exact URL of a site already audited in this tab, as the history lists it.",
          },
          expectedVersion: {
            type: "integer",
            minimum: 0,
            description: "The page's current version, from website_get_audit_state in this turn.",
          },
        },
      },
      execute: SiteActions.publish,
    };
  }

  /**
   * Publish through the same operation the page would use, after the visitor confirms.
   * :param args: The validated, visitor-confirmed arguments.
   * :return: The receipt, or {ok: false, reason} when the page refuses.
   */
  static publish(args) {
    return App.page.publishToRoll(args);
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
