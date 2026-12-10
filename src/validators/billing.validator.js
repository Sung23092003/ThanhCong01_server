import { z } from 'zod';

const idish = z.union([z.number(), z.string()]);
const money = z.union([z.number(), z.string()]);
const optionalText = (max = 50000) => z.string().max(max).optional().nullable();

const orderReferenceFields = {
  order_code: z.string().max(100).optional().nullable(),
  orderCode: z.string().max(100).optional().nullable(),
  code: z.string().max(100).optional().nullable(),
  order_uuid: z.string().max(100).optional().nullable(),
  orderUuid: z.string().max(100).optional().nullable(),
  order_id: idish.optional().nullable(),
  orderId: idish.optional().nullable(),
  uuid: idish.optional().nullable(),
  id: idish.optional().nullable(),
};

const paymentReferenceFields = {
  payment_code: z.string().max(100).optional().nullable(),
  paymentCode: z.string().max(100).optional().nullable(),
  payment_uuid: z.string().max(100).optional().nullable(),
  paymentUuid: z.string().max(100).optional().nullable(),
  payment_id: idish.optional().nullable(),
  paymentId: idish.optional().nullable(),
  uuid: idish.optional().nullable(),
  id: idish.optional().nullable(),
};

const profileFields = {
  company_name: z.string().max(255).optional().nullable(),
  companyName: z.string().max(255).optional().nullable(),
  name: z.string().max(255).optional().nullable(),
  company: z.string().max(255).optional().nullable(),
  tax_code: z.string().max(100).optional().nullable(),
  taxCode: z.string().max(100).optional().nullable(),
  address: z.string().max(500).optional().nullable(),
  email: z.string().max(191).optional().nullable(),
  phone: z.string().max(30).optional().nullable(),
  phone_number: z.string().max(30).optional().nullable(),
  phoneNumber: z.string().max(30).optional().nullable(),
  bank_name: z.string().max(150).optional().nullable(),
  bankName: z.string().max(150).optional().nullable(),
  bank_account: z.string().max(100).optional().nullable(),
  bankAccount: z.string().max(100).optional().nullable(),
  account_number: z.string().max(100).optional().nullable(),
  accountNumber: z.string().max(100).optional().nullable(),
  is_default: z.union([z.boolean(), z.number(), z.string()]).optional().nullable(),
  isDefault: z.union([z.boolean(), z.number(), z.string()]).optional().nullable(),
};

const profileReferenceFields = {
  invoice_profile_uuid: z.string().max(100).optional().nullable(),
  invoiceProfileUuid: z.string().max(100).optional().nullable(),
  profile_uuid: z.string().max(100).optional().nullable(),
  profileUuid: z.string().max(100).optional().nullable(),
  invoice_profile_id: idish.optional().nullable(),
  invoiceProfileId: idish.optional().nullable(),
  profile_id: idish.optional().nullable(),
  profileId: idish.optional().nullable(),
};

export const createOrderSchema = z
  .object({
    template_id: idish.optional().nullable(),
    templateId: idish.optional().nullable(),
    template_uuid: z.string().max(100).optional().nullable(),
    templateUuid: z.string().max(100).optional().nullable(),
    invitation_id: idish.optional().nullable(),
    invitationId: idish.optional().nullable(),
    invitation_uuid: z.string().max(100).optional().nullable(),
    invitationUuid: z.string().max(100).optional().nullable(),
    order_type: z.string().max(50).optional().nullable(),
    orderType: z.string().max(50).optional().nullable(),
    title: z.string().max(255).optional().nullable(),
    name: z.string().max(255).optional().nullable(),
    description: optionalText(50000),
    note: optionalText(50000),
    quantity: idish.optional().nullable(),
    qty: idish.optional().nullable(),
    unit_price: money.optional().nullable(),
    unitPrice: money.optional().nullable(),
    price: money.optional().nullable(),
    total_amount: money.optional().nullable(),
    totalAmount: money.optional().nullable(),
    amount: money.optional().nullable(),
    discount: money.optional().nullable(),
    discount_amount: money.optional().nullable(),
    discountAmount: money.optional().nullable(),
    currency: z.string().max(10).optional().nullable(),
    metadata: z.any().optional().nullable(),
  })
  .passthrough();

export const payOrderSchema = z
  .object({
    ...orderReferenceFields,
    provider: z.string().max(50).optional().nullable(),
    transaction_ref: z.string().max(191).optional().nullable(),
    transactionRef: z.string().max(191).optional().nullable(),
    metadata: z.any().optional().nullable(),
  })
  .passthrough();

export const depositWalletSchema = z
  .object({
    amount: money,
    total_amount: money.optional().nullable(),
    totalAmount: money.optional().nullable(),
    value: money.optional().nullable(),
    currency: z.string().max(10).optional().nullable(),
    provider: z.string().max(50).optional().nullable(),
    metadata: z.any().optional().nullable(),
  })
  .passthrough();

export const confirmPaymentSchema = z
  .object({
    ...paymentReferenceFields,
    transaction_ref: z.string().max(191).optional().nullable(),
    transactionRef: z.string().max(191).optional().nullable(),
    metadata: z.any().optional().nullable(),
  })
  .passthrough();

export const createInvoiceSchema = z
  .object({
    order_code: z.string().max(100).optional().nullable(),
    orderCode: z.string().max(100).optional().nullable(),
    order_uuid: z.string().max(100).optional().nullable(),
    orderUuid: z.string().max(100).optional().nullable(),
    order_id: idish.optional().nullable(),
    orderId: idish.optional().nullable(),
    ...profileReferenceFields,
    ...profileFields,
    amount: money.optional().nullable(),
    total_amount: money.optional().nullable(),
    totalAmount: money.optional().nullable(),
    currency: z.string().max(10).optional().nullable(),
    metadata: z.any().optional().nullable(),
  })
  .passthrough();

export const updateInvoiceProfileSchema = z
  .object({
    ...profileReferenceFields,
    uuid: idish.optional().nullable(),
    id: idish.optional().nullable(),
    ...profileFields,
    metadata: z.any().optional().nullable(),
  })
  .passthrough();

export default {
  createOrderSchema,
  payOrderSchema,
  depositWalletSchema,
  confirmPaymentSchema,
  createInvoiceSchema,
  updateInvoiceProfileSchema,
};
