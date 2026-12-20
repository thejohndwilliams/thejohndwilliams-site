# Public Ledger: later pipeline (unwired)

Phase 1 is a static snapshot. The pages read committed JSON only. Nothing in this note is deployed.

This document is the scaffold for a later phase. It does not add a `functions/` directory, Pages bindings, Cron triggers, D1, KV, or R2.

## Same-origin prefix

Later reads would live under `/api/ledger/` on the same origin, so `connect-src 'self'` in `public/_headers` stays intact. The browser would never call NVD, CISA, or FIRST.

Suggested routes, not built:

- `GET /api/ledger/run` current run plate
- `GET /api/ledger/cases` case queue
- `GET /api/ledger/cases/:id` one case
- `GET /api/ledger/manifest` provenance

## Nightly ingest

A Cron trigger would run the same ingest logic as `scripts/public-ledger/ingest.mjs`:

1. Fetch NVD, CISA KEV, and FIRST EPSS.
2. Store raw responses in R2.
3. Write normalized cases, rule results, and the manifest to D1.
4. Keep the public view read-only. Recorded states stay recorded. No visitor control changes a case.

## Bindings John would need to decide

- D1 database for cases, runs, and recorded state history
- R2 bucket for raw source snapshots
- Pages Function or Worker for `/api/ledger/`
- Cron schedule for the nightly run

Until those exist, the site continues to serve the committed static snapshot.

## Phase 2 evals (written, not deployed)

Phase 2 adds a standalone Worker under `workers/public-ledger-evals/` for nightly model evals and read-only JSON at `/api/ledger/evals/`. Static fallbacks live under `/data/public-ledger/evals/`. Nothing in that tree is deployed by the Draft PR. The manual steps are in `workers/public-ledger-evals/RUNBOOK.md`. Live nightly ingest of NVD, KEV and EPSS remains a later phase.

## What Phase 1 already locks

- Rule set v1 is deterministic code, never a model.
- Every figure is bound to a run ID.
- Provenance carries source URL, fetch time, and SHA-256.
- A partial run is never labeled ok.
