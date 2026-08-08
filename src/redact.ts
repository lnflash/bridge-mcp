/**
 * Redact high-sensitivity fields from Bridge API responses before they are
 * returned to the MCP client / model context (and any downstream transcript or
 * logs). This targets secret-ish identifiers the model never needs echoed back;
 * it intentionally does NOT touch virtual-account deposit instructions, which
 * are the legitimate product output of that flow.
 */
const SENSITIVE_KEYS = new Set([
  "account_number",
  "routing_number",
  "iban",
  "bic",
  "ssn",
  "social_security_number",
  "tax_identification_number",
  "ein",
]);

const REDACTED = "[REDACTED]";

export function redactSensitive(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(redactSensitive);
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      out[key] = SENSITIVE_KEYS.has(key) && typeof val === "string" ? REDACTED : redactSensitive(val);
    }
    return out;
  }
  return value;
}
