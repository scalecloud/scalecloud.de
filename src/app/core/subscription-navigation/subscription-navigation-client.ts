import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { API_URL } from 'src/app/core/config/api-token';

export interface OpenCloudSubscriptionChoice {
  id: string;
  customName?: string;
}

export interface SubscriptionChoice {
  id: string;
  customName?: string;
  productName?: string;
  productType?: string;
}

export interface UpdateSubscriptionCustomNameRequest {
  subscriptionID: string;
  customName: string;
}

@Injectable({ providedIn: 'root' })
export class SubscriptionNavigationClient {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);
  private readonly dashboardUrl = `${this.apiUrl}/dashboard`;

  readonly subscriptions = signal<SubscriptionChoice[]>([]);
  readonly openCloudSubscriptions = signal<OpenCloudSubscriptionChoice[]>([]);

  getSubscriptions(): Observable<SubscriptionChoice[]> {
    return this.http.get<SubscriptionChoice[]>(`${this.dashboardUrl}/subscriptions`);
  }

  getOpenCloudSubscriptions(): Observable<OpenCloudSubscriptionChoice[]> {
    return this.http.get<OpenCloudSubscriptionChoice[]>(`${this.dashboardUrl}/opencloud/subscriptions`);
  }

  updateCustomName(request: UpdateSubscriptionCustomNameRequest): Observable<unknown> {
    return this.http.post(`${this.dashboardUrl}/subscription/update-custom-name`, request).pipe(
      tap(() => {
        this.subscriptions.update((subscriptions) =>
          subscriptions.map((subscription) =>
            subscription.id === request.subscriptionID
              ? { ...subscription, customName: request.customName.trim() }
              : subscription,
          ),
        );
        this.openCloudSubscriptions.update((subscriptions) =>
          subscriptions.map((subscription) =>
            subscription.id === request.subscriptionID
              ? { ...subscription, customName: request.customName.trim() }
              : subscription,
          ),
        );
      }),
    );
  }
}
