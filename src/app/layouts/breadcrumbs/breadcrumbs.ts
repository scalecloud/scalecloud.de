import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, startWith } from 'rxjs';
import { MatIcon } from '@angular/material/icon';
import { MatButton } from '@angular/material/button';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { Log } from 'src/app/core/logging/log';
import { SubscriptionChoice, SubscriptionNavigationClient } from 'src/app/core/subscription-navigation/subscription-navigation-client';

interface Breadcrumb {
  label: string;
  url: string;
  current: boolean;
  subscriptionID?: string;
}

@Component({
  selector: 'app-breadcrumbs',
  standalone: true,
  templateUrl: './breadcrumbs.html',
  styleUrl: './breadcrumbs.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, MatIcon, MatButton, MatMenu, MatMenuItem, MatMenuTrigger],
})
export class Breadcrumbs {
  private readonly router = inject(Router);
  private readonly log = inject(Log);
  private readonly subscriptionNavigation = inject(SubscriptionNavigationClient);
  readonly activeSubscriptionID = signal('');
  readonly subscriptions = this.subscriptionNavigation.subscriptions;
  private readonly navigationEnd = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      startWith(null),
    ),
    { initialValue: null },
  );

  private readonly currentSubscription = computed(() => {
    this.navigationEnd();
    const match = this.router.url.match(/\/dashboard\/(opencloud|subscription)\/([^/?#]+)/);
    return match?.[2];
  });

  constructor() {
    effect((onCleanup) => {
      const currentSubscription = this.currentSubscription();
      const subscriptionID = currentSubscription ?? '';
      this.activeSubscriptionID.set(subscriptionID);
      this.subscriptionNavigation.subscriptions.set([]);
      this.subscriptionNavigation.openCloudSubscriptions.set([]);
      if (!subscriptionID) {
        return;
      }

      const overviewRequest = this.subscriptionNavigation.getSubscriptions().subscribe({
        next: (subscriptions) => {
          const adminOpenCloudIDs = new Set(
            untracked(() => this.subscriptionNavigation.openCloudSubscriptions())
              .map((subscription) => subscription.id),
          );
          this.mergeSubscriptions(subscriptions.filter(
            (subscription) => subscription.productType !== 'OpenCloud' || adminOpenCloudIDs.has(subscription.id),
          ));
        },
        error: (error: unknown) => this.log.error('Could not load subscriptions for breadcrumb', error),
      });
      const openCloudRequest = this.subscriptionNavigation.getOpenCloudSubscriptions().subscribe({
        next: (subscriptions) => {
          this.subscriptionNavigation.openCloudSubscriptions.set(subscriptions);
          this.mergeSubscriptions(subscriptions.map((subscription) => ({
            ...subscription,
            productName: 'OpenCloud',
            productType: 'OpenCloud',
          })));
        },
        error: (error: unknown) => this.log.error('Could not load OpenCloud subscriptions for breadcrumb', error),
      });
      onCleanup(() => {
        overviewRequest.unsubscribe();
        openCloudRequest.unsubscribe();
      });
    });
  }

  readonly items = computed(() => {
    this.navigationEnd();
    const subscriptions = this.subscriptions();
    const items: Breadcrumb[] = [];
    let urlSegments: string[] = [];
    let route = this.router.routerState.snapshot.root;

    while (route) {
      urlSegments = [...urlSegments, ...route.url.map(segment => segment.path)];
      let label = route.routeConfig?.data?.['breadcrumb'];

      if (typeof label === 'string') {
        const hasSubscriptionID = route.routeConfig?.path?.includes(':subscriptionID') ?? false;
        const subscriptionID = hasSubscriptionID ? urlSegments[urlSegments.length - 1] : undefined;
        const subscription = subscriptions.find((item) => item.id === subscriptionID);
        if (subscription) {
          label = subscription.customName?.trim() || subscription.productName || label;
        }
        items.push({ label, url: `/${urlSegments.join('/')}`, current: false, subscriptionID });
      }

      if (!route.firstChild) {
        break;
      }
      route = route.firstChild;
    }

    return items.map((item, index) => ({
      ...item,
      current: index === items.length - 1,
    }));
  });

  subscriptionMenuLabel(subscription: SubscriptionChoice): string {
    const label = subscription.customName?.trim()
      || subscription.productName?.trim()
      || subscription.productType
      || `Subscription (${subscription.id.slice(-4)})`;
    return subscription.productType && subscription.productType !== label
      ? `${label} (${subscription.productType})`
      : label;
  }

  subscriptionRoute(subscription: SubscriptionChoice): string[] {
    const basePath = subscription.productType === 'OpenCloud'
      ? '/dashboard/opencloud'
      : '/dashboard/subscription';
    return [basePath, subscription.id];
  }

  private mergeSubscriptions(incoming: SubscriptionChoice[]): void {
    const byID = new Map(untracked(() => this.subscriptions()).map((subscription) => [subscription.id, subscription]));
    for (const subscription of incoming) {
      const existing = byID.get(subscription.id);
      byID.set(subscription.id, {
        ...existing,
        ...subscription,
        customName: subscription.customName?.trim() || existing?.customName,
      });
    }
    this.subscriptionNavigation.subscriptions.set([...byID.values()]);
  }
}