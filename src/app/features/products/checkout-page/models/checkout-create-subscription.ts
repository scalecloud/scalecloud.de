export interface CheckoutCreateSubscriptionRequest {
    productID: string;
    quantity: number;
    checkoutID: string;
    allocationPlan?: string;
}

export interface CheckoutCreateSubscriptionReply {
    status: string;
    subscriptionID: string;
    productName: string;
    email: string;
    trialEnd: number;
    clientSecret?: string;
}