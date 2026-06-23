import { describe, expect, it } from "vitest";
import { resolveIdempotencyKey } from "../src/idempotency.js";
import { redactSensitive } from "../src/redact.js";
import { createTransferArgsSchema } from "../src/validation.js";

describe("resolveIdempotencyKey", () => {
  it("returns the caller-supplied key verbatim", () => {
    expect(resolveIdempotencyKey("idem_123", { a: 1 })).toBe("idem_123");
  });

  it("derives a stable key for the same logical request (retry-safe)", () => {
    const payload = { amount: "10", on_behalf_of: "cus_1", currency: "usd" };
    const k1 = resolveIdempotencyKey(undefined, payload);
    // Same fields, different key order — must still collapse to the same key.
    const k2 = resolveIdempotencyKey(undefined, {
      currency: "usd",
      on_behalf_of: "cus_1",
      amount: "10",
    });
    expect(k1).toBe(k2);
    expect(k1).toMatch(/^mcp-[0-9a-f]{64}$/);
  });

  it("derives different keys for different requests", () => {
    const a = resolveIdempotencyKey(undefined, { amount: "10" });
    const b = resolveIdempotencyKey(undefined, { amount: "20" });
    expect(a).not.toBe(b);
  });
});

describe("redactSensitive", () => {
  it("redacts bank/account secrets but leaves other fields intact", () => {
    const out = redactSensitive({
      id: "ext_1",
      account_owner_name: "Ada Lovelace",
      account_number: "1234567890",
      routing_number: "021000021",
      iban: "GB33BUKB20201555555555",
      bic: "BUKBGB22",
      nested: { ein: "12-3456789", note: "keep" },
    }) as Record<string, unknown>;

    expect(out.account_number).toBe("[REDACTED]");
    expect(out.routing_number).toBe("[REDACTED]");
    expect(out.iban).toBe("[REDACTED]");
    expect(out.bic).toBe("[REDACTED]");
    expect((out.nested as Record<string, unknown>).ein).toBe("[REDACTED]");
    expect(out.id).toBe("ext_1");
    expect(out.account_owner_name).toBe("Ada Lovelace");
    expect((out.nested as Record<string, unknown>).note).toBe("keep");
  });

  it("handles arrays and primitives", () => {
    expect(redactSensitive([{ account_number: "x" }, 1, "s"])).toEqual([
      { account_number: "[REDACTED]" },
      1,
      "s",
    ]);
  });
});

describe("transfer validation hardening", () => {
  const base = {
    amount: "10",
    on_behalf_of: "cus_1",
    source_payment_rail: "ach_push",
    destination_payment_rail: "solana",
  };

  it("accepts valid lowercase currencies", () => {
    expect(() =>
      createTransferArgsSchema.parse({
        ...base,
        source_currency: "usd",
        destination_currency: "usdc",
      }),
    ).not.toThrow();
  });

  it("rejects malformed currency codes", () => {
    expect(() =>
      createTransferArgsSchema.parse({
        ...base,
        source_currency: "US Dollars",
        destination_currency: "usdc",
      }),
    ).toThrow(/Currency/);
  });

  it("rejects out-of-range developer_fee_percent", () => {
    expect(() =>
      createTransferArgsSchema.parse({
        ...base,
        source_currency: "usd",
        destination_currency: "usdc",
        developer_fee_percent: "150",
      }),
    ).toThrow(/between 0 and 100/);
  });
});
