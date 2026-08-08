import { createHash } from "crypto";

/**
 * Deterministic JSON serialization with recursively sorted object keys, so that
 * two logically-identical payloads always produce the same string.
 */
function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys
    .map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`)
    .join(",")}}`;
}

/**
 * Resolve the idempotency key for a mutating request.
 *
 * If the caller supplies a key, it is used verbatim. Otherwise the key is
 * DERIVED DETERMINISTICALLY from the request payload — so a client (e.g. an LLM
 * tool loop) that retries the *same* logical request without echoing a key
 * still produces the *same* key, and Bridge collapses the duplicate instead of
 * moving money twice. A fresh random key per call would defeat that entirely.
 *
 * Callers who genuinely want two identical-looking requests to be distinct must
 * pass an explicit idempotency_key.
 */
export function resolveIdempotencyKey(
  provided: string | undefined,
  payload: unknown,
): string {
  if (provided) {
    return provided;
  }
  const digest = createHash("sha256").update(stableStringify(payload)).digest("hex");
  return `mcp-${digest}`;
}
