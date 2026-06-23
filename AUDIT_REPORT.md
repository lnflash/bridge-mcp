# bridge-mcp — Audit Report

**Package:** `@lnflash/bridge-mcp` v0.1.0 — TypeScript MCP server over the Bridge.xyz stablecoin API (18 tools incl. money-movement transfers)
**Date:** 2026-06-23
**Reviewed:** `main` after the `fix/idempotency-and-hardening` merge (`10176d0`)
**Method:** Four parallel deep-dives — security/financial, MCP+client correctness, architecture, deps/build/tests. Build + tests run; emitted `dist` inspected.

> The high-value, well-contained findings were **fixed in this PR** (see below). The larger refactors (schema de-duplication, full output curation, pagination) are documented as follow-ups.

## Overall verdict

The primitives are genuinely good — URL encoding, idempotency-key *plumbing*, validation depth, strict typing, and tooling are all above average for a v0.1. The gaps were in **money-movement safety**: the flagship idempotency feature didn't survive retries, error paths could crash the server or escape as protocol errors, and raw PII-bearing responses were handed to the model. This PR closes those.

## ✅ Verified correct (no change needed)

- **URL/path encoding**: `encodeURIComponent` on every segment; queries via `URLSearchParams` — tested.
- **API key**: required at startup (process exits if missing), sent only as a header, never logged or echoed in errors.
- **SDK CVE** (GHSA-345p-7cg4-v4c7) bump landed (sdk 1.29.0); **`npm audit` 0 vulns** (prod & dev); committed lockfile; strict tsconfig, no `any`, typed entities; CI builds+tests+audits; stdio/stderr hygiene correct (stdout reserved for JSON-RPC).

## 🔧 Fixed in this PR

| # | Finding | Severity | Fix |
|---|---------|----------|-----|
| 1 | **Idempotency defeated on retry** — when the caller omitted `idempotency_key`, a fresh `randomUUID` was minted per call, so an LLM retrying `bridge_create_transfer` moved money twice | **Critical** | `resolveIdempotencyKey` (new `src/idempotency.ts`): caller key used verbatim, else **derived deterministically** from a canonical (key-sorted) hash of the request payload — identical retried requests collapse. Tested. |
| 2 | **Error paths could crash the server / escape as protocol errors** — only `ZodError`/`BridgeApiError` were caught; network failures etc. were re-thrown out of the low-level `CallTool` handler; `isError` was never set | **High** | `handleToolCall` now returns `{ text, isError }`, catches *all* errors into structured tool errors, and the `CallTool` result sets `isError`. Added a process-level `unhandledRejection` guard. |
| 3 | **Raw Bridge JSON (PII) returned to the model** — customer/bank fields dumped into model context | **High** | `redactSensitive` (new `src/redact.ts`) masks `account_number`/`routing_number`/`iban`/`bic`/tax-id fields on every tool output and on error bodies. (Deliberately does *not* touch virtual-account deposit instructions — those are the product output.) Tested. |
| 4 | **Base URL unguarded** — a `http://`/wrong-host `BRIDGE_BASE_URL` exfiltrates the API key | Medium | Constructor validates the base URL parses and is `https:` (loopback may use `http:`); fails fast at startup. |
| 5 | **No request timeout / redirect control** — hung connection stalls the single-process server; redirects could replay the key-bearing request | Medium | `fetch` now uses `AbortSignal.timeout(30s)` and `redirect: "manual"`. |
| 6 | **Transfer validation weaker than claimed** — `source/destination_currency` were free strings; `developer_fee_percent` unbounded | Medium | Currencies validated as lowercase codes (`^[a-z]{3,5}$`); `developer_fee_percent` bounded to `[0,100]` (transfer + virtual account). Tested. |
| 7 | **Packaging** — would publish `src/`/`test/`; bin lacked the exec bit | Low | Added `"files": ["dist"]`, `chmod +x dist/index.js` in build, and `.nvmrc`. |

All verified: `npm run build` clean (bin emitted `-rwxr-xr-x`), **12/12 tests pass** (8 new).

## 📋 Remaining follow-ups (documented, not in this PR)

- **Schema de-duplication** *(Medium)* — the 18 hand-written tool JSON Schemas duplicate the zod schemas and already drift (e.g. customer `required` differs). Generate JSON Schema from zod via `zod-to-json-schema` (single source of truth; ~halves `index.ts`). Its own PR.
- **Output curation** *(Medium)* — this PR redacts secret-ish fields, but a per-resource whitelist of returned fields (and list-size caps) would be stronger than blunt key redaction.
- **Pagination** *(Medium)* — `list_wallets`/`list_virtual_accounts`/`list_external_accounts` expose no `cursor`/`limit` and silently return only the first page.
- **`flexible_amount`/`features`** *(Medium)* — documented in the transfer tool but not wired; either add the field or fix the description.
- **MCP-handler tests** *(Medium)* — `index.ts` isn't importable (top-level `process.exit` + auto-`main()`); extract handlers so the dispatch layer can be unit-tested. The new helpers (`idempotency`, `redact`, validation) are now tested.
- **Human-confirmation / allowlist on fund movement** *(Low)* — stdio MCP is unauthenticated; consider defaulting transfers to `dry_run` unless an explicit confirm flag is set, to blunt prompt-injection-to-transfer.
- Dead unexposed client methods (`getWebhook`/`enable`/`disable`/`deleteWebhook`); `getExchangeRates` ignores params; graceful shutdown handler; pin prod deps for a financial package.

## Bottom line

The hard parts (encoding, key plumbing, validation, tooling) were already sound; this PR makes money-movement **retry-safe and fail-safe** (deterministic idempotency + catch-all `isError`) and stops PII leaking to the model. The biggest remaining item is the dual-schema drift, best fixed with `zod-to-json-schema` in a focused follow-up.

---

*Audit generated with Claude Code.*
