# Public Ledger evals: manual runbook

This file is for John after the Draft PR is reviewed and merged. Do not execute these steps from an agent session. Nothing in the Phase 2 PR deploys a Worker, creates D1, binds a secret, or changes DNS, Pages, routes, or Access.

## 1. Database

1. Create the D1 database `public-ledger-evals`.
2. Apply `workers/public-ledger-evals/migrations/0001_init.sql`, then `workers/public-ledger-evals/migrations/0002_loop_depth.sql`.
3. Put the database ID into `wrangler.toml` in a follow-up Draft PR, replacing `REPLACE_WITH_D1_ID`.

## 2. Deploy

1. Deploy the Worker from `workers/public-ledger-evals/` (`wrangler deploy` by John, or Workers Builds connected to the repo).
2. Add the two routes if the deploy does not create them:
   - `thejohndwilliams.com/api/ledger/evals/*`
   - `www.thejohndwilliams.com/api/ledger/evals/*`

## 3. Verify routing

1. Request `https://thejohndwilliams.com/api/ledger/evals/latest.json`.
2. Confirm it returns JSON from the Worker.
3. Confirm every other path still serves Pages with the same headers and CSP.
4. If the route does not intercept, stop and report. The Pages Functions fallback is the alternative and is not built in this PR.

## 4. Secrets

Bind `XAI_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, and `ANTHROPIC_API_KEY` with `wrangler secret put` or in the dashboard. Values are entered by John only.

## 5. Caps and model IDs

Set the requested model IDs and the daily request and token caps in Worker vars. Caps are request and token counts, never money.

## 6. Enable

Only after the spend check with Finance and John's yes:

1. Set `EVALS_ENABLED` to `"true"`.
2. Set the D1 control row `evals_enabled` to `1`.

Both must be on. Default is off.

## 7. Kill switch

Set `EVALS_ENABLED` to `"false"` or the D1 control row to `0`. The change takes effect on the next invocation. A skipped run makes no provider calls.

## 8. Rollback

Remove the two routes. Pages then serves 404 for `/api/ledger/evals/*`. The eval pages keep showing the static fallback under `/data/public-ledger/evals/`.
