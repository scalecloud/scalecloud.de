import type { PaymentMethodOverviewReply } from '../features/dashboard-page/payment-method-overview/payment-method-overview-model';

export function formatPaymentMethodDisplay(paymentMethod: PaymentMethodOverviewReply | null): string | null {
  if (!paymentMethod) {
    return null;
  }

  switch (paymentMethod.type) {
    case 'card': {
      const { last4, exp_month, exp_year } = paymentMethod.card;
      return `**** **** **** ${last4} - ${exp_month}/${exp_year}`;
    }
    case 'sepa_debit': {
      const { country, last4 } = paymentMethod.sepa_debit;
      const formattedLast4 = last4.length === 4
        ? `${last4.slice(0, 2)} ${last4.slice(2, 4)}`
        : last4;
      return `${country}** **** **** **** **${formattedLast4}`;
    }
    case 'paypal':
      return paymentMethod.paypal.email;
    default:
      return null;
  }
}
