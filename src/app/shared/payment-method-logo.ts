import type { PaymentMethodOverviewReply } from '../features/dashboard-page/payment-method-overview/payment-method-overview-model';

export interface PaymentMethodLogo {
  src: string;
  alt: string;
}

const CARD_LOGOS: Record<string, PaymentMethodLogo> = {
  amex: { src: 'img/logo/payment/amex_logo.png', alt: 'American Express Logo' },
  diners: { src: 'img/logo/payment/dinersclub_logo.svg', alt: 'Diners Club Logo' },
  discover: { src: 'img/logo/payment/discover_logo.jpg', alt: 'Discover Logo' },
  eftpos_au: { src: 'img/logo/payment/eftpos_logo.png', alt: 'eftpos Australia Logo' },
  jcb: { src: 'img/logo/payment/jcb_logo.gif', alt: 'Japan Credit Bureau (JCB) Logo' },
  unionpay: { src: 'img/logo/payment/union_logo.svg', alt: 'UnionPay Logo' },
  mastercard: { src: 'img/logo/payment/mastercard_logo.png', alt: 'MasterCard Logo' },
  visa: { src: 'img/logo/payment/visa_logo.png', alt: 'Visa Logo' },
};

export function getPaymentMethodLogo(paymentMethod: PaymentMethodOverviewReply | null): PaymentMethodLogo | null {
  if (!paymentMethod?.has_valid_payment_method) {
    return null;
  }

  if (paymentMethod.type === 'card') {
    return CARD_LOGOS[paymentMethod.card.brand.toLowerCase()] ?? null;
  }
  if (paymentMethod.type === 'sepa_debit') {
    return { src: 'img/logo/payment/sepa_logo.jpg', alt: 'SEPA Logo' };
  }
  if (paymentMethod.type === 'paypal') {
    return { src: 'img/logo/payment/paypal_logo.png', alt: 'PayPal Logo' };
  }

  return null;
}
