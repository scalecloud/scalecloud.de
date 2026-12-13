import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Observable } from 'rxjs';
import { MatIcon } from '@angular/material/icon';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatFormField, MatLabel, MatPrefix, MatSuffix } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatTab, MatTabContent, MatTabGroup, MatTabLink, MatTabNav, MatTabNavPanel } from '@angular/material/tabs';
import { LoadingFailed } from '../../shared/loading-failed/loading-failed';
import { Log } from '../../core/logging/log';
import { SnackBar } from '../../core/snackbar/snack-bar';
import { ServiceStatus } from '../../shared/client-status';
import { OpenCloudManagementClient } from './opencloud-management-client';
import { BillingPortalClient } from '../subscription-detail-page/customer-portal/billing-portal-client';
import {
  OpenCloudAddSpaceMemberRequest,
  OpenCloudCreateSpaceRequest,
  OpenCloudDeleteSpaceRequest,
  OpenCloudInviteUserRequest,
  OpenCloudOverviewReply,
  OpenCloudRemoveSpaceMemberRequest,
  OpenCloudUpdateUserRolesRequest,
  OpenCloudRemoveUserRequest,
} from './opencloud-management-model';
import { OpenCloudSummary } from './opencloud-summary/opencloud-summary';
import { OpenCloudUsers } from './opencloud-users/opencloud-users';
import { OpenCloudSpaces } from './opencloud-spaces/opencloud-spaces';
import { SubscriptionDetailCard } from '../subscription-detail-page/subscription-detail-card/subscription-detail-card';
import { PaymentMethodOverview } from '../dashboard-page/payment-method-overview/payment-method-overview';
import { BillingAddressOverview } from '../subscription-detail-page/billing-address-client/billing-address-overview/billing-address-overview';
import { Invoices } from '../subscription-detail-page/invoices/invoices';
import { BillingPortal } from '../subscription-detail-page/customer-portal/billing-portal';
import { firstValueFrom } from 'rxjs';

@Component({
  selector: 'app-opencloud-management-page',
  templateUrl: './opencloud-management-page.html',
  styleUrl: './opencloud-management-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatIcon,
    MatProgressBar,
    MatButton,
    MatIconButton,
    MatFormField,
    MatLabel,
    MatPrefix,
    MatSuffix,
    MatInput,
    MatTab,
    MatTabContent,
    MatTabGroup,
    MatTabLink,
    MatTabNav,
    MatTabNavPanel,
    LoadingFailed,
    OpenCloudSummary,
    OpenCloudUsers,
    OpenCloudSpaces,
    SubscriptionDetailCard,
    PaymentMethodOverview,
    BillingAddressOverview,
    Invoices,
    BillingPortal,
  ],
})
export class OpenCloudManagementPage implements OnInit {
  private readonly client = inject(OpenCloudManagementClient);
  private readonly billingPortal = inject(BillingPortalClient);
  private readonly route = inject(ActivatedRoute);
  private readonly log = inject(Log);
  private readonly snackBar = inject(SnackBar);

  readonly ServiceStatus = ServiceStatus;
  readonly serviceStatus = signal(ServiceStatus.Initializing);
  readonly overview = signal<OpenCloudOverviewReply | null>(null);
  readonly busy = signal(false);
  readonly activeTab = signal<'users' | 'spaces'>('users');
  readonly showForm = signal(false);
  readonly searchQuery = signal('');
  readonly users = computed(() => {
    const data = this.overview();
    if (!data) return [];
    return [
      {
        uid: data.owner.uid || data.owner.email,
        email: data.owner.email,
        roles: ['Owner', 'Administrator', 'Billing'],
        openCloudLinked: data.owner.openCloudLinked,
        storageQuantity: data.owner.storageQuantity,
        usedQuantity: data.owner.usedQuantity ?? 0,
        dailyUsage: data.owner.dailyUsage ?? [],
        isOwner: true,
      },
      ...data.users.map((user) => ({ ...user, isOwner: false })),
    ];
  });
  readonly availableQuantity = computed(() => {
    const data = this.overview();
    if (!data) return 0;
    const allocated = data.owner.storageQuantity
      + data.users.reduce((total, user) => total + user.storageQuantity, 0)
      + data.spaces.reduce((total, space) => total + space.storageQuantity, 0);
    return Math.max(0, data.totalQuantity - allocated);
  });

  ngOnInit(): void {
    this.loadOverview();
  }

  loadOverview(showLoading = true): void {
    const subscriptionID = this.subscriptionID();
    if (!subscriptionID) {
      this.log.error('OpenCloudManagementPage.loadOverview: subscriptionID is missing');
      this.serviceStatus.set(ServiceStatus.Error);
      return;
    }

    if (showLoading) this.serviceStatus.set(ServiceStatus.Loading);
    this.client.getOverview({ subscriptionID }).subscribe({
      next: (reply) => {
        this.overview.set(reply);
        this.serviceStatus.set(ServiceStatus.Success);
        this.busy.set(false);
      },
      error: (error: unknown) => {
        this.log.error('OpenCloud storage overview failed', error);
        this.serviceStatus.set(ServiceStatus.Error);
        this.busy.set(false);
      },
    });
  }

  readonly inviteUser = (request: Omit<OpenCloudInviteUserRequest, 'subscriptionID'>): Promise<void> =>
    this.mutate(
      () => this.client.inviteUser({ ...request, subscriptionID: this.subscriptionID() }),
      'Invitation sent.',
      () => this.showForm.set(false),
    );

  readonly updateUserStorage = (request: { uid: string; storageQuantity: number }): Promise<void> =>
    this.mutate(
      () => this.client.updateUserStorage({ ...request, subscriptionID: this.subscriptionID() }),
      'Personal storage updated.',
    );

  readonly updateUserRoles = (request: Omit<OpenCloudUpdateUserRolesRequest, 'subscriptionID'>): Promise<void> =>
    this.mutate(
      () => this.client.updateUserRoles({ ...request, subscriptionID: this.subscriptionID() }),
      'User roles updated.',
    );

  readonly removeUser = (request: Omit<OpenCloudRemoveUserRequest, 'subscriptionID'>): Promise<void> =>
    this.mutate(
      () => this.client.removeUser({ ...request, subscriptionID: this.subscriptionID() }),
      'User removed from subscription.',
    );

  readonly updateUserAllocation = (request: { uid: string; storageQuantity: number; isOwner: boolean }): Promise<void> => {
    if (request.isOwner) {
      return this.updateOwnerStorage(request.storageQuantity);
    }
    return this.updateUserStorage(request);
  };

  readonly updateOwnerStorage = (storageQuantity: number): Promise<void> =>
    this.mutate(
      () => this.client.updateOwnerStorage({ storageQuantity, subscriptionID: this.subscriptionID() }),
      'Personal storage updated.',
    );

  readonly createSpace = (request: Omit<OpenCloudCreateSpaceRequest, 'subscriptionID'>): Promise<void> =>
    this.mutate(
      () => this.client.createSpace({ ...request, subscriptionID: this.subscriptionID() }),
      'Space created.',
      () => this.showForm.set(false),
    );

  readonly updateSpaceStorage = (request: { spaceID: string; storageQuantity: number }): Promise<void> =>
    this.mutate(
      () => this.client.updateSpaceStorage({ ...request, subscriptionID: this.subscriptionID() }),
      'Space storage updated.',
    );

  readonly deleteSpace = (request: Omit<OpenCloudDeleteSpaceRequest, 'subscriptionID'>): Promise<void> =>
    this.mutate(
      () => this.client.deleteSpace({ ...request, subscriptionID: this.subscriptionID() }),
      'Space deleted.',
    );

  readonly addSpaceMember = (request: Omit<OpenCloudAddSpaceMemberRequest, 'subscriptionID'>): Promise<void> =>
    this.mutate(
      () => this.client.addSpaceMember({ ...request, subscriptionID: this.subscriptionID() }),
      'User added to space.',
    );

  readonly removeSpaceMember = (request: Omit<OpenCloudRemoveSpaceMemberRequest, 'subscriptionID'>): Promise<void> =>
    this.mutate(
      () => this.client.removeSpaceMember({ ...request, subscriptionID: this.subscriptionID() }),
      'User removed from space.',
    );

  onTabChange(): void {
    this.showForm.set(false);
    this.searchQuery.set('');
  }

  selectTab(tab: 'users' | 'spaces'): void {
    this.activeTab.set(tab);
    this.showForm.set(false);
    this.searchQuery.set('');
  }

  openForm(tab: 'users' | 'spaces'): void {
    if (tab === 'spaces' && this.availableQuantity() < 1) return;
    this.showForm.set(true);
  }

  readonly openBillingPortal = async (): Promise<void> => {
    try {
      const portal = await firstValueFrom(this.billingPortal.getBillingPortal());
      window.open(portal.url, '_blank', 'noopener');
    } catch (error: unknown) {
      this.log.error('OpenCloudManagementPage.openBillingPortal failed', error);
      this.snackBar.error('Could not open billing settings. Please try again.');
      throw error;
    }
  };

  private async mutate(
    action: () => Observable<unknown>,
    successMessage: string,
    onSuccess?: () => void,
    errorMessage = 'Could not update OpenCloud storage. Please try again.',
  ): Promise<void> {
    if (this.busy()) throw new Error('An OpenCloud update is already in progress.');
    this.busy.set(true);
    this.snackBar.infoDuration('Changes are being saved', 0);
    try {
      await firstValueFrom(action());
      this.snackBar.info(successMessage);
      onSuccess?.();
      this.loadOverview(false);
    } catch (error: unknown) {
      this.log.error('OpenCloud storage update failed', error);
      this.snackBar.error(errorMessage);
      this.busy.set(false);
      throw error;
    }
  }

  private subscriptionID(): string {
    return this.route.snapshot.paramMap.get('subscriptionID') ?? '';
  }
}