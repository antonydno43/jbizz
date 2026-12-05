# JAI — JBizz Artificial Intelligence (deterministic engine, `jai-det-1.0.0`)

JAI is **not** a generative model and uses **no external AI service**. It is a transparent, testable pipeline.

```
text ─▶ language.ts      normalise digits/case, collapse phrases (follow-up, cash flow, "agle hafte"…),
                         tokenise, map Hindi/Hinglish words → canonical English tokens, drop fillers
     ─▶ classifier.ts    23 intents scored by weighted regex features → confidence (strength × margin, affine-calibrated)
     ─▶ entities.ts      amount (12000 / 12,000 / 12k / 25 thousand / 1.5 lakh / paanch hazaar, BigInt fixed-point),
                         quantity, relative dates (today, kal, next Monday, 15th, agle hafte; timezone via org "today"),
                         person (keyword/particle patterns), product/SKU, stage, report type, email, phone
     ─▶ parser.ts        ParsedCommand {intent, entities, confidence, risk, requiresConfirmation, proposedAction}
     ─▶ server.ts plan() validate against DB (fuzzy customer match: Jaro-Winkler + trigram; SKU exact then fuzzy),
                         RBAC check, clarification questions, proposal row
     ─▶ UI confirmation card ─▶ server.ts confirm(): zod re-validation, role re-check, atomic claim, domain service, audit
```

Public interface: `parseCommand` (jai.parse), `plan`/`confirm`/`reject` (jai.execute), `learn` (feedback), `evaluateEngine` (jai.evaluate),
`composeMessage` + `composeBriefing` (jai.compose), `insights.ts` (forecastDaily, scoreLead, suggestReorder, zScore/IQR anomalies, paymentDelayRisk).

**Executable intents (12):** create_invoice, record_payment, add_contact, add_lead, move_lead_stage, schedule_followup, create_task, add_stock, create_expense (all behind confirmation) and read-only:
check_stock, show_report, summarize_day, analyze_revenue, forecast_cash_flow, identify_overdue_payments, find_customer, find_invoice, summarize_customer, summarize_lead, suggest_reorder, generate_message.
**Recognised but not executable:** create_quote (no quotes module), send_reminder (needs a messaging integration — JAI lists overdue customers and drafts the text instead).

**Safety:** no SQL/code generation; permissions from the intent table (`INTENT_META`) are checked at plan **and** confirm; proposals are single-use; history/feedback rows are org-scoped.
**Learning:** `engine_feedback` stores per-org feedback (accepted/edited/rejected/helpful/unhelpful). **Scheduled per-org weight adjustment is not implemented** (the classifier accepts `weights` but nothing computes them yet).
**Voice:** optional browser SpeechRecognition (feature-detected; uses the browser vendor's speech service, not offline recognition).
**Hindi:** Devanagari is supported via lexicon + a light transliterator (राजेश → rajesh) so names can be matched against Latin-script records.
