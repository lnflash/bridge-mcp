/**
 * Bridge.xyz API Client
 * Wraps the Bridge.xyz REST API for stablecoin infrastructure
 */

export interface BridgeConfig {
  apiKey: string;
  baseUrl?: string;
}

// Per-request timeout (ms) for all Bridge API calls.
const REQUEST_TIMEOUT_MS = 30_000;

export interface Customer {
  id: string;
  type: "individual" | "business";
  kyc_status: string;
  tos_status: string;
  created_at: string;
  updated_at: string;
  first_name?: string;
  last_name?: string;
  email?: string;
  business_name?: string;
}

export interface CreateIndividualCustomerRequest {
  type: "individual";
  first_name: string;
  last_name: string;
  email: string;
  phone?: string;
  address?: {
    street_line_1: string;
    street_line_2?: string;
    city: string;
    state?: string;
    postal_code: string;
    country: string;
  };
  birth_date?: string;
  tax_identification_number?: string;
}

export interface CreateBusinessCustomerRequest {
  type: "business";
  business_name: string;
  email: string;
  phone?: string;
  address?: {
    street_line_1: string;
    street_line_2?: string;
    city: string;
    state?: string;
    postal_code: string;
    country: string;
  };
  ein?: string;
}

export type CreateCustomerRequest =
  | CreateIndividualCustomerRequest
  | CreateBusinessCustomerRequest;

export interface Wallet {
  id: string;
  customer_id: string;
  chain: string;
  address: string;
  created_at: string;
}

export interface CreateWalletRequest {
  chain: "solana" | "ethereum" | "polygon" | "base";
}

export interface VirtualAccount {
  id: string;
  status: string;
  customer_id: string;
  developer_fee_percent?: string;
  source_deposit_instructions: {
    currency: string;
    payment_rails: string[];
    bank_name?: string;
    bank_address?: string;
    bank_beneficiary_name?: string;
    bank_account_number?: string;
    bank_routing_number?: string;
    iban?: string;
    bic?: string;
  };
  destination: {
    currency: string;
    payment_rail: string;
    address?: string;
    bridge_wallet_id?: string;
  };
  created_at: string;
}

export interface CreateVirtualAccountRequest {
  developer_fee_percent?: string;
  source: {
    currency: "usd" | "eur" | "mxn" | "brl" | "gbp";
  };
  destination: {
    currency: "usdc" | "usdb" | "eurc";
    payment_rail: "solana" | "ethereum" | "polygon" | "base";
    address?: string;
    bridge_wallet_id?: string;
  };
}

export interface Transfer {
  id: string;
  client_reference_id?: string;
  amount: string;
  currency: string;
  on_behalf_of: string;
  developer_fee?: string;
  source: {
    payment_rail: string;
    currency: string;
    from_address?: string;
    external_account_id?: string;
    bridge_wallet_id?: string;
  };
  destination: {
    payment_rail: string;
    currency: string;
    to_address?: string;
    external_account_id?: string;
    bridge_wallet_id?: string;
  };
  state: string;
  source_deposit_instructions?: {
    payment_rail: string;
    currency: string;
    amount?: string;
    bank_name?: string;
    bank_address?: string;
    bank_account_number?: string;
    bank_routing_number?: string;
    to_address?: string;
  };
  receipt?: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface CreateTransferRequest {
  amount?: string;
  currency?: string;
  on_behalf_of: string;
  developer_fee?: string;
  developer_fee_percent?: string;
  source: {
    payment_rail:
      | "ach_push"
      | "ach_pull"
      | "wire"
      | "sepa"
      | "spei"
      | "pix"
      | "ethereum"
      | "polygon"
      | "solana"
      | "base"
      | "bridge_wallet";
    currency: string;
    from_address?: string;
    external_account_id?: string;
    bridge_wallet_id?: string;
  };
  destination: {
    payment_rail:
      | "ach"
      | "wire"
      | "sepa"
      | "spei"
      | "pix"
      | "ethereum"
      | "polygon"
      | "solana"
      | "base"
      | "bridge_wallet";
    currency: string;
    to_address?: string;
    external_account_id?: string;
    bridge_wallet_id?: string;
    wire_message?: string;
  };
  dry_run?: boolean;
  features?: {
    flexible_amount?: boolean;
    static_template?: boolean;
    allow_any_from_address?: boolean;
  };
}

export interface ExternalAccount {
  id: string;
  customer_id: string;
  account_type: string;
  currency: string;
  bank_name?: string;
  account_number_last_4?: string;
  routing_number?: string;
  iban?: string;
  created_at: string;
}

export interface CreateExternalAccountRequest {
  currency: "usd" | "eur" | "mxn" | "brl" | "gbp";
  account_type: "us" | "iban";
  bank_name?: string;
  account_owner_name: string;
  account_number?: string;
  routing_number?: string;
  iban?: string;
  bic?: string;
  address?: {
    street_line_1: string;
    street_line_2?: string;
    city: string;
    state?: string;
    postal_code: string;
    country: string;
  };
}

export interface Webhook {
  id: string;
  url: string;
  status: string;
  public_key: string;
  event_categories: string[];
}

export interface CreateWebhookRequest {
  url: string;
  event_epoch: "webhook_creation" | "account_creation";
  event_categories?: string[];
}

export interface ListResponse<T> {
  data: T[];
  has_more: boolean;
  cursor?: string;
}

export class BridgeApiError extends Error {
  constructor(
    message: string,
    public statusCode: number,
    public response?: unknown,
  ) {
    super(message);
    this.name = "BridgeApiError";
  }
}

export class BridgeClient {
  private apiKey: string;
  private baseUrl: string;

  constructor(config: BridgeConfig) {
    this.apiKey = config.apiKey;
    this.baseUrl = config.baseUrl || "https://api.bridge.xyz/v0";
    this.validateBaseUrl(this.baseUrl);
  }

  // The API key is sent as a header on every request, so the base URL must be
  // HTTPS (or localhost for dev) — otherwise a misconfigured/hostile value would
  // exfiltrate the key in plaintext or to an attacker-controlled host.
  private validateBaseUrl(url: string): void {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw new Error(`Invalid BRIDGE_BASE_URL: ${url}`);
    }
    const isLocal =
      parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
    if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && isLocal)) {
      throw new Error(
        `BRIDGE_BASE_URL must use https:// (got ${parsed.protocol}//${parsed.hostname})`,
      );
    }
  }

  private encodePathParam(value: string): string {
    return encodeURIComponent(value);
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
    idempotencyKey?: string,
  ): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    const headers: Record<string, string> = {
      "Api-Key": this.apiKey,
      "Content-Type": "application/json",
    };

    if (idempotencyKey) {
      headers["Idempotency-Key"] = idempotencyKey;
    }

    const response = await fetch(url, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      // Never follow redirects (the key-bearing request must not be replayed to
      // another host) and bound the request so a hung connection can't stall the
      // single-process MCP server forever.
      redirect: "manual",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    const responseData = await response.json().catch(() => null);

    if (!response.ok) {
      throw new BridgeApiError(
        `Bridge API error: ${response.status} ${response.statusText}`,
        response.status,
        responseData,
      );
    }

    return responseData as T;
  }

  // ============ Customers ============

  async createCustomer(
    data: CreateCustomerRequest,
    idempotencyKey?: string,
  ): Promise<Customer> {
    return this.request<Customer>("POST", "/customers", data, idempotencyKey);
  }

  async getCustomer(customerId: string): Promise<Customer> {
    return this.request<Customer>(
      "GET",
      `/customers/${this.encodePathParam(customerId)}`,
    );
  }

  async listCustomers(
    cursor?: string,
    limit?: number,
  ): Promise<ListResponse<Customer>> {
    const params = new URLSearchParams();
    if (cursor) params.set("cursor", cursor);
    if (limit) params.set("limit", limit.toString());
    const query = params.toString() ? `?${params.toString()}` : "";
    return this.request<ListResponse<Customer>>("GET", `/customers${query}`);
  }

  // ============ Wallets ============

  async createWallet(
    customerId: string,
    data: CreateWalletRequest,
    idempotencyKey?: string,
  ): Promise<Wallet> {
    return this.request<Wallet>(
      "POST",
      `/customers/${this.encodePathParam(customerId)}/wallets`,
      data,
      idempotencyKey,
    );
  }

  async getWallet(customerId: string, walletId: string): Promise<Wallet> {
    return this.request<Wallet>(
      "GET",
      `/customers/${this.encodePathParam(customerId)}/wallets/${this.encodePathParam(walletId)}`,
    );
  }

  async listWallets(customerId: string): Promise<ListResponse<Wallet>> {
    return this.request<ListResponse<Wallet>>(
      "GET",
      `/customers/${this.encodePathParam(customerId)}/wallets`,
    );
  }

  // ============ Virtual Accounts ============

  async createVirtualAccount(
    customerId: string,
    data: CreateVirtualAccountRequest,
    idempotencyKey?: string,
  ): Promise<VirtualAccount> {
    return this.request<VirtualAccount>(
      "POST",
      `/customers/${this.encodePathParam(customerId)}/virtual_accounts`,
      data,
      idempotencyKey,
    );
  }

  async getVirtualAccount(
    customerId: string,
    virtualAccountId: string,
  ): Promise<VirtualAccount> {
    return this.request<VirtualAccount>(
      "GET",
      `/customers/${this.encodePathParam(customerId)}/virtual_accounts/${this.encodePathParam(virtualAccountId)}`,
    );
  }

  async listVirtualAccounts(
    customerId: string,
  ): Promise<ListResponse<VirtualAccount>> {
    return this.request<ListResponse<VirtualAccount>>(
      "GET",
      `/customers/${this.encodePathParam(customerId)}/virtual_accounts`,
    );
  }

  // ============ Transfers ============

  async createTransfer(
    data: CreateTransferRequest,
    idempotencyKey?: string,
  ): Promise<Transfer> {
    return this.request<Transfer>("POST", "/transfers", data, idempotencyKey);
  }

  async getTransfer(transferId: string): Promise<Transfer> {
    return this.request<Transfer>(
      "GET",
      `/transfers/${this.encodePathParam(transferId)}`,
    );
  }

  async listTransfers(
    customerId?: string,
    cursor?: string,
    limit?: number,
  ): Promise<ListResponse<Transfer>> {
    const params = new URLSearchParams();
    if (customerId) params.set("on_behalf_of", customerId);
    if (cursor) params.set("cursor", cursor);
    if (limit) params.set("limit", limit.toString());
    const query = params.toString() ? `?${params.toString()}` : "";
    return this.request<ListResponse<Transfer>>("GET", `/transfers${query}`);
  }

  // ============ External Accounts ============

  async createExternalAccount(
    customerId: string,
    data: CreateExternalAccountRequest,
    idempotencyKey?: string,
  ): Promise<ExternalAccount> {
    return this.request<ExternalAccount>(
      "POST",
      `/customers/${this.encodePathParam(customerId)}/external_accounts`,
      data,
      idempotencyKey,
    );
  }

  async getExternalAccount(
    customerId: string,
    externalAccountId: string,
  ): Promise<ExternalAccount> {
    return this.request<ExternalAccount>(
      "GET",
      `/customers/${this.encodePathParam(customerId)}/external_accounts/${this.encodePathParam(externalAccountId)}`,
    );
  }

  async listExternalAccounts(
    customerId: string,
  ): Promise<ListResponse<ExternalAccount>> {
    return this.request<ListResponse<ExternalAccount>>(
      "GET",
      `/customers/${this.encodePathParam(customerId)}/external_accounts`,
    );
  }

  // ============ Webhooks ============

  async createWebhook(
    data: CreateWebhookRequest,
    idempotencyKey?: string,
  ): Promise<Webhook> {
    return this.request<Webhook>("POST", "/webhooks", data, idempotencyKey);
  }

  async getWebhook(webhookId: string): Promise<Webhook> {
    return this.request<Webhook>(
      "GET",
      `/webhooks/${this.encodePathParam(webhookId)}`,
    );
  }

  async listWebhooks(): Promise<ListResponse<Webhook>> {
    return this.request<ListResponse<Webhook>>("GET", "/webhooks");
  }

  async enableWebhook(webhookId: string): Promise<Webhook> {
    return this.request<Webhook>(
      "PUT",
      `/webhooks/${this.encodePathParam(webhookId)}`,
      {
        status: "active",
      },
    );
  }

  async disableWebhook(webhookId: string): Promise<Webhook> {
    return this.request<Webhook>(
      "PUT",
      `/webhooks/${this.encodePathParam(webhookId)}`,
      {
        status: "disabled",
      },
    );
  }

  async deleteWebhook(webhookId: string): Promise<void> {
    await this.request<void>(
      "DELETE",
      `/webhooks/${this.encodePathParam(webhookId)}`,
    );
  }

  // ============ Exchange Rates ============

  async getExchangeRates(): Promise<Record<string, Record<string, string>>> {
    return this.request<Record<string, Record<string, string>>>(
      "GET",
      "/exchange_rates",
    );
  }
}
