# AI System Design: from interview answer to Snowflake build

[![Live site](https://img.shields.io/badge/live%20site-navnitshukla.com%2Fai--system--design-29b5e8)](https://navnitshukla.com/ai-system-design/)
[![GitHub stars](https://img.shields.io/github/stars/navnitshukla/ai-system-design?style=social)](https://github.com/navnitshukla/ai-system-design/stargazers)

A free, open study site for **AI system design**: production-grade questions with structured interview answers, a **vendor-neutral high-level design (HLD)** and a **Snowflake low-level design (LLD)** with objects, SQL and design decisions. It also has **end-to-end case studies** that show an architecture growing from prototype to production, one incident at a time.

**Live site: https://navnitshukla.com/ai-system-design/**

> **If this helps you prepare for interviews or design real AI systems, please [star the repo](https://github.com/navnitshukla/ai-system-design).** Stars help other engineers find it and tell me which topics to expand next.

---

## What's inside

### End-to-end case studies (interactive architecture stepper)

| Case study | What you learn | Stages |
|---|---|---|
| **ShopNest Assistant: from demo to 10,000 customers** | Take an agentic shopping assistant to production: requirements and capacity math, auth, rate limits and token budgets, guardrails, semantic cache, data freshness (CDC), human handoff, model routing, provider fallback, peak traffic, observability, release. | 13 |
| **CaseFlow: a multi-tenant agent platform on one shared AI gateway** | One gateway, tool server and table set for every tenant: tenant = role, row access by role, entitlements, External OAuth, delegated agent tokens, agent-aware masking, agent-to-agent delegation, tool proxy, attribution and chargeback, lifecycle. Ends with a step-by-step worked example. | 13 |
| **Variance analysis copilot: “Math is Free”, v2 on Snowflake** | Month-end variance commentary where the math is exact: a deterministic variance engine, semantic layer, price/volume/mix bridge and key-driver analysis, narration that never writes a number, a verification gate, sign-off, “ask why” chat and proactive anomaly alerts. Builds on the original [Math is Free](https://cloudandcoffeewithnavnit.substack.com/p/math-is-free-no-need-to-pay-ai-for) design. | 12 |

Each stage shows the **incident**, the **questions to ask**, **what we add**, how it maps to **Snowflake**, and links to deep-dive questions. You can toggle the diagram between **high-level design** and the **Snowflake low-level design**; newly added components are highlighted, and components outside Snowflake are marked.

### Question bank (37 questions)

| Topic | Questions | Examples |
|---|---|---|
| RAG & Retrieval | 8 | RAG over 10M docs under 2 s · fluent but wrong answers · 10K → 100M docs · hybrid search · recall vs precision · agentic RAG · conflicting docs · prompt injection in retrieved docs |
| Agents & Memory | 4 | Wrong tool calls · failure recovery · memory layers · stale memory |
| LLM Fundamentals & Inference | 3 | Parallel training vs sequential decoding · TTFT vs TPS · scaling inference 100× |
| Platform & Governance | 9 | LLM gateway · model cascades · multi-tenant isolation · delegated agent identity · agent-aware masking · delegation chains · third-party tools · attribution · tenant lifecycle |
| Production Readiness | 8 | Is the prototype ready? · requirements and estimation · rate limits · input/output guardrails · semantic cache · CDC freshness · human handoff · observability |
| Finance & Analytics AI | 4 | Don’t send the spreadsheet to the LLM · hallucination-proof financial commentary · key-driver analysis · proactive variance monitoring |
| Evaluation | 1 | High eval scores, unhappy users |

Every question has four tabs:

1. **Interview Answer:** scenario, what the interviewer is testing, 30-second answer, deep dive, trade-off and key takeaway.
2. **High-Level Design:** vendor-neutral architecture diagram.
3. **Low-Level Design · Snowflake:** diagram, Snowflake objects table, SQL and Python with copy buttons, and design decisions.
4. **Build & Video:** step-by-step build plan, with a slot for a video walkthrough.

### Study features

- **Practice mode:** answers are blurred until you reveal them (`R`).
- **Progress tracking:** mark questions as studied (saved in your browser).
- **Search and filters:** by topic, level (Core / Advanced) or "not studied".
- **Keyboard navigation:** `←` / `→` to move between questions or stages, `1`–`4` to switch tabs, `V` to toggle the HLD / Snowflake view, `/` to search.
- **Collapsible sidebar**, dark and light themes, and printable pages.

---

## Run it locally

It's a static site with no build step and no dependencies.

```bash
git clone https://github.com/navnitshukla/ai-system-design.git
cd ai-system-design
python3 -m http.server 8000
# open http://localhost:8000
```

You can also open `index.html` directly in a browser.

## Project structure

```
index.html                 page shell; loads the content files in order
assets/
  app.js                   routing, rendering, diagrams, stepper, search, progress
  styles.css               layout, themes, diagrams, code blocks
  case.css                 case studies, stepper, walkthrough
data/
  sections.js              topics + content schema (read this first)
  rag.js, agents.js, inference.js, platform.js,
  agent-identity.js, production.js, finance.js, eval.js   question bank, one file per topic
  case-studies.js          ShopNest case study
  case-agent-platform.js   CaseFlow case study
  case-variance.js         Variance analysis copilot case study
tools/
  validate.js              checks content fields and cross-links
```

## Add or edit content

All content lives in `data/`. The schemas are documented at the top of `data/sections.js` (questions) and `data/case-studies.js` (case studies).

- **New question:** add an object to the matching topic file with `id`, `section`, `title`, `scenario`, `tests`, `tldr`, `answer`, `tradeoff`, `takeaway`, `hld`, `lld` and `build`.
- **Diagrams:** defined as data (`lanes` → `cols` → nodes) with `N(label, subLabel, kind)`. Kinds: `user`, `proc`, `store`, `model`, `guard`, `decide`, `out`.
- **Link a video:** set `video.youtubeId` on a question. The video is embedded on its Build & Video tab.
- **Mark a build done:** set `build.status` to `"done"` and `build.repo` to the code link.

Validate before committing:

```bash
node tools/validate.js
```

It checks that every question has all the required fields and valid sections, and that every related link, case-study link and diagram component reference resolves.

## Notes and disclaimer

- The Snowflake SQL is a **reference design** to validate while building. Function signatures, parameters and feature availability change, so always check the current [Snowflake documentation](https://docs.snowflake.com/).
- Some designs include components that live **outside Snowflake**, such as CDN/WAF, identity providers and third-party tools. They're marked as external.
- Company names in the case studies (ShopNest, CaseFlow, Meridian Corp, Acme Law, Globex Legal) are **fictional**.
- This is a personal learning project, not an official Snowflake resource.

## Contributing

Suggestions, corrections and new scenarios are welcome. Open an issue or a pull request. Ideas for good contributions:

- New system design questions or case studies
- Corrections to answers or Snowflake SQL
- Build write-ups and videos for existing questions

---

**Found it useful? [Give it a star](https://github.com/navnitshukla/ai-system-design)** and share it with someone preparing for AI system design interviews.
