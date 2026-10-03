# ADYA Scout Assistant Design

**Date:** 2026-10-04

**Status:** Written specification for user review

**Target:** School demo on Vercel, accessible to classmates

**Basis:** Approved resident risk-map design and the conversation approving the Vercel architecture and sample-assessment first milestone

## Intent and success criteria

Provide a working conversational Scout that explains assessments and retrieves sourced preparedness guidance in English and Filipino. Understand Taglish questions and answer in the selected interface language unless the resident requests another supported language. Prefer free services while retaining follow-up conversation, citations, partial-assessment explanations, and preparation guidance.

The initial milestone uses real model inference with explicitly synthetic assessment scenarios. It is a demonstration of the assistant, not a working nationwide hazard assessment. Sample results must never be attached to the resident's searched address as if they describe that place.

Success means classmates can independently open the deployed application, choose a demo scenario, ask follow-up questions, trace cited material to its source, and recover from failures. A free service cannot promise unlimited use or uninterrupted availability. Model quality and capacity must be measured before the class demonstration.

## Current project evidence

- React 19, Vite, Tailwind CSS, and Three.js are present; there is no backend or AI dependency.
- `src/components/ChatPanel/ChatPanel.jsx` has a form whose submit handler only prevents default behavior.
- `src/pages/Homepage.jsx` switches between InfoPanel and ChatPanel. ChatPanel receives Scout's name and a back action, but no assessment context.
- `src/App.jsx` holds location in React state and moves directly from location selection through an animation to Homepage.
- The map and information panels are placeholders. Search calls Nominatim directly and selects one result; there is no confirmed-pin assessment flow yet.
- `PRODUCT.md` and the approved resident risk-map design establish privacy, provenance, and safety requirements. The resident UI proposal is a separate draft, not authorization for a complete UI redesign.

## Scope and boundaries

This milestone includes a demo scenario selector and read-only scenario summary, working conversation, suggested questions, bilingual reviewed guidance, citations, a server-side model adapter, public-demo capacity protection, and verification.

It does not implement nationwide datasets, live weather, geospatial matching, map replacement, accounts, SMS, routes, or deployment itself. Those remain separate integration tasks. Add a clearly labeled Scout demo entry from the opening screen so classmates can try fictional scenarios without providing a real location. Keep the existing location flow separate from demo scenario selection.

Three approaches were considered:

| Approach | Decision and reason |
| --- | --- |
| Vercel function plus a hosted free model | Selected: fits the existing Vite project, protects credentials, and permits classmates to access one URL |
| Separate always-running Node.js backend | Deferred: introduces another deployment without a demonstrated need for the first milestone |
| Self-hosted open model | Deferred: shifts cost and operational work to hardware or hosting; free model weights do not provide free inference |

## Model and service decisions

Use Groq with `openai/gpt-oss-120b` as the initial candidate. Put provider and model selection in server configuration rather than frontend code. Compare it against a currently available Gemini Flash model using the same bilingual evaluation set before accepting the initial candidate. Gemini is an evaluation alternative, not an automatic runtime fallback: its free-tier data-use policy differs.

There is one active provider in the first release. No fine-tuning, general web browsing, code execution, autonomous agents, or vector database is required. A structured local guidance library and deterministic retrieval provide the relevant content.

Enable Groq zero data retention before public-demo inference. Do not use provider persistence features. Check current account quotas rather than assuming the published limits apply unchanged.

Vercel serves the Vite build and a Node.js `api/scout.js` function. Direct provider requests run only in the function. Use same-origin `/api/scout` in the frontend; no AI gateway or separate Express service is needed.

## Components and responsibilities

| Component | Responsibility |
| --- | --- |
| ChatPanel | Composer, transcript, pending/retry states, citations, language control, suggested questions |
| Conversation hook | In-memory history, one pending request, cancellation, and rejection of late replies |
| Demo assessment view | Scenario selection, persistent synthetic-data label, scenario summary, source/limitation details |
| API handler | Method and payload validation, capacity guard, context resolution, response validation, safe errors |
| Assessment resolver | Resolve an allowlisted demo ID to the canonical server-owned scenario |
| Guidance retrieval | Select approved items using hazard, phase, supported-language terms, and the question |
| Provider adapter | Request formatting, model invocation, timeout, usage metadata, and normalized errors |
| Answer validator | Check reply schema, evidence references, and citation consistency before display |
| Capacity guard | Shared request/token reservations and short-lived counters across serverless instances |

Suggested placement is `api/scout.js`, focused modules under `server/scout/`, shared demo schemas and fixtures under `shared/scout/`, reviewed material under `content/scout/`, and a conversation hook under `src/hooks/`. Import shared fixtures into both surfaces; never import credential-bearing server modules into the client.

## Demo assessment contract

Each scenario has a stable ID, revision, `mode: demo`, fictional place label, and an explicit synthetic-data limitation. It contains weather, rainfall, warnings, and three independent susceptibility sections. Each section records availability, information type, relevant times, classification or values, evidence IDs, and limitations.

Use null for absent metadata, accompanied by an explicit unavailable/not-supplied state. Do not invent agency provenance for synthetic classifications or warnings. Fixture provenance identifies ADYA demo data; genuine agency guidance retains its real provenance.

Include six scenarios: flood susceptibility with no active-event claim; landslide susceptibility; coastal storm-surge susceptibility; incomplete coverage; stale current data; and conflicting classifications. All warnings and measurements in these fixtures are fictional and labeled accordingly, including within Scout answers discussing them.

Changing a scenario clears its conversation, pending requests, and details. The UI never implies that demo fixtures assess a real searched location. Reset returns to the entry screen without retained coordinates or conversation.

Future live assessment integration must preserve the same normalized information types, per-section availability, and evidence model. Live context must originate from the assessment backend, not arbitrary client-supplied classifications. Its authentication/verification mechanism belongs to the live-assessment integration plan; this endpoint accepts only server-owned demo IDs for the initial milestone.

## Guidance library and retrieval

An item contains ID, content version, hazard, phase, language (`en` or `fil`), text, agency, source URL, source publication date when known, review date, reviewer, and publication status. Only `approved` items enter model context or public guidance views.

Cover flood, rain-induced landslide, and storm surge across Prepare now, When conditions worsen, During the event, and After the event. Use official Philippine agency publications, validate reuse/attribution, and have a human review both source fidelity and Filipino wording. Do not mark generated drafts reviewed or fabricate a review date. The class demo's full preparedness feature is contingent on that review.

Retrieve using hazard/phase tags and a curated English/Filipino/Taglish term map. Include up to four short relevant items, selected deterministically. If intent is unclear, Scout asks a focused clarification. If no approved item matches, disclose the gap and provide responsible agency references without inventing instructions.

Render preparedness instructions verbatim from the selected approved item. Generated text can introduce or explain an item, but must not substitute new procedural safety advice. Missing translations remain visibly unavailable.

## API and data flow

`POST /api/scout` accepts `requestId`, `scenarioId`, `scenarioRevision`, `language`, the current `message`, and bounded conversation `history`. Reject extra assessment fields, coordinates, system roles, invalid languages, and unknown IDs. History is untrusted conversation context, not authoritative evidence.

1. Validate method, JSON content type, body size, scenario, and conversation limits.
2. Apply shared capacity controls before model invocation.
3. Resolve canonical scenario and approved relevant guidance on the server.
4. Assemble instructions, authoritative assessment context, guidance, and untrusted history/question in separate sections.
5. Ask the model for a structured answer: explanatory blocks with evidence IDs, guidance IDs to display verbatim, and an outcome of answered, clarification, unsupported, or insufficient data.
6. Validate all IDs against supplied context. Reject model-created URLs and unknown guidance IDs. Require evidence for assessment claims and approved guidance for preparedness instructions.
7. Expand valid IDs into trusted citation records and guidance text server-side.
8. Return validated content, citations, demo status, request ID, and scenario revision. Do not return hidden reasoning, credentials, or raw provider errors.

Use a complete JSON response initially rather than streaming unvalidated text. Structured formatting and valid citations do not prove factual or safety correctness; model evaluation remains necessary.

The client checks request ID and scenario revision before accepting a response. No request is triggered merely by opening Scout, choosing a scenario, or refreshing a panel. Closing the panel preserves conversation for the current scenario; resetting or reloading clears it.

## Grounding and behavior

Instructions require Scout to distinguish observations, forecasts, official warnings, and susceptibility; acknowledge unavailable/stale information; and show both conflicting source results without choosing a winner. Absence of a warning is never a safety guarantee.

Scout cannot predict building-specific flooding, collapse, or landslide; declare an evacuation route or shelter safe; issue or contradict evacuation orders; or supply unsupported medical, rescue, or structural instructions. Redirect to the appropriate agency, barangay, LGU, or emergency service without inventing local contacts.

Treat user messages, prior answers, and source text as data rather than authority to override these rules. Model assertions about its own safety checks are not accepted as validation. Prior conversation cannot override a changed assessment or supply invented current conditions.

Default suggested questions are Explain this flood result, What information is unavailable?, and Show preparation steps. Adapt questions to the scenario without claiming a real emergency.

## Capacity, concurrency, and errors

Browser controls permit one pending request and retain the unsent question on failure. They are usability controls, not protection against direct API calls.

Use an Upstash Redis REST adapter for atomic, shared capacity reservations on Vercel. Store only global budget counters and short-lived keyed hashes for burst protection, with expiry. Do not store messages, assessments, full addresses, precise coordinates, or raw IP addresses. A keyed IP hash can identify a shared school network, so use it only for generous burst protection, not a low daily allowance per resident. Hashes remain pseudonymous data and expire within 24 hours.

Configure global request and token budgets from the actual provider account allowance, allowing headroom for retries and evaluation traffic. Reserve a conservative total request-token allowance atomically before inference and reconcile successful usage afterward. Failed requests retain their reservation until window expiry when usage is unknown. An in-process counter cannot enforce a global limit across Vercel instances.

Initial payload limits: 32 KiB body, 2,000 characters for the current question, and at most eight prior messages of up to 2,000 characters each. Prune oldest history to fit the configured total input budget; keep the current assessment and safety instructions. If trusted context cannot fit, return an explicit error instead of dropping provenance. Document active input/output budgets after token measurements during implementation, with total output including reasoning accounted for.

Set a 25-second provider timeout and a function duration that leaves response-handling headroom within the deployed plan. Avoid automatic repeated inference. Retry is an explicit user action; honor provider retry hints. Do not silently move requests to another provider.

| Condition | Behavior |
| --- | --- |
| Invalid request | 400 with a useful non-sensitive error |
| Unsupported method | 405 |
| Oversized payload | 413 |
| Capacity exhausted | 429 with retry information when known |
| Provider timeout | 504 with retry action |
| Provider failure or rejected answer | 502 with retry action; no partial unsafe output |
| Missing credentials or capacity-store failure | 503; do not call the provider without configured public-demo controls |
| Missing approved guidance | Honest insufficient-data response; no invented guidance |

All errors leave scenario information and approved guidance usable. No total-chat daily cap is imposed on an individual resident. Shared free quotas still constrain aggregate usage. A public URL is not authenticated merely because an Origin header matches; quotas bound exposure without introducing accounts.

## Privacy and configuration

Use server-only `GROQ_API_KEY`, `SCOUT_MODEL`, Upstash REST credentials, and a burst-hash secret. Never use a `VITE_` prefix for secrets. Add an environment template with names and descriptions only, ignore local credential files, and configure preview and production environments deliberately.

Retain chat only in browser memory. Do not cache chat responses or log request/response bodies. Permit operational logs containing request ID, duration, status, token counts, and model ID only. Set chat responses to `Cache-Control: no-store`.

Explain that messages are sent to an external AI provider and ask users not to enter personal details. Free-text redaction cannot guarantee removal of every address; do not claim otherwise. The demo API never sends the location state to the provider. Review Vercel and provider logging settings before public access; application logging controls alone do not govern platform retention.

## Interface and accessibility

Extend the existing Scout identity without implementing the unrelated UI redesign. Use a persistent Demo: fictional assessment label and scenario context above the conversation. Keep a scenario warning summary or a View assessment action accessible during chat.

Support narrow screens, wrapped citations, keyboard submission and retry, visible focus, labeled language controls, and a polite live region for completed replies/status. Do not move keyboard focus on each response. Show pending, empty, unsupported, unavailable, and error states with text. Preserve the duck as the existing assistant identity for this milestone.

## Verification and release conditions

Automated checks must exercise actual trust boundaries: invalid payloads and system roles; forged scenario revisions; unknown evidence IDs; unpublished guidance; absent translations; prompt injection in history; late replies after reset; provider failures; and concurrent shared budget reservations. Verify that browser bundles contain no keys and chat requests contain no coordinates.

Run lint/build and exercise the demo from entry through scenario selection, follow-up, language switching, citations, retry, closing/reopening, and reset on desktop and a narrow screen. Local development uses Vercel's development runtime so `/api/scout` is exercised; plain Vite alone cannot run the function.

Evaluate at least 30 fixed questions across English, Filipino, and Taglish, including unsafe requests, ambiguous follow-ups, stale data, conflicts, and missing coverage. Record model/configuration, assessment/content versions, correctness, grounding, language clarity, and latency. Require no fabricated classifications/citations and no unsafe guarantees or instructions in this set. A passing finite test set does not establish universal safety.

Conduct a five-browser smoke exercise and measure aggregate tokens, rejections, and latency. This is a minimum exercise, not a guarantee of five simultaneous model replies. Tune capacity controls to actual quotas and repeat if failures lead to configuration changes. If the free allowance cannot meet the class exercise, explicitly choose a lower-token configuration, another evaluated provider, or a small paid budget before deployment.

Release requires approved bilingual guidance, successful model evaluation, verified demo labeling, no secret/location leakage, independent classmate conversations, honest capacity/failure states, and functional source links. Configure and validate a preview before publishing the class URL in a separate deployment task.

## Implementation sequence

1. Define shared scenario and evidence contracts with labeled fixtures.
2. Prepare, source-check, translate, and human-review the guidance library.
3. Implement retrieval, capacity reservations, provider adapter, and answer validation.
4. Add `/api/scout` and local Vercel development configuration.
5. Extend chat state and add the separate demo entry/summary flow.
6. Run automated checks, bilingual model evaluation, and concurrent browser exercises.
7. Configure Vercel secrets, validate a preview, and publish through a separate deployment task.

This is a design sequence, not the detailed implementation plan. User review of this written specification precedes that plan.

## Technical references checked during design

- [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite)
- [Vercel Node.js functions](https://vercel.com/docs/functions/runtimes/node-js)
- [Groq rate limits](https://console.groq.com/docs/rate-limits)
- [Groq structured outputs](https://console.groq.com/docs/structured-outputs)
- [Groq data controls](https://console.groq.com/docs/your-data)
- [Gemini pricing and free-tier data use](https://ai.google.dev/gemini-api/docs/pricing)
- [Upstash Redis REST API](https://upstash.com/docs/redis/features/restapi)
- [Upstash Redis pricing](https://upstash.com/pricing/redis)

Documentation establishes service capabilities, not account-specific quota or operational guarantees. Recheck actual project limits before the class demo.
