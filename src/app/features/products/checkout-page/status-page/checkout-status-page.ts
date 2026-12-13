import { Component, inject, signal } from '@angular/core';
import { MatCard, MatCardContent, MatCardHeader, MatCardTitle } from '@angular/material/card';
import { MatProgressBar } from '@angular/material/progress-bar';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Log } from 'src/app/core/logging/log';
import { ChangePaymentStatusPage } from 'src/app/features/change-payment-status-page/change-payment-status-page';
import { CheckoutSubscriptionStatusReply } from '../models/checkout-subscription-status';
import { CheckoutSubscriptionClient } from '../checkout-flow/checkout-stepper/checkout-subscription-client';
import { AsyncButton } from 'src/app/shared/async-button/async-button';

@Component({
  selector: 'app-checkout-status-page',
  templateUrl: './checkout-status-page.html',
  styleUrl: './checkout-status-page.scss',
  imports: [ChangePaymentStatusPage, AsyncButton, MatCard, MatCardContent, MatCardHeader, MatCardTitle, MatProgressBar, RouterLink],
})
export class CheckoutStatusPage {
  private readonly route = inject(ActivatedRoute);
  private readonly client = inject(CheckoutSubscriptionClient);
  private readonly log = inject(Log);

  readonly loading = signal(false);
  readonly status = signal<CheckoutSubscriptionStatusReply | null>(null);
  readonly failed = signal(false);
  readonly isSetupIntentStatus = this.route.snapshot.queryParamMap.has('setup_intent_client_secret');

  constructor() {
    if (!this.isSetupIntentStatus) {
      void this.refresh().catch(() => undefined);
    }
  }

  readonly refresh = async (): Promise<void> => {
    const subscriptionID = this.route.snapshot.queryParamMap.get('subscriptionID');
    if (!subscriptionID) {
      this.failed.set(true);
      const error = new Error('Checkout status URL is missing subscriptionID.');
      this.log.error(error.message);
      throw error;
    }

    this.loading.set(true);
    try {
      this.status.set(await firstValueFrom(this.client.getCheckoutSubscriptionStatus(subscriptionID)));
      this.failed.set(false);
    } catch (error) {
      this.status.set(null);
      this.failed.set(true);
      this.log.error('Could not load checkout subscription status', error);
      throw error;
    } finally {
      this.loading.set(false);
    }
  };
}
