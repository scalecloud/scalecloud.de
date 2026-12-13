import { Component, ChangeDetectionStrategy, input, computed, signal } from '@angular/core';
import { SubscriptionOverviewModel } from './subscription-overview-model';
import { MatCard, MatCardHeader, MatCardTitle, MatCardSubtitle, MatCardContent, MatCardActions } from '@angular/material/card';
import { MatDivider } from '@angular/material/divider';
import { MatList, MatListItem, MatListItemIcon } from '@angular/material/list';
import { MatTooltip } from '@angular/material/tooltip';
import { MatIcon } from '@angular/material/icon';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { RouterLink } from '@angular/router';
import { ProductType } from '../../products/product-model';
import { SubscriptionStatusChip } from '../../../shared/subscription-status-chip/subscription-status-chip';
import { AsyncButton } from '../../../shared/async-button/async-button';

@Component({
  selector: 'app-subscription-overview',
  templateUrl: './subscription-overview.html',
  styleUrl: './subscription-overview.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatCard, MatCardHeader, MatCardTitle, MatCardSubtitle, MatCardContent, MatCardActions,
    MatDivider, MatList, MatListItem, MatListItemIcon,
    MatTooltip, MatIcon, MatButton, MatIconButton, MatFormField, MatLabel, MatInput,
    SubscriptionStatusChip,
    AsyncButton,
    RouterLink,
  ],
})
export class SubscriptionOverview {
  readonly ProductType = ProductType;

  // Input property expected by the tests and consumers
  readonly subscriptionOverview = input<SubscriptionOverviewModel | undefined>(undefined);

  // Keep a `subscriptionOverviewModel` computed signal for backwards compatibility
  readonly subscriptionOverviewModel = computed(() => this.subscriptionOverview());
  readonly updateCustomName = input.required<(request: { subscriptionID: string; customName: string }) => Promise<void>>();
  readonly editingCustomName = signal(false);
  readonly customNameDraft = signal('');
  readonly displayTitle = computed(() => {
    const subscription = this.subscriptionOverviewModel();
    return subscription?.customName?.trim() || subscription?.productName || '';
  });
  readonly showProductName = computed(() => {
    const subscription = this.subscriptionOverviewModel();
    return !!subscription?.productName && subscription.productName !== this.displayTitle();
  });
  readonly showProductType = computed(() => {
    const subscription = this.subscriptionOverviewModel();
    return !!subscription?.productType
      && subscription.productType !== subscription.productName
      && subscription.productType !== this.displayTitle();
  });

  /** Storage per purchased subscription unit, in TB. */
  readonly totalStorageAmount = computed(() => {
    const storage = this.subscriptionOverviewModel()?.storageAmount ?? 0;
    const quantity = this.subscriptionOverviewModel()?.subscriptionQuantity ?? 0;
    return storage * quantity;
  });

  startEditingCustomName(): void {
    const subscription = this.subscriptionOverviewModel();
    if (!subscription?.canEditCustomName) return;
    this.customNameDraft.set(subscription.customName ?? '');
    this.editingCustomName.set(true);
  }

  cancelEditingCustomName(): void {
    this.editingCustomName.set(false);
  }

  readonly saveCustomName = async (): Promise<void> => {
    const subscription = this.subscriptionOverviewModel();
    if (!subscription?.canEditCustomName) return;
    await this.updateCustomName()({ subscriptionID: subscription.id, customName: this.customNameDraft() });
    this.editingCustomName.set(false);
  };
}