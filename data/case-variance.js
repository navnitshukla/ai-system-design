/* Case study #3 — Variance analysis copilot: "Math is Free", v2 on Snowflake.
 * Builds on the author's original design (linked below) and upgrades it with in-warehouse compute,
 * driver analysis, hallucination-proof narration, review workflow, chat and proactive monitoring.
 */
window.CASE_STUDIES.push({
  id: "variance-copilot",
  title: "Variance analysis copilot: “Math is Free”, v2 on Snowflake",
  subtitle: "Month-end variance commentary where the math is exact, the drivers are found automatically, the LLM never writes a number — and finance can ask “why?” any time.",
  story: "Sarah, a senior financial analyst at Meridian Corp (fictional), spends 2–3 hours per variance analysis: compute current vs prior and budget, find what moved, and write commentary. The first AI prototype pasted the whole workbook into an LLM. Version 1 of this design fixed the economics by computing everything deterministically and sending only a compact summary to the model. Version 2 keeps that principle and goes further: compute where the data lives, explain drivers automatically, make numeric hallucination impossible by construction, add sign-off, chat and early warnings.",
  link: { label: "Read the original v1 design: “Math is Free — No Need to Pay AI for Arithmetic”", url: "https://cloudandcoffeewithnavnit.substack.com/p/math-is-free-no-need-to-pay-ai-for" },
  cast: [["Sarah", "Senior financial analyst"], ["Controllers", "Review and sign off commentary"], ["CFO", "Wants early warnings, not month-end surprises"]],

  lanes: [
    { id: "src", name: "Sources" },
    { id: "engine", name: "Deterministic engine" },
    { id: "ai", name: "AI layer" },
    { id: "out", name: "Consumers" }
  ],

  components: [
    { id: "excel",    lane: "src",    col: 1, stage: 0,  k: "user",   t: "Excel workbook",        s: "50K rows",                     sf: "@FIN.UPLOADS",             sfs: "LOAD_WORKBOOK() · Snowpark" },
    { id: "gl",       lane: "src",    col: 2, stage: 2,  k: "store",  t: "GL · budget · forecast", s: "system of record",            sf: "FIN.GL_MONTHLY · BUDGET",   sfs: "conformed account dims" },

    { id: "engine",   lane: "engine", col: 1, stage: 3,  k: "proc",   t: "Variance engine",       s: "variance · % · ratios",        sf: "FIN.V_VARIANCE",           sfs: "SQL / dynamic table" },
    { id: "rules",    lane: "engine", col: 2, stage: 3,  k: "guard",  t: "Materiality rules",     s: "thresholds by class",          sf: "FIN.MATERIALITY_RULES",    sfs: "table, owned by finance" },
    { id: "semantic", lane: "engine", col: 3, stage: 4,  k: "store",  t: "Semantic layer",        s: "metrics defined once",         sf: "FIN.SV_FINANCE",           sfs: "semantic view" },
    { id: "pvm",      lane: "engine", col: 4, stage: 5,  k: "proc",   t: "PVM bridge",            s: "price · volume · mix",         sf: "FIN.V_PVM_BRIDGE",         sfs: "exact decomposition" },
    { id: "drivers",  lane: "engine", col: 4, stage: 5,  k: "model",  t: "Key-driver model",      s: "segments × contribution",      sf: "TOP_INSIGHTS",             sfs: "SNOWFLAKE.ML" },
    { id: "facts",    lane: "engine", col: 5, stage: 6,  k: "store",  t: "Fact table",            s: "id · value · direction",       sf: "FIN.VARIANCE_FACTS",       sfs: "formatted display values" },

    { id: "giant",    lane: "ai",     col: 1, stage: 0, until: 3, k: "model", t: "One giant prompt",  s: "parse + calc + write ✗",      sf: "One giant prompt",         sfs: "~400K tokens ✗" },
    { id: "llm1",     lane: "ai",     col: 1, stage: 3, until: 6, k: "model", t: "LLM commentary (v1)", s: "~2K-token summary",          sf: "AI_COMPLETE",              sfs: "free-text commentary" },
    { id: "narr",     lane: "ai",     col: 1, stage: 6,  k: "model",  t: "Constrained narration", s: "placeholders · no digits",     sf: "AI_COMPLETE",              sfs: "response_format = JSON schema" },
    { id: "gate",     lane: "ai",     col: 2, stage: 7,  k: "guard",  t: "Verification gate",     s: "digits · ids · direction",     sf: "SQL checks + RENDER()",    sfs: "template fallback" },
    { id: "agent",    lane: "ai",     col: 3, stage: 9,  k: "model",  t: "Ask-why agent",         s: "metrics + drivers + commentary", sf: "Cortex Agent",          sfs: "Cortex Analyst on SV_FINANCE" },
    { id: "detect",   lane: "ai",     col: 4, stage: 10, k: "model",  t: "Forecast + anomaly",    s: "daily series",                 sf: "ML FORECAST · ANOMALY_DETECTION", sfs: "trained per series" },

    { id: "report",   lane: "out",    col: 1, stage: 0,  k: "out",    t: "Commentary",            s: "month-end pack",               sf: "FIN.COMMENTARY",           sfs: "versioned" },
    { id: "review",   lane: "out",    col: 2, stage: 8,  k: "user",   t: "Review & sign-off",     s: "approve · edit · publish",     sf: "Streamlit review app",     sfs: "status · reviewer · audit" },
    { id: "chat",     lane: "out",    col: 3, stage: 9,  k: "user",   t: "Ask “why?”",            s: "natural language",             sf: "Snowflake Intelligence",   sfs: "governed by RBAC" },
    { id: "alerts",   lane: "out",    col: 4, stage: 10, k: "guard",  t: "Owner alerts",          s: "material · deduped",           sf: "CREATE ALERT",             sfs: "email / webhook" },
    { id: "metrics",  lane: "out",    col: 5, stage: 11, k: "out",    t: "Cost & quality",        s: "per close",                    sf: "Usage views + eval table", sfs: "tokens · gate pass rate" }
  ],

  stages: [
    { title: "The naive prototype",
      incident: "The prototype pastes the whole workbook — 500 balance sheet rows, 300 P&L lines, 13,712 transactions — into one prompt and asks the LLM to find columns, compute variances, judge materiality and write commentary.",
      ask: ["What are we paying the model to do?", "Would we sign a board pack produced this way?"],
      adds: ["excel", "giant", "report"],
      points: [
        "~400K input tokens and ~10K output tokens per analysis.",
        "Arithmetic is probabilistic: the same subtraction can differ between runs.",
        "Large prompts are slow, and cost scales with file size, not with how much there is to explain."
      ],
      snowflake: ["Nothing yet — this is the anti-pattern we replace."],
      related: ["variance-dont-send-spreadsheet"] },

    { title: "Requirements & token math",
      incident: "Before redesigning, quantify the problem and set the bar finance actually needs.",
      ask: ["What must be exact?", "What needs sign-off?", "What does a good token budget look like?"],
      adds: [],
      table: { head: ["", "Naive (v0)", "Hybrid (v1 / v2)", "Ratio"], rows: [
        ["Input tokens per analysis", "~400,000 (raw workbook)", "~2,000 (material facts)", "~200× fewer"],
        ["Output tokens", "~10,000", "~1,000", "~10× fewer"],
        ["Arithmetic", "Probabilistic", "Deterministic (SQL)", "Exact, reproducible"],
        ["Latency", "45–90 s", "Seconds", "~15–30× faster"],
        ["Original v1 result (blog, at the per-token prices used then)", "$1.35 per analysis", "$0.021 per analysis", "~64× cheaper"]
      ]},
      points: [
        "Non-functional requirements: numbers exact and reproducible; every published sentence traceable to facts; reviewer sign-off; data stays governed; results in seconds.",
        "Measure cost in tokens and credits from usage views — model prices change."
      ],
      snowflake: ["Track tokens per analysis from AI_COMPLETE usage details and account usage views."],
      related: ["variance-dont-send-spreadsheet", "requirements-estimation"] },

    { title: "Data foundation — compute where the data lives",
      incident: "The GL, budget and forecast already land in Snowflake every night. Exporting to Excel, uploading and re-parsing it is wasted work — and a governance gap.",
      ask: ["What is the system of record?", "Who still needs the Excel path?"],
      adds: ["gl"],
      points: [
        "Primary path: GL actuals, budget and forecast tables with conformed account, entity and period dimensions.",
        "Secondary path: teams that live in Excel upload to a stage; a Snowpark procedure parses it into the same shape.",
        "Row access by entity / business unit applies to both."
      ],
      snowflake: ["FIN.GL_MONTHLY, FIN.BUDGET, FIN.FORECAST; @FIN.UPLOADS + LOAD_WORKBOOK() for Excel."],
      related: ["variance-dont-send-spreadsheet", "multi-tenant-isolation"] },

    { title: "Deterministic variance engine (v1’s core idea)",
      incident: "Variances, percentages, ratios such as DSO and materiality are arithmetic and rules — they should never reach a model.",
      ask: ["Which calculations are pure math?", "Who owns materiality thresholds?"],
      adds: ["engine", "rules", "llm1"],
      points: [
        "Variance = current − comparison; variance % = variance ÷ |comparison|; ratios such as DSO.",
        "Materiality as data: absolute and % thresholds per account class, owned by finance.",
        "v1 sends a ~2K-token summary of material items to the LLM for free-text commentary — already ~200× fewer input tokens."
      ],
      snowflake: ["FIN.V_VARIANCE (or a dynamic table for incremental refresh) + FIN.MATERIALITY_RULES."],
      code: { lang: "sql", src:
`CREATE OR REPLACE DYNAMIC TABLE FIN.V_VARIANCE
  TARGET_LAG = '1 hour' WAREHOUSE = FIN_WH
AS
SELECT a.period, a.entity, a.account_id, d.account_name, d.account_class,
       a.actual_amt, b.budget_amt, p.actual_amt                       AS prior_amt,
       a.actual_amt - b.budget_amt                                    AS var_budget,
       DIV0(a.actual_amt - b.budget_amt, ABS(b.budget_amt))          AS var_budget_pct,
       a.actual_amt - p.actual_amt                                    AS var_prior,
       DIV0(a.actual_amt - p.actual_amt, ABS(p.actual_amt))          AS var_prior_pct
FROM FIN.GL_MONTHLY a
JOIN FIN.DIM_ACCOUNT d USING (account_id)
LEFT JOIN FIN.BUDGET b     ON b.period = a.period AND b.entity = a.entity AND b.account_id = a.account_id
LEFT JOIN FIN.GL_MONTHLY p ON p.period = DATEADD('month', -1, a.period)
                          AND p.entity = a.entity AND p.account_id = a.account_id;` },
      related: ["variance-dont-send-spreadsheet"] },

    { title: "Semantic layer — define metrics once",
      incident: "The batch commentary, the dashboard and the future chat assistant each compute “variance to budget” slightly differently.",
      ask: ["Where do metric definitions live?"],
      adds: ["semantic"],
      points: [
        "A semantic view defines actual, budget, prior, variance and variance % once, with business names and synonyms.",
        "Every consumer — commentary pipeline, BI and the agent — queries the same definitions."
      ],
      snowflake: ["FIN.SV_FINANCE semantic view over GL, budget and account dimensions (syntax: see the semantic view docs)."],
      code: { lang: "sql", src:
`CREATE OR REPLACE SEMANTIC VIEW FIN.SV_FINANCE
  TABLES (
    gl   AS FIN.GL_MONTHLY  PRIMARY KEY (period, entity, account_id),
    bud  AS FIN.BUDGET      PRIMARY KEY (period, entity, account_id),
    acct AS FIN.DIM_ACCOUNT PRIMARY KEY (account_id)
  )
  RELATIONSHIPS (
    gl_acct  AS gl (account_id)  REFERENCES acct,
    bud_acct AS bud (account_id) REFERENCES acct
  )
  DIMENSIONS (
    acct.account_name  AS account_name  WITH SYNONYMS = ('account', 'GL account'),
    acct.account_class AS account_class,
    gl.period          AS period
  )
  METRICS (
    gl.actual   AS SUM(gl.actual_amt),
    bud.budget  AS SUM(bud.budget_amt)
  );
-- variance metrics can be added as derived metrics; check current semantic view syntax` },
      related: ["agentic-rag"] },

    { title: "Explain why — PVM bridge + key drivers",
      incident: "Revenue is $4M under budget. v1 said how much; finance needs to know what drove it — across 2,000 products, 12 regions and 5 channels.",
      ask: ["Can the bridge be exact?", "Which segments contributed most?"],
      adds: ["pvm", "drivers"],
      points: [
        "Price, volume and mix effects that sum exactly to the total change — auditable.",
        "Key-driver analysis finds the segment combinations (region × channel × product) with the biggest contribution.",
        "Both are deterministic outputs that become facts for narration."
      ],
      snowflake: ["V_PVM_BRIDGE in SQL; SNOWFLAKE.ML.TOP_INSIGHTS GET_DRIVERS on a labelled view (test vs control)."],
      related: ["key-driver-analysis"] },

    { title: "Constrained narration — the LLM never writes a number",
      incident: "Even with pre-computed facts, a v1 draft says “AR fell 4.6%” — the computed value is 4.41%.",
      ask: ["How do we make a wrong number impossible, not just unlikely?"],
      adds: ["facts", "narr"],
      points: [
        "Facts get IDs and formatted display values.",
        "Structured output (JSON schema): sentences use placeholders like {F3.variance} and list the fact IDs they rely on.",
        "Numbers are rendered from the fact table, never typed by the model."
      ],
      snowflake: ["AI_COMPLETE with response_format JSON schema and temperature 0; FIN.VARIANCE_FACTS as the only source of numbers."],
      related: ["numeric-hallucination-commentary"] },

    { title: "Verification gate",
      incident: "A draft still slips in a literal number, references a fact that doesn’t exist, or says “increase” for a negative variance.",
      ask: ["What must be true before a sentence can be published?"],
      adds: ["gate"],
      points: [
        "Reject literal digits (after removing placeholders), unknown fact IDs and direction words that contradict the sign.",
        "Regenerate once; otherwise fall back to a deterministic template sentence.",
        "If the model is unavailable, publish facts + templates — degrade gracefully, as in v1."
      ],
      snowflake: ["SQL checks over FLATTEN of the draft; RENDER_COMMENTARY() fills values; results logged per sentence."],
      related: ["numeric-hallucination-commentary", "input-output-guardrails"] },

    { title: "Review, sign-off and publish",
      incident: "Controllers must approve commentary before it reaches the board pack, and auditors ask who changed what.",
      ask: ["Who approves?", "What is the audit trail?"],
      adds: ["review"],
      points: [
        "Commentary lifecycle: DRAFT → IN_REVIEW → APPROVED → PUBLISHED, with versions.",
        "Reviewers edit text, not numbers; edits are re-validated by the gate.",
        "Analyst time moves from writing to reviewing."
      ],
      snowflake: ["FIN.COMMENTARY with status, reviewer and version columns; a Streamlit review app; row access by entity."],
      related: ["human-handoff"] },

    { title: "Ask “why?” — the v1 roadmap, delivered",
      incident: "The CFO asks mid-meeting: “Why did accounts receivable drop this month?”",
      ask: ["Can chat use the same metrics, drivers and approved commentary?"],
      adds: ["agent", "chat"],
      points: [
        "An agent answers with Cortex Analyst over the semantic view (numbers), plus tools that read driver facts and approved commentary.",
        "Same governed definitions as the batch pipeline — no second source of truth.",
        "Access follows the user’s role."
      ],
      snowflake: ["Cortex Agent with Cortex Analyst on FIN.SV_FINANCE and a search/tool over FIN.COMMENTARY and FIN.DRIVERS; exposed in Snowflake Intelligence."],
      related: ["agentic-rag", "agent-wrong-tool"] },

    { title: "Proactive — catch variances before close",
      incident: "Inventory ran 15% above plan in week two; nobody noticed until month-end.",
      ask: ["Which deviations are material enough to alert on?", "Who gets the alert?"],
      adds: ["detect", "alerts"],
      points: [
        "Forecast each metric series and flag actuals outside the expected range.",
        "Alert only on new, material anomalies; attach key drivers.",
        "Month-end commentary starts from issues already investigated."
      ],
      snowflake: ["SNOWFLAKE.ML.FORECAST and ANOMALY_DETECTION on daily series; a task persists anomalies; CREATE ALERT notifies owners."],
      related: ["proactive-variance-monitoring"] },

    { title: "Measure cost and quality per close",
      incident: "Leadership asks: what does each close cost, and is the commentary getting better?",
      ask: ["What do we measure?", "What triggers a fix?"],
      adds: ["metrics"],
      points: [
        "Cost: tokens and credits per analysis and per close.",
        "Quality: gate pass rate, reviewer edit distance, time to approval.",
        "Reliability: fallback rate, anomaly alert precision."
      ],
      snowflake: ["Account usage views for AI credits; FIN.COMMENTARY history for edits and approval time; AI Observability for narration evals."],
      related: ["llm-observability", "eval-high-users-unhappy"] }
  ],

  practice: [
    { q: "Why not send the whole spreadsheet to the LLM?", id: "variance-dont-send-spreadsheet" },
    { q: "How do you make numeric hallucination impossible in financial commentary?", id: "numeric-hallucination-commentary" },
    { q: "How do you explain what drove a variance automatically?", id: "key-driver-analysis" },
    { q: "How do you surface material variances before month-end?", id: "proactive-variance-monitoring" },
    { q: "When does a smaller model suffice for narration?", id: "smaller-models" },
    { q: "How do you measure quality and cost of an AI pipeline in production?", id: "llm-observability" }
  ]
});
