import { Component, OnInit, ChangeDetectionStrategy, inject, input, signal } from '@angular/core';
import { SubscriptionDetailReply } from './subscription-detail-card-model';
import { ActivatedRoute } from '@angular/router';
import { ServiceStatus } from 'src/app/shared/client-status';
import { MatCard, MatCardHeader, MatCardTitle, MatCardSubtitle, MatCardContent } from '@angular/material/card';
import { MatProgressBar } from '@angular/material/progress-bar';
import { NgxSkeletonLoaderComponent } from 'ngx-skeleton-loader';
import { MatDivider } from '@angular/material/divider';
import { MatList, MatListItem, MatListItemIcon } from '@angular/material/list';
import { MatTooltip } from '@angular/material/tooltip';
import { MatIcon } from '@angular/material/icon';
import { MatIconButton } from '@angular/material/button';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { CancelState } from '../cancel-state/cancel-state';
import { LoadingFailed } from '../../../shared/loading-failed/loading-failed';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { Log } from 'src/app/core/logging/log';
import { SnackBar } from 'src/app/core/snackbar/snack-bar';
import { PermissionStore } from 'src/app/core/permission-store/permission-store';
import { SubscriptionDetailCardClient } from './subscription-detail-card-client';
import { SubscriptionStatusChip } from '../../../shared/subscription-status-chip/subscription-status-chip';
import { SubscriptionNavigationClient } from '../../../core/subscription-navigation/subscription-navigation-client';
import { AsyncButton } from '../../../shared/async-button/async-button';
import { firstValueFrom } from 'rxjs';

@Component({
    selector: 'app-subscription-detail-card',
    templateUrl: './subscription-detail-card.html',
    styleUrls: ['./subscription-detail-card.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [MatCard, MatProgressBar, MatCardHeader, MatCardTitle, NgxSkeletonLoaderComponent, MatCardSubtitle, MatDivider, MatCardContent, MatList, MatListItem, MatListItemIcon, MatTooltip, MatIcon, MatIconButton, MatFormField, MatLabel, MatInput, CancelState, LoadingFailed, CurrencyPipe, DatePipe, SubscriptionStatusChip, AsyncButton]
})
export class SubscriptionDetailCard implements OnInit {
  private readonly permissionStore = inject(PermissionStore);
  private readonly subscriptionDetailCardClient = inject(SubscriptionDetailCardClient);
  private readonly subscriptionNavigation = inject(SubscriptionNavigationClient);
  private readonly route = inject(ActivatedRoute);
  private readonly log = inject(Log);
  private readonly snackBar = inject(SnackBar);

  readonly reply = signal<SubscriptionDetailReply | undefined>(undefined);
  readonly ServiceStatus = ServiceStatus;
  readonly serviceStatus = signal<ServiceStatus>(ServiceStatus.Initializing);
  readonly openCloud = input(false);
  readonly editingCustomName = signal(false);
  readonly customNameDraft = signal('');
  readonly savingCustomName = signal(false);

  ngOnInit(): void {
    void this.checkPermissions();
  }

  getSubscriptionID(): string {
    return this.route.snapshot.paramMap.get('subscriptionID') || '';
  }

  async checkPermissions() {
    const subscriptionID = this.getSubscriptionID();
    if (!subscriptionID) {
      this.log.error('SeatsComponent.checkPermissions: subscriptionID is null');
      this.serviceStatus.set(ServiceStatus.Error);
      return;
    }

    if (this.openCloud()) {
      this.reloadSubscriptionDetail();
      return;
    }

    try {
      const hasSeat = await this.permissionStore.hasSeat(subscriptionID);
      if (hasSeat) {
        this.reloadSubscriptionDetail();
      } else {
        this.serviceStatus.set(ServiceStatus.NoPermission);
      }
    } catch (error) {
      this.serviceStatus.set(ServiceStatus.Error);
      this.snackBar.error('An error occurred while checking permissions.');
      this.log.error('SeatsComponent.checkPermissions: error checking permissions', error);
    }
  }

  reloadSubscriptionDetail(): void {
    this.serviceStatus.set(ServiceStatus.Loading);
    const subscriptionID = this.getSubscriptionID();
    if (subscriptionID == null) {
      this.log.error('SubscriptionDetailComponent.getSubscriptionDetail: id is null');
      this.serviceStatus.set(ServiceStatus.Error);
      return;
    }

    this.subscriptionDetailCardClient.getSubscriptionDetail(subscriptionID)
      .subscribe({
        next: subscriptionDetail => {
          this.reply.set(subscriptionDetail);
          this.serviceStatus.set(ServiceStatus.Success);
        },
        error: error => {
          this.serviceStatus.set(ServiceStatus.Error);
          this.log.error('SubscriptionDetailComponent.getSubscriptionDetail: error fetching subscription detail', error);
        }
      });
  }

  getID(): string {
    return this.reply()?.id || '';
  }

  isActive(): boolean {
    return this.reply()?.active || false;
  }

  getProductName(): string {
    return this.reply()?.product_name || '';
  }

  getCustomName(): string {
    return this.reply()?.customName?.trim() || '';
  }

  getProductSubtitle(): string {
    const productType = this.getProductType();
    if (this.getCustomName()) return this.getProductName();
    return productType === this.getProductName() ? '' : productType;
  }

  canEditCustomName(): boolean {
    return this.reply()?.canEditCustomName ?? false;
  }

  startEditingCustomName(): void {
    if (!this.canEditCustomName()) return;
    this.customNameDraft.set(this.getCustomName());
    this.editingCustomName.set(true);
  }

  cancelEditingCustomName(): void {
    this.editingCustomName.set(false);
  }

  readonly saveCustomName = async (): Promise<void> => {
    if (!this.canEditCustomName() || this.savingCustomName()) {
      throw new Error('Custom subscription name cannot be updated.');
    }

    const customName = this.customNameDraft();
    this.savingCustomName.set(true);
    try {
      await firstValueFrom(this.subscriptionNavigation.updateCustomName({
        subscriptionID: this.getSubscriptionID(),
        customName,
      }));
      this.reply.update(reply => reply ? { ...reply, customName: customName.trim() } : reply);
      this.editingCustomName.set(false);
      this.snackBar.info('Custom subscription name updated.');
    } catch (error: unknown) {
      this.log.error('Could not update custom subscription name', error);
      this.snackBar.error('Could not update the custom subscription name. Please try again.');
      throw error;
    } finally {
      this.savingCustomName.set(false);
    }
  };

  getProductType(): string {
    return this.reply()?.product_type || '';
  }

  getSubscriptionStatus(): string {
    return this.reply()?.status || 'unknown';
  }

  getStorageAmount(): number {
    return this.reply()?.storage_amount || 0;
  }

  getStorageUnit(): string {
    return this.reply()?.storage_unit || 'TB';
  }

  getTotalStorageAmount(): number {
    return this.getStorageAmount() * this.getUserCount();
  }

  getUserCount(): number {
    return this.reply()?.user_count || 0;
  }

  getPricePerMonth(): number {
    return this.reply()?.price_per_month || 0;
  }

  getTotalPricePerMonth(): number {
    return this.getPricePerMonth() * this.getUserCount();
  }

  getCurrency(): string {
    return this.reply()?.currency.toUpperCase() || '';
  }

  isTrailing(): boolean {
    return this.reply()?.status === 'trialing';
  }

  getTrailingEnd(): number {
    return this.reply()?.trial_end || 0;
  }

  isCancelAtPeriodEnd(): boolean {
    return this.reply()?.cancel_at_period_end || false;
  }

  getCancelAt(): number {
    return this.reply()?.cancel_at || 0;
  }

  getCurrentPeriodEnd(): number {
    return this.reply()?.current_period_end || 0;
  }
}