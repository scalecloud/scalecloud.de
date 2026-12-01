export interface CheckoutSubscriptionStatusReply {
  status: string;
  subscriptionID: string;
  productName: string;
  trialEnd: number;
}
