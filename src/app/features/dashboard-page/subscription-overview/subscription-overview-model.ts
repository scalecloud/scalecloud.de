export interface SubscriptionOverviewModel {
    id: string;
    customName?: string;
    active: boolean;
    subscriptionStatus: string;
    cancelAtPeriodEnd: boolean;
    productName: string;
    productType: string;
    canEditCustomName: boolean;
    storageAmount: number;
    subscriptionQuantity: number;
    userCount: number;
    spaceCount: number;
}