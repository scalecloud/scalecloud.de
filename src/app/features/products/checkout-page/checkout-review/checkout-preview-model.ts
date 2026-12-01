import { PaymentMethodOverviewReply } from '../../../dashboard-page/payment-method-overview/payment-method-overview-model';

export interface CheckoutPreviewRequest {
  productID: string;
  quantity: number;
}

export interface CheckoutPreviewReply {
  productID: string;
  productName: string;
  quantity: number;
  storagePerUnit: number;
  storageUnit: string;
  currency: string;
  interval: 'month' | 'year';
  intervalCount: number;
  dueToday: number;
  recurringTotal: number;
  recurringTax: number;
  trialDays: number;
  trialUnavailableReason: '' | 'quantity' | 'already_used';
  paymentMethod: PaymentMethodOverviewReply;
}
