#!/usr/bin/env node

import { randomUUID } from "crypto";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  Tool,
} from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import {
  BridgeClient,
  BridgeApiError,
} from "./bridge-client.js";
import {
  createCustomerArgsSchema,
  createCustomerRequestFromArgs,
  createExternalAccountArgsSchema,
  createExternalAccountRequestFromArgs,
  createTransferArgsSchema,
  createTransferRequestFromArgs,
  createVirtualAccountArgsSchema,
  createVirtualAccountRequestFromArgs,
  createWalletArgsSchema,
  createWalletRequestFromArgs,
  createWebhookArgsSchema,
  createWebhookRequestFromArgs,
} from "./validation.js";

const API_KEY = process.env.BRIDGE_API_KEY;
const BASE_URL = process.env.BRIDGE_BASE_URL;

if (!API_KEY) {
  console.error("Error: BRIDGE_API_KEY environment variable is required");
  process.exit(1);
}

const client = new BridgeClient({
  apiKey: API_KEY,
  baseUrl: BASE_URL,
});

const idempotencyKeyToolProperty = {
  type: "string",
  description:
    "Optional idempotency key for safe retries. Generated automatically when omitted.",
};

function idempotencyKey(input?: string): string {
  return input ?? randomUUID();
}

const customerIdArgsSchema = z.object({ customer_id: z.string().min(1) });
const walletIdArgsSchema = customerIdArgsSchema.extend({
  wallet_id: z.string().min(1),
});
const virtualAccountIdArgsSchema = customerIdArgsSchema.extend({
  virtual_account_id: z.string().min(1),
});
const transferIdArgsSchema = z.object({ transfer_id: z.string().min(1) });
const externalAccountIdArgsSchema = customerIdArgsSchema.extend({
  external_account_id: z.string().min(1),
});
const listArgsSchema = z.object({
  customer_id: z.string().min(1).optional(),
  cursor: z.string().min(1).optional(),
  limit: z.number().int().positive().optional(),
});

const tools: Tool[] = [
  {
    name: "bridge_create_customer",
    description:
      "Create a new customer (individual or business) for KYC/KYB onboarding",
    inputSchema: {
      type: "object",
      properties: {
        type: {
          type: "string",
          enum: ["individual", "business"],
          description: "Customer type",
        },
        first_name: {
          type: "string",
          description: "First name (required for individual)",
        },
        last_name: {
          type: "string",
          description: "Last name (required for individual)",
        },
        business_name: {
          type: "string",
          description: "Business name (required for business)",
        },
        email: {
          type: "string",
          description: "Email address",
        },
        phone: {
          type: "string",
          description: "Phone number",
        },
        street_line_1: { type: "string" },
        city: { type: "string" },
        state: { type: "string" },
        postal_code: { type: "string" },
        country: { type: "string" },
        idempotency_key: idempotencyKeyToolProperty,
      },
      required: ["type", "email"],
    },
  },
  {
    name: "bridge_get_customer",
    description: "Get a customer by ID",
    inputSchema: {
      type: "object",
      properties: {
        customer_id: {
          type: "string",
          description: "The customer ID",
        },
      },
      required: ["customer_id"],
    },
  },
  {
    name: "bridge_list_customers",
    description: "List all customers with optional pagination",
    inputSchema: {
      type: "object",
      properties: {
        cursor: {
          type: "string",
          description: "Pagination cursor",
        },
        limit: {
          type: "number",
          description: "Maximum number of results",
        },
      },
    },
  },
  {
    name: "bridge_create_wallet",
    description:
      "Create a custodial wallet for a customer on a specific blockchain",
    inputSchema: {
      type: "object",
      properties: {
        customer_id: {
          type: "string",
          description: "The customer ID",
        },
        chain: {
          type: "string",
          enum: ["solana", "ethereum", "polygon", "base"],
          description: "The blockchain to create the wallet on",
        },
        idempotency_key: idempotencyKeyToolProperty,
      },
      required: ["customer_id", "chain"],
    },
  },
  {
    name: "bridge_get_wallet",
    description: "Get a wallet by ID",
    inputSchema: {
      type: "object",
      properties: {
        customer_id: {
          type: "string",
          description: "The customer ID",
        },
        wallet_id: {
          type: "string",
          description: "The wallet ID",
        },
      },
      required: ["customer_id", "wallet_id"],
    },
  },
  {
    name: "bridge_list_wallets",
    description: "List all wallets for a customer",
    inputSchema: {
      type: "object",
      properties: {
        customer_id: {
          type: "string",
          description: "The customer ID",
        },
      },
      required: ["customer_id"],
    },
  },
  {
    name: "bridge_create_virtual_account",
    description:
      "Create a virtual account (fiat deposit address) that auto-converts to stablecoins",
    inputSchema: {
      type: "object",
      properties: {
        customer_id: {
          type: "string",
          description: "The customer ID",
        },
        source_currency: {
          type: "string",
          enum: ["usd", "eur", "mxn", "brl", "gbp"],
          description: "The fiat currency for deposits",
        },
        destination_currency: {
          type: "string",
          enum: ["usdc", "usdb", "eurc"],
          description: "The stablecoin to convert to",
        },
        destination_chain: {
          type: "string",
          enum: ["solana", "ethereum", "polygon", "base"],
          description: "The blockchain for the destination",
        },
        destination_address: {
          type: "string",
          description: "The crypto wallet address (or use bridge_wallet_id)",
        },
        bridge_wallet_id: {
          type: "string",
          description: "The Bridge wallet ID (or use destination_address)",
        },
        developer_fee_percent: {
          type: "string",
          description: "Developer fee percentage (e.g., '0.5')",
        },
        idempotency_key: idempotencyKeyToolProperty,
      },
      required: [
        "customer_id",
        "source_currency",
        "destination_currency",
        "destination_chain",
      ],
    },
  },
  {
    name: "bridge_get_virtual_account",
    description: "Get a virtual account by ID",
    inputSchema: {
      type: "object",
      properties: {
        customer_id: {
          type: "string",
          description: "The customer ID",
        },
        virtual_account_id: {
          type: "string",
          description: "The virtual account ID",
        },
      },
      required: ["customer_id", "virtual_account_id"],
    },
  },
  {
    name: "bridge_list_virtual_accounts",
    description: "List all virtual accounts for a customer",
    inputSchema: {
      type: "object",
      properties: {
        customer_id: {
          type: "string",
          description: "The customer ID",
        },
      },
      required: ["customer_id"],
    },
  },
  {
    name: "bridge_create_transfer",
    description:
      "Create a transfer to move money (fiat-to-crypto, crypto-to-fiat, or crypto-to-crypto)",
    inputSchema: {
      type: "object",
      properties: {
        amount: {
          type: "string",
          description: "Amount to transfer (omit if flexible_amount is true)",
        },
        currency: {
          type: "string",
          description: "Transfer currency",
        },
        on_behalf_of: {
          type: "string",
          description: "Customer ID on whose behalf the transfer is made",
        },
        source_payment_rail: {
          type: "string",
          enum: [
            "ach_push",
            "ach_pull",
            "wire",
            "sepa",
            "spei",
            "pix",
            "ethereum",
            "polygon",
            "solana",
            "base",
            "bridge_wallet",
          ],
          description: "Source payment rail",
        },
        source_currency: {
          type: "string",
          description: "Source currency",
        },
        source_address: {
          type: "string",
          description: "Source crypto address (if applicable)",
        },
        source_external_account_id: {
          type: "string",
          description: "Source external account ID (if applicable)",
        },
        source_bridge_wallet_id: {
          type: "string",
          description: "Source Bridge wallet ID (if applicable)",
        },
        destination_payment_rail: {
          type: "string",
          enum: [
            "ach",
            "wire",
            "sepa",
            "spei",
            "pix",
            "ethereum",
            "polygon",
            "solana",
            "base",
            "bridge_wallet",
          ],
          description: "Destination payment rail",
        },
        destination_currency: {
          type: "string",
          description: "Destination currency",
        },
        destination_address: {
          type: "string",
          description: "Destination crypto address (if applicable)",
        },
        destination_external_account_id: {
          type: "string",
          description: "Destination external account ID (if applicable)",
        },
        destination_bridge_wallet_id: {
          type: "string",
          description: "Destination Bridge wallet ID (if applicable)",
        },
        developer_fee: {
          type: "string",
          description: "Fixed developer fee amount",
        },
        developer_fee_percent: {
          type: "string",
          description: "Developer fee percentage",
        },
        dry_run: {
          type: "boolean",
          description: "If true, validate without executing",
        },
        idempotency_key: idempotencyKeyToolProperty,
      },
      required: [
        "on_behalf_of",
        "source_payment_rail",
        "source_currency",
        "destination_payment_rail",
        "destination_currency",
      ],
    },
  },
  {
    name: "bridge_get_transfer",
    description: "Get a transfer by ID",
    inputSchema: {
      type: "object",
      properties: {
        transfer_id: {
          type: "string",
          description: "The transfer ID",
        },
      },
      required: ["transfer_id"],
    },
  },
  {
    name: "bridge_list_transfers",
    description: "List transfers with optional filtering by customer",
    inputSchema: {
      type: "object",
      properties: {
        customer_id: {
          type: "string",
          description: "Filter by customer ID",
        },
        cursor: {
          type: "string",
          description: "Pagination cursor",
        },
        limit: {
          type: "number",
          description: "Maximum number of results",
        },
      },
    },
  },
  {
    name: "bridge_create_external_account",
    description: "Link an external bank account to a customer for payouts",
    inputSchema: {
      type: "object",
      properties: {
        customer_id: {
          type: "string",
          description: "The customer ID",
        },
        currency: {
          type: "string",
          enum: ["usd", "eur", "mxn", "brl", "gbp"],
          description: "Account currency",
        },
        account_type: {
          type: "string",
          enum: ["us", "iban"],
          description: "Account type",
        },
        account_owner_name: {
          type: "string",
          description: "Name of account owner",
        },
        bank_name: {
          type: "string",
          description: "Bank name",
        },
        account_number: {
          type: "string",
          description: "Account number (for US accounts)",
        },
        routing_number: {
          type: "string",
          description: "Routing number (for US accounts)",
        },
        iban: {
          type: "string",
          description: "IBAN (for IBAN accounts)",
        },
        bic: {
          type: "string",
          description: "BIC/SWIFT code (for IBAN accounts)",
        },
        idempotency_key: idempotencyKeyToolProperty,
      },
      required: [
        "customer_id",
        "currency",
        "account_type",
        "account_owner_name",
      ],
    },
  },
  {
    name: "bridge_get_external_account",
    description: "Get an external account by ID",
    inputSchema: {
      type: "object",
      properties: {
        customer_id: {
          type: "string",
          description: "The customer ID",
        },
        external_account_id: {
          type: "string",
          description: "The external account ID",
        },
      },
      required: ["customer_id", "external_account_id"],
    },
  },
  {
    name: "bridge_list_external_accounts",
    description: "List all external accounts for a customer",
    inputSchema: {
      type: "object",
      properties: {
        customer_id: {
          type: "string",
          description: "The customer ID",
        },
      },
      required: ["customer_id"],
    },
  },
  {
    name: "bridge_create_webhook",
    description: "Create a webhook endpoint to receive Bridge events",
    inputSchema: {
      type: "object",
      properties: {
        url: {
          type: "string",
          description: "HTTPS URL to receive webhook events",
        },
        event_epoch: {
          type: "string",
          enum: ["webhook_creation", "account_creation"],
          description: "Starting point for receiving events",
        },
        event_categories: {
          type: "array",
          items: { type: "string" },
          description:
            "Categories of events to receive (e.g., ['transfer', 'customer'])",
        },
        idempotency_key: idempotencyKeyToolProperty,
      },
      required: ["url", "event_epoch"],
    },
  },
  {
    name: "bridge_list_webhooks",
    description: "List all webhook endpoints",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "bridge_get_exchange_rates",
    description: "Get current exchange rates between currencies",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
];

async function handleToolCall(
  name: string,
  args: Record<string, unknown>,
): Promise<string> {
  try {
    switch (name) {
      case "bridge_create_customer": {
        const parsedArgs = createCustomerArgsSchema.parse(args);
        const data = createCustomerRequestFromArgs(parsedArgs);
        const result = await client.createCustomer(
          data,
          idempotencyKey(parsedArgs.idempotency_key),
        );
        return JSON.stringify(result, null, 2);
      }

      case "bridge_get_customer": {
        const parsedArgs = customerIdArgsSchema.parse(args);
        const result = await client.getCustomer(parsedArgs.customer_id);
        return JSON.stringify(result, null, 2);
      }

      case "bridge_list_customers": {
        const parsedArgs = listArgsSchema.parse(args);
        const result = await client.listCustomers(
          parsedArgs.cursor,
          parsedArgs.limit,
        );
        return JSON.stringify(result, null, 2);
      }

      case "bridge_create_wallet": {
        const parsedArgs = createWalletArgsSchema.parse(args);
        const data = createWalletRequestFromArgs(parsedArgs);
        const result = await client.createWallet(
          parsedArgs.customer_id,
          data,
          idempotencyKey(parsedArgs.idempotency_key),
        );
        return JSON.stringify(result, null, 2);
      }

      case "bridge_get_wallet": {
        const parsedArgs = walletIdArgsSchema.parse(args);
        const result = await client.getWallet(
          parsedArgs.customer_id,
          parsedArgs.wallet_id,
        );
        return JSON.stringify(result, null, 2);
      }

      case "bridge_list_wallets": {
        const parsedArgs = customerIdArgsSchema.parse(args);
        const result = await client.listWallets(parsedArgs.customer_id);
        return JSON.stringify(result, null, 2);
      }

      case "bridge_create_virtual_account": {
        const parsedArgs = createVirtualAccountArgsSchema.parse(args);
        const data = createVirtualAccountRequestFromArgs(parsedArgs);
        const result = await client.createVirtualAccount(
          parsedArgs.customer_id,
          data,
          idempotencyKey(parsedArgs.idempotency_key),
        );
        return JSON.stringify(result, null, 2);
      }

      case "bridge_get_virtual_account": {
        const parsedArgs = virtualAccountIdArgsSchema.parse(args);
        const result = await client.getVirtualAccount(
          parsedArgs.customer_id,
          parsedArgs.virtual_account_id,
        );
        return JSON.stringify(result, null, 2);
      }

      case "bridge_list_virtual_accounts": {
        const parsedArgs = customerIdArgsSchema.parse(args);
        const result = await client.listVirtualAccounts(parsedArgs.customer_id);
        return JSON.stringify(result, null, 2);
      }

      case "bridge_create_transfer": {
        const parsedArgs = createTransferArgsSchema.parse(args);
        const data = createTransferRequestFromArgs(parsedArgs);
        const result = await client.createTransfer(
          data,
          idempotencyKey(parsedArgs.idempotency_key),
        );
        return JSON.stringify(result, null, 2);
      }

      case "bridge_get_transfer": {
        const parsedArgs = transferIdArgsSchema.parse(args);
        const result = await client.getTransfer(parsedArgs.transfer_id);
        return JSON.stringify(result, null, 2);
      }

      case "bridge_list_transfers": {
        const parsedArgs = listArgsSchema.parse(args);
        const result = await client.listTransfers(
          parsedArgs.customer_id,
          parsedArgs.cursor,
          parsedArgs.limit,
        );
        return JSON.stringify(result, null, 2);
      }

      case "bridge_create_external_account": {
        const parsedArgs = createExternalAccountArgsSchema.parse(args);
        const data = createExternalAccountRequestFromArgs(parsedArgs);
        const result = await client.createExternalAccount(
          parsedArgs.customer_id,
          data,
          idempotencyKey(parsedArgs.idempotency_key),
        );
        return JSON.stringify(result, null, 2);
      }

      case "bridge_get_external_account": {
        const parsedArgs = externalAccountIdArgsSchema.parse(args);
        const result = await client.getExternalAccount(
          parsedArgs.customer_id,
          parsedArgs.external_account_id,
        );
        return JSON.stringify(result, null, 2);
      }

      case "bridge_list_external_accounts": {
        const parsedArgs = customerIdArgsSchema.parse(args);
        const result = await client.listExternalAccounts(parsedArgs.customer_id);
        return JSON.stringify(result, null, 2);
      }

      case "bridge_create_webhook": {
        const parsedArgs = createWebhookArgsSchema.parse(args);
        const data = createWebhookRequestFromArgs(parsedArgs);
        const result = await client.createWebhook(
          data,
          idempotencyKey(parsedArgs.idempotency_key),
        );
        return JSON.stringify(result, null, 2);
      }

      case "bridge_list_webhooks": {
        const result = await client.listWebhooks();
        return JSON.stringify(result, null, 2);
      }

      case "bridge_get_exchange_rates": {
        const result = await client.getExchangeRates();
        return JSON.stringify(result, null, 2);
      }

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return JSON.stringify(
        {
          error: true,
          message: "Invalid tool arguments",
          issues: error.issues,
        },
        null,
        2,
      );
    }

    if (error instanceof BridgeApiError) {
      return JSON.stringify(
        {
          error: true,
          message: error.message,
          statusCode: error.statusCode,
          response: error.response,
        },
        null,
        2,
      );
    }
    throw error;
  }
}

const server = new Server(
  {
    name: "bridge-mcp",
    version: "0.1.0",
  },
  {
    capabilities: {
      tools: {},
    },
  },
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools,
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  const result = await handleToolCall(name, args as Record<string, unknown>);
  return {
    content: [{ type: "text", text: result }],
  };
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Bridge MCP server running on stdio");
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
