import { Component, ChangeDetectionStrategy, inject, signal, computed, OnInit } from '@angular/core';
import { SubscriptionOverviewModel } from './subscription-overview/subscription-overview-model';
import { SubscriptionOverviewClient } from './subscription-overview/subscription-overview-client';
import { ServiceStatus } from 'src/app/shared/client-status';
import { LastCountStore } from './subscription-overview/last-count/last-count-store';
import { MatCard, MatCardHeader, MatCardTitle, MatCardSubtitle, MatCardContent } from '@angular/material/card';
import { MatProgressBar } from '@angular/material/progress-bar';
import { NgxSkeletonLoaderComponent } from 'ngx-skeleton-loader';
import { MatDivider } from '@angular/material/divider';
import { MatList, MatListItem } from '@angular/material/list';
import { SubscriptionOverview } from './subscription-overview/subscription-overview';
import { LoadingFailed } from '../../shared/loading-failed/loading-failed';
import { Log } from 'src/app/core/logging/log';
import { SubscriptionNavigationClient } from 'src/app/core/subscription-navigation/subscription-navigation-client';
import { SnackBar } from 'src/app/core/snackbar/snack-bar';
import { firstValueFrom } from 'rxjs';

@Component({
  selector: 'app-dashboard-page',
  templateUrl: './dashboard-page.html',
  styleUrl: './dashboard-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatCard,
    MatCardHeader,
    MatProgressBar,
    MatCardTitle,
    NgxSkeletonLoaderComponent,
    MatCardSubtitle,
    MatDivider,
    MatCardContent,
    MatList,
    MatListItem,
    SubscriptionOverview,
    LoadingFailed,
  ],
})
export class DashboardPage implements OnInit {
  private readonly subscriptionOverviewStore = inject(SubscriptionOverviewClient);
  private readonly log = inject(Log);
  private readonly lastCountStore = inject(LastCountStore);
  private readonly subscriptionNavigation = inject(SubscriptionNavigationClient);
  private readonly snackBar = inject(SnackBar);

  readonly ServiceStatus = ServiceStatus;
  readonly reply = signal<SubscriptionOverviewModel[]>([]);
  readonly serviceStatus = signal<ServiceStatus>(ServiceStatus.Initializing);
  readonly skeletonItems = computed(() =>
    Array.from({ length: this.lastCountStore.getLastSubscriptionOverviewCount })
  );

  ngOnInit(): void {
    this.loadSubscriptionsOverview();
  }

  private loadSubscriptionsOverview(): void {
    this.serviceStatus.set(ServiceStatus.Loading);

    this.subscriptionOverviewStore.getSubscriptionsOverview().subscribe({
      next: (subscriptionsOverview) => {
        this.reply.set(subscriptionsOverview);
        this.lastCountStore.setLastSubscriptionOverviewCount = subscriptionsOverview.length;
        this.serviceStatus.set(ServiceStatus.Success);
      },
      error: (error) => {
        this.serviceStatus.set(ServiceStatus.Error);
        this.log.error(`getSubscriptionsOverview failed: ${error}`);
      },
    });
  }

  readonly updateSubscriptionCustomName = async (request: { subscriptionID: string; customName: string }): Promise<void> => {
    const subscription = this.reply().find((item) => item.id === request.subscriptionID);
    if (!subscription?.canEditCustomName) throw new Error('Custom subscription name cannot be updated.');
    try {
      await firstValueFrom(this.subscriptionNavigation.updateCustomName(request));
      this.reply.update((subscriptions) => subscriptions.map((subscription) =>
        subscription.id === request.subscriptionID
          ? { ...subscription, customName: request.customName.trim() }
          : subscription,
      ));
      this.snackBar.info('Custom subscription name updated.');
    } catch (error: unknown) {
      this.log.error('Could not update custom subscription name', error);
      this.snackBar.error('Could not update the custom subscription name. Please try again.');
      throw error;
    }
  };
}