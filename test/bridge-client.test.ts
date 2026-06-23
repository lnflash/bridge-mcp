import { afterEach, describe, expect, it, vi } from "vitest";
import { BridgeClient } from "../src/bridge-client.js";
import {
  createCustomerArgsSchema,
  createTransferArgsSchema,
} from "../src/validation.js";

const jsonResponse = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });

describe("BridgeClient", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("passes idempotency keys in request headers", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(jsonResponse({ id: "customer_123" }));
    const client = new BridgeClient({
      apiKey: "test-api-key",
      baseUrl: "https://bridge.example.test/v0",
    });

    await client.createCustomer(
      {
        type: "individual",
        first_name: "Ada",
        last_name: "Lovelace",
        email: "ada@example.com",
      },
      "idem_123",
    );

    expect(fetchMock).toHaveBeenCalledWith(
      "https://bridge.example.test/v0/customers",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "Api-Key": "test-api-key",
          "Idempotency-Key": "idem_123",
        }),
      }),
    );
  });

  it("URL-encodes path parameters", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(jsonResponse({ id: "wallet_123" }));
    const client = new BridgeClient({
      apiKey: "test-api-key",
      baseUrl: "https://bridge.example.test/v0",
    });

    await client.getWallet("customer/with slash", "wallet with space");

    expect(fetchMock).toHaveBeenCalledWith(
      "https://bridge.example.test/v0/customers/customer%2Fwith%20slash/wallets/wallet%20with%20space",
      expect.objectContaining({ method: "GET" }),
    );
  });
});

describe("tool argument validation", () => {
  it("rejects non-positive transfer amounts", () => {
    expect(() =>
      createTransferArgsSchema.parse({
        amount: "0",
        on_behalf_of: "customer_123",
        source_payment_rail: "ach_push",
        source_currency: "usd",
        destination_payment_rail: "solana",
        destination_currency: "usdc",
      }),
    ).toThrow(/greater than 0/);
  });

  it("rejects invalid customer emails", () => {
    expect(() =>
      createCustomerArgsSchema.parse({
        type: "individual",
        first_name: "Ada",
        last_name: "Lovelace",
        email: "not-an-email",
      }),
    ).toThrow(/email/);
  });
});
