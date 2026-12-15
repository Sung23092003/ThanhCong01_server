import { Router } from 'express';
import * as billingController from '../controllers/billing.controller.js';
import { authenticate, requireAdmin } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  confirmPaymentSchema,
  createInvoiceSchema,
  createOrderSchema,
  depositWalletSchema,
  payOrderSchema,
  updateInvoiceProfileSchema,
} from '../validators/billing.validator.js';

const router = Router();

// ── Orders ──────────────────────────────────────────────────────────────────
router.post(
  '/createOrder',
  authenticate,
  validate(createOrderSchema),
  asyncHandler(billingController.createOrder),
);
router.get('/getOrders', authenticate, asyncHandler(billingController.listOrders));
router.get('/orders', authenticate, asyncHandler(billingController.listOrders));
router.get('/getOrder', authenticate, asyncHandler(billingController.getOrder));
router.get('/orders/:id', authenticate, asyncHandler(billingController.getOrder));

// ── Payments ────────────────────────────────────────────────────────────────
// SePay webhook: không auth user (xác thực HMAC trong controller),
// raw body được mount ở app.js trước express.json.
router.post(
  '/sepay/webhook',
  asyncHandler(billingController.sepayWebhook),
);
router.post(
  '/payWithWallet',
  authenticate,
  validate(payOrderSchema),
  asyncHandler(billingController.payWithWallet),
);
router.post(
  '/payWithBank',
  authenticate,
  validate(payOrderSchema),
  asyncHandler(billingController.payWithBank),
);
router.get('/getPayments', authenticate, asyncHandler(billingController.listPayments));
router.get('/payments', authenticate, asyncHandler(billingController.listPayments));
router.get('/paymentStatus', authenticate, asyncHandler(billingController.paymentStatus));

// Admin confirms a bank transfer / wallet deposit. This is intentionally
// admin-only because there is no payment gateway webhook in local mode.
router.post(
  '/confirmPayment',
  authenticate,
  requireAdmin,
  validate(confirmPaymentSchema),
  asyncHandler(billingController.confirmPayment),
);
router.post(
  '/payments/confirm',
  authenticate,
  requireAdmin,
  validate(confirmPaymentSchema),
  asyncHandler(billingController.confirmPayment),
);

// ── Wallet ──────────────────────────────────────────────────────────────────
router.get('/wallet', authenticate, asyncHandler(billingController.getWallet));
router.get('/getWallet', authenticate, asyncHandler(billingController.getWallet));
router.get(
  '/getWalletTransactions',
  authenticate,
  asyncHandler(billingController.listWalletTransactions),
);
router.get(
  '/wallet/transactions',
  authenticate,
  asyncHandler(billingController.listWalletTransactions),
);
router.post(
  '/wallet/deposit',
  authenticate,
  validate(depositWalletSchema),
  asyncHandler(billingController.depositWallet),
);
router.post(
  '/wallet/deposit/confirm',
  authenticate,
  requireAdmin,
  validate(confirmPaymentSchema),
  asyncHandler(billingController.confirmPayment),
);

// ── Invoices ────────────────────────────────────────────────────────────────
router.post(
  '/createInvoice',
  authenticate,
  validate(createInvoiceSchema),
  asyncHandler(billingController.createInvoice),
);
router.get(
  '/getInvoiceProfiles',
  authenticate,
  asyncHandler(billingController.getInvoiceProfiles),
);
router.get(
  '/invoiceProfiles',
  authenticate,
  asyncHandler(billingController.getInvoiceProfiles),
);
router.put(
  '/updateInvoiceProfile',
  authenticate,
  validate(updateInvoiceProfileSchema),
  asyncHandler(billingController.updateInvoiceProfile),
);
router.patch(
  '/updateInvoiceProfile',
  authenticate,
  validate(updateInvoiceProfileSchema),
  asyncHandler(billingController.updateInvoiceProfile),
);
router.get('/getInvoices', authenticate, asyncHandler(billingController.listInvoices));
router.get('/invoices', authenticate, asyncHandler(billingController.listInvoices));

export default router;
