export interface OpenCloudUsagePoint {
  date: string;
  usedQuantity: number;
}

export interface OpenCloudUserAllocation {
  uid: string;
  email: string;
  roles: string[];
  openCloudLinked: boolean;
  storageQuantity: number;
  usedQuantity?: number;
  dailyUsage?: OpenCloudUsagePoint[];
}

export interface OpenCloudSpaceAllocation {
  id: string;
  name: string;
  storageQuantity: number;
  memberCount: number;
  members: OpenCloudManagedSpaceMember[];
  usedQuantity?: number;
  dailyUsage?: OpenCloudUsagePoint[];
}

export interface OpenCloudManagedSpaceMember {
  permissionID: string;
  uid?: string;
  userID?: string;
  groupID?: string;
  displayName?: string;
  email?: string;
}

export interface OpenCloudOverviewRequest {
  subscriptionID: string;
}

export interface OpenCloudSubscriptionQuantityRequest {
  subscriptionID: string;
  quantity: number;
  prorationDate?: number;
}

export interface OpenCloudSubscriptionQuantityPreview {
  subscriptionID: string;
  currentQuantity: number;
  quantity: number;
  minimumQuantity: number;
  storageAmount: number;
  storageUnit: string;
  currency: string;
  interval: string;
  intervalCount: number;
  isTrialing: boolean;
  dueToday: number;
  currentRecurringTotal?: number;
  recurringTotal: number;
  recurringTax: number;
  currentPeriodEnd: number;
  prorationDate: number;
}

export interface OpenCloudSubscriptionQuantityUpdateReply {
  subscriptionID: string;
  currentQuantity: number;
  pendingQuantity?: number;
  applied: boolean;
  requiresPaymentConfirmation: boolean;
  clientSecret?: string;
}

export interface OpenCloudSubscriptionQuantityStatus {
  subscriptionID: string;
  currentQuantity: number;
  minimumQuantity: number;
  pendingQuantity?: number;
  pending: boolean;
  clientSecret?: string;
}

export interface OpenCloudOverviewReply {
  subscriptionID: string;
  customName?: string;
  totalQuantity: number;
  storageAmount: number;
  storageUnit: string;
  users: OpenCloudUserAllocation[];
  spaces: OpenCloudSpaceAllocation[];
}

export interface OpenCloudInviteUserRequest {
  subscriptionID: string;
  email: string;
  storageQuantity: number;
  roles: string[];
}

export interface OpenCloudUpdateUserStorageRequest {
  subscriptionID: string;
  uid: string;
  storageQuantity: number;
}

export interface OpenCloudUpdateUserRolesRequest {
  subscriptionID: string;
  uid: string;
  roles: string[];
}

export interface OpenCloudCreateSpaceRequest {
  subscriptionID: string;
  name: string;
  storageQuantity: number;
}

export interface OpenCloudUpdateSpaceStorageRequest {
  subscriptionID: string;
  spaceID: string;
  storageQuantity: number;
}

export interface OpenCloudAddSpaceMemberRequest {
  subscriptionID: string;
  spaceID: string;
  email: string;
}

export interface OpenCloudRemoveSpaceMemberRequest {
  subscriptionID: string;
  spaceID: string;
  permissionID: string;
}

export interface OpenCloudDeleteSpaceRequest {
  subscriptionID: string;
  spaceID: string;
}

export interface OpenCloudRemoveUserRequest {
  subscriptionID: string;
  uid: string;
}

