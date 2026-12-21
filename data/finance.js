/* Finance & Analytics AI — from the "Math is Free" variance analysis case study.
 * Fictional company: Meridian Corp. Snowflake objects in database FIN.
 */
window.QUESTIONS.push(

/* ------------------------------------------------------------------ F1 */
{
  id: "variance-dont-send-spreadsheet",
  section: "analytics",
  title: "Why shouldn’t you send a 50,000-row financial spreadsheet to an LLM to write the variance analysis?",
  scenario: "Meridian’s finance team built a prototype that pastes the whole month-end workbook — balance sheet, P&L and 13,000 transaction lines — into one prompt and asks for variances and commentary.",
  tags: ["variance analysis", "token efficiency", "cost", "deterministic compute", "finance"],
  level: "Core",
  caseStudy: { id: "variance-copilot", stage: 0 },
  related: ["numeric-hallucination-commentary", "key-driver-analysis", "smaller-models"],
  tests: "Whether you split deterministic work (math) from probabilistic work (interpretation) and reason about token economics.",
  tldr: "Because you’re paying a probabilistic model to do arithmetic. ~400K input tokens of raw data vs a ~2K-token summary of pre-computed variances is ~200× more input, slower (minutes vs seconds), cost that scales with file size, and arithmetic that can differ run to run. Compute variances, ratios and materiality deterministically; send the LLM only the material facts to interpret.",
  answer: [
    { h: "What goes wrong", items: [
      "Token volume: the raw workbook is ~400K tokens; a summary of material variances is ~2K (≈200× less input).",
      "Accuracy: LLMs are probabilistic — the same subtraction can come back slightly different; unacceptable in financial reporting.",
      "Latency: very large prompts take far longer to process than a SQL aggregation.",
      "Cost predictability: cost grows with file size, not with how much there is to explain."
    ]},
    { h: "Split the work", items: [
      "Deterministic: parse, compute variance and %, ratios (e.g. DSO), materiality rules, driver decomposition.",
      "LLM: explain what the pre-computed facts mean in business language."
    ]},
    { h: "Result in the original v1 design", items: [
      "$1.35 → $0.021 per analysis (~64×) at the per-token prices used then; processing from ~90 s to a few seconds.",
      "Math became 100% reproducible; only the prose varies."
    ]}
  ],
  tradeoff: "Deterministic pipelines need upfront modelling (account mapping, rules) that a “just ask the LLM” prototype skips — but that work is what makes results auditable.",
  takeaway: "Math is free; pay the model only for interpretation.",
  hld: {
    caption: "Same inputs, two architectures.",
    lanes: [
      { name: "Naive", cols: [
        [N("Workbook", "~400K tokens", "user")],
        [N("One giant prompt", "parse + calc + write", "model")],
        [N("Commentary", "math may vary", "out")]
      ]},
      { name: "Hybrid", cols: [
        [N("Workbook / GL", "", "user")],
        [N("Deterministic engine", "variances · ratios · materiality", "proc")],
        [N("Material facts", "~2K tokens", "store")],
        [N("LLM", "interpret only", "model")],
        [N("Commentary", "exact numbers", "out")]
      ]}
    ]
  },
  lld: {
    caption: "Excel lands on a stage and is parsed by Snowpark; variances are computed in SQL; only material facts are serialised for the model.",
    lanes: [
      { name: "Ingest", cols: [
        [N("@FIN.UPLOADS", "xlsx", "store")],
        [N("LOAD_WORKBOOK()", "Snowpark · pandas", "proc")],
        [N("FIN.TB_MONTHLY", "trial balance by period", "store")]
      ]},
      { name: "Compute", cols: [
        [N("V_VARIANCE", "SQL", "proc")],
        [N("MATERIALITY_RULES", "", "guard")],
        [N("FACTS_JSON", "material rows only", "store")],
        [N("AI_COMPLETE", "commentary", "model")]
      ]}
    ],
    objects: [
      ["@FIN.UPLOADS", "Stage", "Uploaded workbooks (secondary path; GL tables are primary)"],
      ["FIN.LOAD_WORKBOOK", "Python procedure", "Parses the workbook, detects period columns, writes FIN.TB_MONTHLY"],
      ["FIN.V_VARIANCE", "View", "Current vs prior and budget, variance amount and %"],
      ["FIN.MATERIALITY_RULES", "Table", "Thresholds by account class"]
    ],
    code: [
      { title: "Parse a workbook from a stage (Snowpark)", lang: "python", src:
`# CREATE PROCEDURE FIN.LOAD_WORKBOOK(path STRING) ... PACKAGES = ('snowflake-snowpark-python','pandas','openpyxl')
import pandas as pd
from snowflake.snowpark.files import SnowflakeFile

PERIOD_ALIASES = {"current": ["fy24", "current year", "2024 actuals", "cy"],
                  "prior":   ["fy23", "prior year", "2023 actuals", "py"]}

def run(session, path: str) -> str:
    with SnowflakeFile.open(path, "rb", require_scoped_url=False) as f:
        df = pd.read_excel(f, sheet_name="Balance Sheet")
    cols = {c: c.strip().lower() for c in df.columns}
    cur = next(c for c, l in cols.items() if l in PERIOD_ALIASES["current"])
    pri = next(c for c, l in cols.items() if l in PERIOD_ALIASES["prior"])
    out = df.rename(columns={cur: "CURRENT_AMT", pri: "PRIOR_AMT", "Account": "ACCOUNT_NAME"})
    session.create_dataframe(out[["ACCOUNT_NAME", "CURRENT_AMT", "PRIOR_AMT"]]) \\
           .write.save_as_table("FIN.TB_UPLOAD", mode="append")
    return f"loaded {len(out)} rows"` },
      { title: "Only material facts go to the model", lang: "sql", src:
`SELECT ARRAY_AGG(OBJECT_CONSTRUCT(
         'fact_id', v.account_id, 'account', v.account_name,
         'variance', v.variance_amt, 'variance_pct', ROUND(v.variance_pct, 4))) AS facts
FROM FIN.V_VARIANCE v
JOIN FIN.MATERIALITY_RULES r ON r.account_class = v.account_class
WHERE v.period = :period
  AND (ABS(v.variance_amt) >= r.abs_threshold OR ABS(v.variance_pct) >= r.pct_threshold);
-- typically tens of rows → ~2K tokens, regardless of workbook size` }
    ],
    notes: [
      "The token count of the prompt now scales with the number of material variances, not with rows in the workbook.",
      "Keep the workbook path for teams that live in Excel, but prefer the GL tables already in Snowflake.",
      "Express costs as tokens and ratios — per-model prices change; measure actual credits in usage views."
    ]
  },
  build: { status: "planned", steps: [
    "Run the naive prompt on a sample workbook and record input tokens.",
    "Run the hybrid path and record tokens and latency.",
    "Show both side by side."
  ], repo: "" },
  video: { youtubeId: "", notes: "" }
},

/* ------------------------------------------------------------------ F2 */
{
  id: "numeric-hallucination-commentary",
  section: "analytics",
  title: "How do you guarantee an LLM never writes a wrong number in financial commentary?",
  scenario: "Even with pre-computed variances in the prompt, a draft says “AR fell 4.6%” when the computed figure is 4.41%. In a board pack, that’s a restatement.",
  tags: ["hallucination", "structured output", "faithfulness", "finance", "guardrails"],
  level: "Advanced",
  caseStudy: { id: "variance-copilot", stage: 6 },
  related: ["variance-dont-send-spreadsheet", "input-output-guardrails", "rag-fluent-wrong"],
  tests: "Whether you remove the model’s ability to produce numbers, rather than just asking it nicely.",
  tldr: "Don’t let the model write numbers at all. Give it facts with IDs, require structured output whose sentences reference placeholders like {F1.variance}, render the numbers deterministically from the fact table, and run a gate that rejects any draft containing literal digits, unknown fact IDs or direction words that contradict the sign. If the gate fails, fall back to a templated sentence.",
  answer: [
    { h: "Constrain the output", items: [
      "Facts table: fact_id, metric, value, formatted value, direction.",
      "Structured output (JSON schema): sentences with placeholders and the fact_ids they use.",
      "Instruction: never write digits; use placeholders only."
    ]},
    { h: "Render deterministically", items: ["Replace placeholders with formatted values from the facts table in code/SQL — the model never types a number."] },
    { h: "Verify before publishing", items: [
      "No literal digits left in the template text.",
      "Every placeholder refers to an existing fact.",
      "Direction words (increase/decrease) match the sign of the fact.",
      "Fallback: deterministic template sentence if any check fails."
    ]}
  ],
  tradeoff: "Placeholder-only prose is slightly less fluent and needs a renderer and validator, but it turns numeric accuracy from “usually” into “by construction”.",
  takeaway: "The model writes the words; the database writes the numbers.",
  hld: {
    caption: "Numbers flow around the model, not through it.",
    lanes: [
      { name: "Flow", cols: [
        [N("Facts", "id · value · direction", "store")],
        [N("LLM", "structured output · placeholders", "model")],
        [N("Validator", "no digits · ids exist · direction", "guard")],
        [N("Renderer", "fill values", "proc")],
        [N("Commentary", "", "out"), N("Template fallback", "", "guard")]
      ]}
    ]
  },
  lld: {
    caption: "AI_COMPLETE with a JSON schema returns sentence templates; SQL validates; a small function renders values.",
    lanes: [
      { name: "Generate", cols: [
        [N("FIN.VARIANCE_FACTS", "", "store")],
        [N("AI_COMPLETE", "response_format = JSON schema", "model")],
        [N("FIN.DRAFTS", "templates + fact_ids", "store")]
      ]},
      { name: "Gate", cols: [
        [N("REGEXP check", "no digits", "guard")],
        [N("Fact-id + direction check", "", "guard")],
        [N("RENDER()", "fill values", "proc")],
        [N("FIN.COMMENTARY", "status = DRAFT", "out")]
      ]}
    ],
    objects: [
      ["FIN.VARIANCE_FACTS", "Table", "fact_id, account, metric, value, display_value, direction"],
      ["FIN.DRAFTS", "Table", "Model output: sentence templates with placeholders and referenced fact_ids"],
      ["FIN.RENDER_COMMENTARY", "Python UDF", "Replaces {F#.field} placeholders with display values"],
      ["FIN.COMMENTARY", "Table", "Rendered text, validation result, status"]
    ],
    code: [
      { title: "Structured output with placeholders", lang: "sql", src:
`SELECT AI_COMPLETE(
  model => 'claude-sonnet-4-5',
  prompt => 'You write month-end variance commentary. NEVER write digits. ' ||
            'Refer to numbers only with placeholders like {F3.variance} or {F3.variance_pct}. ' ||
            'Facts: ' || TO_JSON(:facts) || ' Drivers: ' || TO_JSON(:drivers),
  response_format => {
    'type': 'json',
    'schema': {
      'type': 'object',
      'properties': {
        'sentences': {
          'type': 'array',
          'items': {
            'type': 'object',
            'properties': {
              'text':     {'type': 'string'},
              'fact_ids': {'type': 'array', 'items': {'type': 'string'}}
            },
            'required': ['text', 'fact_ids']
          }
        }
      },
      'required': ['sentences']
    }
  },
  model_parameters => {'temperature': 0}
) AS draft;` },
      { title: "Validation gate", lang: "sql", src:
`WITH s AS (
  SELECT d.draft_id, d.period, t.index AS sentence_no,
         t.value:text::STRING AS text, f.value::STRING AS fact_id
  FROM FIN.DRAFTS d,
       LATERAL FLATTEN(d.draft:sentences) t,
       LATERAL FLATTEN(t.value:fact_ids, OUTER => TRUE) f
)
SELECT s.draft_id, s.sentence_no,
       -- strip valid placeholders first, then look for any remaining digit
       MAX(IFF(REGEXP_LIKE(REGEXP_REPLACE(s.text, '\\\\{F[0-9]+\\\\.[a-z_]+\\\\}', ''), '.*[0-9].*'), 1, 0)) AS has_literal_digits,
       MAX(IFF(s.fact_id IS NOT NULL AND v.fact_id IS NULL, 1, 0))                                    AS unknown_fact,
       MAX(IFF((CONTAINS(LOWER(s.text), 'increase') AND v.value < 0)
            OR (CONTAINS(LOWER(s.text), 'decrease') AND v.value > 0), 1, 0))                           AS direction_conflict
FROM s
LEFT JOIN FIN.VARIANCE_FACTS v ON v.fact_id = s.fact_id AND v.period = s.period
GROUP BY 1, 2;
-- any 1 → regenerate once, then fall back to the template sentence` },
      { title: "Render placeholders", lang: "python", src:
`import re

def render(template: str, facts: dict) -> str:
    # facts: {"F3": {"variance": "-$12.98M", "variance_pct": "-4.41%"}, ...}
    def sub(m):
        fid, field = m.group(1), m.group(2)
        return facts[fid][field]          # KeyError → validation failure upstream
    return re.sub(r"\\{(F\\d+)\\.(\\w+)\\}", sub, template)` }
    ],
    notes: [
      "Format values (units, rounding, sign) once in the facts table so every report shows the same display value.",
      "Temperature 0 and a fixed schema make drafts consistent; prose may still vary slightly — that’s acceptable.",
      "Log every gate failure; frequent failures usually mean the prompt or fact naming needs work."
    ]
  },
  build: { status: "planned", steps: [
    "Generate drafts for 30 material variances.",
    "Inject a draft with a literal number and a wrong direction word; show the gate catching both.",
    "Render and compare against the facts table."
  ], repo: "" },
  video: { youtubeId: "", notes: "" }
},

/* ------------------------------------------------------------------ F3 */
{
  id: "key-driver-analysis",
  section: "analytics",
  title: "Revenue missed budget by $4M. How do you automatically explain why — not just how much?",
  scenario: "Meridian sells 2,000 products across 12 regions and 5 channels. Analysts spend days slicing pivot tables to find what drove the miss.",
  tags: ["key driver analysis", "price volume mix", "top insights", "root cause", "variance"],
  level: "Advanced",
  caseStudy: { id: "variance-copilot", stage: 5 },
  related: ["variance-dont-send-spreadsheet", "numeric-hallucination-commentary", "proactive-variance-monitoring"],
  tests: "Whether you combine exact accounting decompositions with statistical segment discovery — and keep the LLM for narration.",
  tldr: "Two deterministic layers. First, an exact bridge: price, volume and mix effects that sum precisely to the total variance. Second, segment discovery: a key-driver model that finds which combinations of region, channel, product or customer contributed most to the change. The LLM then narrates those drivers using fact IDs.",
  answer: [
    { h: "Exact bridge (price · volume · mix)", items: [
      "Price = Σ (P₁ − P₀) × Q₁",
      "Volume = (Q₁ total − Q₀ total) × average P₀",
      "Mix = Σ P₀ × (Q₁ − Q₁ total × share₀)",
      "Price + Volume + Mix = Revenue₁ − Revenue₀ exactly — auditable."
    ]},
    { h: "Segment discovery", items: [
      "Label the comparison (actual vs budget, or this month vs last).",
      "A key-driver model searches many dimensions and returns segments ranked by contribution.",
      "Output: “Region = West, Channel = Wholesale contributed −$2.6M (65% of the miss)”."
    ]},
    { h: "Then narrate", items: ["Bridge + top segments become facts; the LLM explains them without computing anything."] }
  ],
  tradeoff: "Statistical segment discovery can surface correlated rather than causal segments; present it as “where the change happened”, and let analysts add the “why” from business context.",
  takeaway: "Decompose exactly, discover segments statistically, narrate last.",
  hld: {
    caption: "Two complementary driver methods feed the commentary.",
    lanes: [
      { name: "Drivers", cols: [
        [N("Sales facts", "price · qty · dims", "store")],
        [N("PVM bridge", "exact", "proc"), N("Key-driver model", "segments × contribution", "model")],
        [N("Driver facts", "with ids", "store")],
        [N("LLM narration", "", "model")],
        [N("“Why” commentary", "", "out")]
      ]}
    ]
  },
  lld: {
    caption: "PVM in SQL; segment discovery with Snowflake’s Top Insights ML function on a labelled view.",
    lanes: [
      { name: "Bridge", cols: [
        [N("FIN.SALES_LINES", "", "store")],
        [N("V_PVM_BRIDGE", "price · volume · mix", "proc")]
      ]},
      { name: "Segments", cols: [
        [N("V_DRIVER_INPUT", "label = actual period", "proc")],
        [N("TOP_INSIGHTS", "GET_DRIVERS", "model")],
        [N("FIN.DRIVERS", "contributor · contribution", "store")]
      ]}
    ],
    objects: [
      ["FIN.V_PVM_BRIDGE", "View", "Exact price, volume and mix effects per period"],
      ["FIN.V_DRIVER_INPUT", "View", "Metric, dimensions and a boolean label (test vs control)"],
      ["FIN.REVENUE_INSIGHTS", "SNOWFLAKE.ML.TOP_INSIGHTS instance", "Stateless key-driver model"],
      ["FIN.DRIVERS", "Table", "Persisted segments with contribution and relative contribution"]
    ],
    code: [
      { title: "Price · volume · mix bridge", lang: "sql", src:
`WITH p AS (
  SELECT product_id,
         SUM(IFF(period = :base, qty, 0))                         AS q0,
         SUM(IFF(period = :curr, qty, 0))                         AS q1,
         DIV0(SUM(IFF(period = :base, revenue, 0)), q0)           AS p0,
         DIV0(SUM(IFF(period = :curr, revenue, 0)), q1)           AS p1
  FROM FIN.SALES_LINES
  WHERE period IN (:base, :curr)
  GROUP BY product_id
), t AS (
  SELECT SUM(q0) AS q0t, SUM(q1) AS q1t, DIV0(SUM(p0 * q0), SUM(q0)) AS avg_p0 FROM p
)
SELECT SUM((p1 - p0) * q1)                              AS price_effect,
       (t.q1t - t.q0t) * t.avg_p0                       AS volume_effect,
       SUM(p0 * (q1 - t.q1t * DIV0(q0, t.q0t)))         AS mix_effect,
       SUM(p1 * q1) - SUM(p0 * q0)                      AS total_change   -- = sum of the three
FROM p, t
GROUP BY t.q0t, t.q1t, t.avg_p0;` },
      { title: "Key-driver segments with Top Insights", lang: "sql", src:
`CREATE SNOWFLAKE.ML.TOP_INSIGHTS IF NOT EXISTS FIN.REVENUE_INSIGHTS();

CREATE OR REPLACE VIEW FIN.V_DRIVER_INPUT AS
SELECT revenue                     AS metric,
       region, channel, product_category, customer_tier,
       period = :curr              AS label            -- TRUE = test period, FALSE = baseline
FROM FIN.SALES_LINES
WHERE period IN (:base, :curr);

CALL FIN.REVENUE_INSIGHTS!GET_DRIVERS(
  INPUT_DATA     => TABLE(FIN.V_DRIVER_INPUT),
  LABEL_COLNAME  => 'label',
  METRIC_COLNAME => 'metric');
-- returns CONTRIBUTOR, METRIC_CONTROL, METRIC_TEST, CONTRIBUTION, RELATIVE_CONTRIBUTION, GROWTH_RATE` }
    ],
    notes: [
      "For actual-vs-budget, build the view as a union of budget rows (label FALSE) and actual rows (label TRUE).",
      "Cast numeric codes to strings if they should be treated as categories; high-cardinality categoricals are capped to the most influential values.",
      "Persist GET_DRIVERS output (e.g. via RESULT_SCAN in a procedure) so commentary and chat use the same driver facts."
    ]
  },
  build: { status: "planned", steps: [
    "Generate synthetic sales with a planted driver (West · Wholesale price cut).",
    "Show PVM bridge summing exactly to the total change.",
    "Show Top Insights surfacing the planted segment."
  ], repo: "" },
  video: { youtubeId: "", notes: "" }
},

/* ------------------------------------------------------------------ F4 */
{
  id: "proactive-variance-monitoring",
  section: "analytics",
  title: "Finance only finds variances at month-end close. How do you surface them while there’s still time to act?",
  scenario: "Inventory spiked 15% above plan in week two, but nobody noticed until close. The CFO wants early warnings — without a flood of noisy alerts.",
  tags: ["anomaly detection", "forecast", "alerts", "monitoring", "finance"],
  level: "Core",
  caseStudy: { id: "variance-copilot", stage: 10 },
  related: ["key-driver-analysis", "llm-observability", "variance-dont-send-spreadsheet"],
  tests: "Whether you move from batch reporting to continuous detection with materiality and routing that avoid alert fatigue.",
  tldr: "Refresh actuals daily, forecast each key metric, and flag observations outside the expected range with time-series anomaly detection. Only alert when the deviation is also material, deduplicate, and route to the account owner with an auto-generated driver summary. Month-end commentary then starts from issues already investigated.",
  answer: [
    { h: "Detect", items: [
      "Forecast each metric series (account × BU) from history.",
      "Flag actuals outside the prediction interval as anomalies.",
      "Compare run-rate to budget for projected month-end variance."
    ]},
    { h: "Filter", items: ["Materiality thresholds per account class.", "Deduplicate: one open alert per series until resolved."] },
    { h: "Act", items: ["Route to the owner with drivers (Top Insights) and a short narrative.", "Track acknowledgement and resolution."] }
  ],
  tradeoff: "More sensitive detection catches issues earlier but creates noise; tune intervals and materiality with owners and measure alert precision.",
  takeaway: "Turn month-end surprises into mid-month alerts — but only the material ones.",
  hld: {
    caption: "Continuous detection with materiality and routing.",
    lanes: [
      { name: "Monitor", cols: [
        [N("Daily actuals", "", "store")],
        [N("Forecast + anomaly model", "", "model")],
        [N("Material?", "thresholds · dedupe", "decide")],
        [N("Driver summary", "", "proc")],
        [N("Owner alert", "", "out")]
      ]}
    ]
  },
  lld: {
    caption: "Snowflake ML Forecast and Anomaly Detection on daily series; a task stores anomalies; an alert notifies owners.",
    lanes: [
      { name: "Models", cols: [
        [N("V_DAILY_SERIES", "series · ts · y", "proc")],
        [N("FIN.AD_MODEL", "ANOMALY_DETECTION", "model"), N("FIN.FC_MODEL", "FORECAST", "model")]
      ]},
      { name: "Run", cols: [
        [N("DETECT_TASK", "daily", "proc")],
        [N("FIN.ANOMALIES", "", "store")],
        [N("ALERT_OWNERS", "material + new", "guard")],
        [N("Email / webhook", "", "out")]
      ]}
    ],
    objects: [
      ["FIN.V_DAILY_SERIES", "View", "One row per series (account × BU) per day"],
      ["FIN.AD_MODEL", "SNOWFLAKE.ML.ANOMALY_DETECTION", "Trained on history; detects out-of-range days"],
      ["FIN.FC_MODEL", "SNOWFLAKE.ML.FORECAST", "Projects month-end for run-rate vs budget"],
      ["FIN.ANOMALIES", "Table", "Detected anomalies with materiality and status"],
      ["FIN.ALERT_OWNERS", "Alert", "Notifies owners of new material anomalies"]
    ],
    code: [
      { title: "Train and detect", lang: "sql", src:
`CREATE OR REPLACE SNOWFLAKE.ML.ANOMALY_DETECTION FIN.AD_MODEL(
  INPUT_DATA        => TABLE(SELECT series, ts, y FROM FIN.V_DAILY_SERIES WHERE ts < DATEADD('day', -7, CURRENT_DATE())),
  SERIES_COLNAME    => 'series',
  TIMESTAMP_COLNAME => 'ts',
  TARGET_COLNAME    => 'y',
  LABEL_COLNAME     => '');

CALL FIN.AD_MODEL!DETECT_ANOMALIES(
  INPUT_DATA        => TABLE(SELECT series, ts, y FROM FIN.V_DAILY_SERIES WHERE ts >= DATEADD('day', -7, CURRENT_DATE())),
  SERIES_COLNAME    => 'series',
  TIMESTAMP_COLNAME => 'ts',
  TARGET_COLNAME    => 'y');
-- persist with: INSERT INTO FIN.ANOMALIES SELECT ... FROM TABLE(RESULT_SCAN(LAST_QUERY_ID())) WHERE is_anomaly` },
      { title: "Alert only on new, material anomalies", lang: "sql", src:
`CREATE OR REPLACE ALERT FIN.ALERT_OWNERS
  WAREHOUSE = FIN_WH
  SCHEDULE = 'USING CRON 0 8 * * * UTC'
  IF (EXISTS (
    SELECT 1 FROM FIN.ANOMALIES a
    JOIN FIN.MATERIALITY_RULES r ON r.account_class = a.account_class
    WHERE a.status = 'NEW'
      AND ABS(a.y - a.forecast) >= r.abs_threshold))
  THEN CALL SYSTEM$SEND_EMAIL('FIN_EMAIL_INT', 'controllers@meridian.example',
         'Material variance detected', 'New material anomalies are waiting in the variance review app.');` }
    ],
    notes: [
      "Train on data that excludes the most recent window you want to evaluate.",
      "Use the forecast to project month-end variance, so alerts say “on track to miss budget by X”.",
      "Attach Top Insights drivers to each alert so owners start from where the change happened."
    ]
  },
  build: { status: "planned", steps: [
    "Generate 2 years of daily series with a planted spike.",
    "Train, detect and persist anomalies.",
    "Show the alert firing only for the material one."
  ], repo: "" },
  video: { youtubeId: "", notes: "" }
}

);
