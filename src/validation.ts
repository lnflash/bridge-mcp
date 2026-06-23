import { z } from "zod";
import {
  CreateCustomerRequest,
  CreateExternalAccountRequest,
  CreateTransferRequest,
  CreateVirtualAccountRequest,
  CreateWalletRequest,
  CreateWebhookRequest,
} from "./bridge-client.js";

const nonEmptyString = z.string().min(1);
const optionalNonEmptyString = nonEmptyString.optional();
const positiveAmount = z
  .string()
  .regex(/^\d+(\.\d+)?$/, "Amount must be a positive number")
  .refine((value) => Number(value) > 0, "Amount must be greater than 0");

// Lowercase currency/asset code (e.g. usd, eur, usdc, usdb, eurc). Permissive
// enough not to reject valid Bridge currencies, strict enough to block garbage
// flowing into a money-movement request.
const currencyCode = z
  .string()
  .regex(/^[a-z]{3,5}$/, "Currency must be a 3-5 letter lowercase code");

// Fee percentage as a decimal string, bounded to [0, 100].
const percentString = z
  .string()
  .regex(/^\d+(\.\d+)?$/, "Percentage must be a number")
  .refine(
    (value) => Number(value) >= 0 && Number(value) <= 100,
    "Percentage must be between 0 and 100",
  );

export const idempotencyKeySchema = optionalNonEmptyString;

const addressSchema = z
  .object({
    street_line_1: optionalNonEmptyString,
    city: optionalNonEmptyString,
    state: optionalNonEmptyString,
    postal_code: optionalNonEmptyString,
    country: optionalNonEmptyString,
  })
  .passthrough();

export const createCustomerArgsSchema = z
  .discriminatedUnion("type", [
    z.object({
      type: z.literal("individual"),
      first_name: nonEmptyString,
      last_name: nonEmptyString,
      email: z.string().email(),
      phone: optionalNonEmptyString,
      idempotency_key: idempotencyKeySchema,
    }),
    z.object({
      type: z.literal("business"),
      business_name: nonEmptyString,
      email: z.string().email(),
      phone: optionalNonEmptyString,
      idempotency_key: idempotencyKeySchema,
    }),
  ])
  .and(addressSchema);

export const createWalletArgsSchema = z.object({
  customer_id: nonEmptyString,
  chain: z.enum(["solana", "ethereum", "polygon", "base"]),
  idempotency_key: idempotencyKeySchema,
});

export const createVirtualAccountArgsSchema = z.object({
  customer_id: nonEmptyString,
  source_currency: z.enum(["usd", "eur", "mxn", "brl", "gbp"]),
  destination_currency: z.enum(["usdc", "usdb", "eurc"]),
  destination_chain: z.enum(["solana", "ethereum", "polygon", "base"]),
  destination_address: optionalNonEmptyString,
  bridge_wallet_id: optionalNonEmptyString,
  developer_fee_percent: percentString.optional(),
  idempotency_key: idempotencyKeySchema,
});

export const createTransferArgsSchema = z.object({
  amount: positiveAmount.optional(),
  currency: optionalNonEmptyString,
  on_behalf_of: nonEmptyString,
  source_payment_rail: z.enum([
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
  ]),
  source_currency: currencyCode,
  source_address: optionalNonEmptyString,
  source_external_account_id: optionalNonEmptyString,
  source_bridge_wallet_id: optionalNonEmptyString,
  destination_payment_rail: z.enum([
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
  ]),
  destination_currency: currencyCode,
  destination_address: optionalNonEmptyString,
  destination_external_account_id: optionalNonEmptyString,
  destination_bridge_wallet_id: optionalNonEmptyString,
  developer_fee: positiveAmount.optional(),
  developer_fee_percent: percentString.optional(),
  dry_run: z.boolean().optional(),
  idempotency_key: idempotencyKeySchema,
});

export const createExternalAccountArgsSchema = z.object({
  customer_id: nonEmptyString,
  currency: z.enum(["usd", "eur", "mxn", "brl", "gbp"]),
  account_type: z.enum(["us", "iban"]),
  account_owner_name: nonEmptyString,
  bank_name: optionalNonEmptyString,
  account_number: optionalNonEmptyString,
  routing_number: optionalNonEmptyString,
  iban: optionalNonEmptyString,
  bic: optionalNonEmptyString,
  idempotency_key: idempotencyKeySchema,
});

export const createWebhookArgsSchema = z.object({
  url: z.string().url(),
  event_epoch: z.enum(["webhook_creation", "account_creation"]),
  event_categories: z.array(nonEmptyString).optional(),
  idempotency_key: idempotencyKeySchema,
});

export function createCustomerRequestFromArgs(
  args: z.infer<typeof createCustomerArgsSchema>,
): CreateCustomerRequest {
  const address = args.street_line_1
    ? {
        street_line_1: args.street_line_1,
        city: args.city ?? "",
        state: args.state,
        postal_code: args.postal_code ?? "",
        country: args.country ?? "",
      }
    : undefined;

  return args.type === "individual"
    ? {
        type: "individual",
        first_name: args.first_name,
        last_name: args.last_name,
        email: args.email,
        phone: args.phone,
        address,
      }
    : {
        type: "business",
        business_name: args.business_name,
        email: args.email,
        phone: args.phone,
        address,
      };
}

export function createWalletRequestFromArgs(
  args: z.infer<typeof createWalletArgsSchema>,
): CreateWalletRequest {
  return { chain: args.chain };
}

export function createVirtualAccountRequestFromArgs(
  args: z.infer<typeof createVirtualAccountArgsSchema>,
): CreateVirtualAccountRequest {
  return {
    developer_fee_percent: args.developer_fee_percent,
    source: {
      currency: args.source_currency,
    },
    destination: {
      currency: args.destination_currency,
      payment_rail: args.destination_chain,
      address: args.destination_address,
      bridge_wallet_id: args.bridge_wallet_id,
    },
  };
}

export function createTransferRequestFromArgs(
  args: z.infer<typeof createTransferArgsSchema>,
): CreateTransferRequest {
  return {
    amount: args.amount,
    currency: args.currency,
    on_behalf_of: args.on_behalf_of,
    developer_fee: args.developer_fee,
    developer_fee_percent: args.developer_fee_percent,
    source: {
      payment_rail: args.source_payment_rail,
      currency: args.source_currency,
      from_address: args.source_address,
      external_account_id: args.source_external_account_id,
      bridge_wallet_id: args.source_bridge_wallet_id,
    },
    destination: {
      payment_rail: args.destination_payment_rail,
      currency: args.destination_currency,
      to_address: args.destination_address,
      external_account_id: args.destination_external_account_id,
      bridge_wallet_id: args.destination_bridge_wallet_id,
    },
    dry_run: args.dry_run,
  };
}

export function createExternalAccountRequestFromArgs(
  args: z.infer<typeof createExternalAccountArgsSchema>,
): CreateExternalAccountRequest {
  return {
    currency: args.currency,
    account_type: args.account_type,
    account_owner_name: args.account_owner_name,
    bank_name: args.bank_name,
    account_number: args.account_number,
    routing_number: args.routing_number,
    iban: args.iban,
    bic: args.bic,
  };
}

export function createWebhookRequestFromArgs(
  args: z.infer<typeof createWebhookArgsSchema>,
): CreateWebhookRequest {
  return {
    url: args.url,
    event_epoch: args.event_epoch,
    event_categories: args.event_categories,
  };
}
