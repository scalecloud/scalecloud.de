import { Component, ChangeDetectionStrategy, computed, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { CheckoutReview } from './checkout-review/checkout-review';
import { CheckoutCreateSubscriptionReply, CheckoutCreateSubscriptionRequest } from './checkout-create-subscription';
import { CheckoutSubscriptionClient } from './checkout-payment/checkout-subscription-client';
import { Log } from 'src/app/core/logging/log';
import { SnackBar } from 'src/app/core/snackbar/snack-bar';
import { PaymentMethodOverview } from '../../dashboard-page/payment-method-overview/payment-method-overview';
import { CheckoutStepper, CheckoutStepId } from './checkout-stepper/checkout-stepper';

@Component({
    selector: 'app-checkout-page',
    templateUrl: './checkout-page.html',
    styleUrls: ['./checkout-page.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [PaymentMethodOverview, CheckoutReview, CheckoutStepper]
})
export class CheckoutPage {
  private readonly log = inject(Log);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly snackBar = inject(SnackBar);
  private readonly checkoutSubscriptionService = inject(CheckoutSubscriptionClient);

  private readonly queryParamMap = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });

  readonly isReview = computed(() => this.queryParamMap().get('step') === 'review');

  continueToReview(): void {
    const productID = this.queryParamMap().get('productID');
    const rawQuantity = this.queryParamMap().get('quantity');
    const quantity = rawQuantity === null ? 1 : Number(rawQuantity);
    if (!productID || !Number.isInteger(quantity) || quantity < 1 || quantity > 999) {
      this.snackBar.error('Could not continue to order review. Please try again.');
      return;
    }
    void this.router.navigate(['/checkout'], {
      queryParams: {
        productID,
        quantity,
        ...this.allocationPlanQueryParam(),
        step: 'review',
      },
    }).catch((error: unknown) => this.log.error('Order review navigation failed', error));
  }

  backToPayment(): void {
    void this.router.navigate(['/checkout'], {
      queryParams: {
        productID: this.queryParamMap().get('productID'),
        quantity: this.queryParamMap().get('quantity'),
        ...this.allocationPlanQueryParam(),
        step: 'payment',
      },
    }).catch((error: unknown) => this.log.error('Checkout navigation failed', error));
  }

  goToStep(step: CheckoutStepId): void {
    const currentIndex = this.isReview() ? 3 : 2;
    const selectedIndex = ['plan', 'account', 'payment', 'review'].indexOf(step);
    if (selectedIndex < 0 || selectedIndex >= currentIndex) {
      return;
    }

    if (step === 'plan') {
      void this.router.navigate(['/opencloud'], {
        queryParams: {
          quantity: this.queryParamMap().get('quantity'),
          ...this.allocationPlanQueryParam(),
        },
      }).catch((error: unknown) => this.log.error('Plan navigation failed', error));
      return;
    }

    if (step === 'account') {
      const returnUrl = this.router.createUrlTree(['/checkout'], {
        queryParams: {
          productID: this.queryParamMap().get('productID'),
          quantity: this.queryParamMap().get('quantity'),
          ...this.allocationPlanQueryParam(),
        },
      }).toString();

      void this.router.navigate(['/checkout/account'], {
        queryParams: { returnUrl },
      }).catch((error: unknown) => this.log.error('Account navigation failed', error));
      return;
    }

    this.backToPayment();
  }

  async createCheckoutSubscription(checkoutIntegrationRequest: CheckoutCreateSubscriptionRequest): Promise<void> {
    const errorMessage = 'Could not create Subscription. Please try again.';

    if (
      !checkoutIntegrationRequest?.productID
      || !Number.isInteger(checkoutIntegrationRequest.quantity)
      || checkoutIntegrationRequest.quantity < 1
      || checkoutIntegrationRequest.quantity > 999
    ) {
      this.snackBar.error(errorMessage);
      return;
    }

    try {
      const checkoutIntegrationReply: CheckoutCreateSubscriptionReply = await firstValueFrom(
        this.checkoutSubscriptionService.createCheckoutSubscription(checkoutIntegrationRequest),
      );

      if (!checkoutIntegrationReply?.status) {
        this.snackBar.error(errorMessage);
        return;
      }

      if (checkoutIntegrationReply.status === 'active' || checkoutIntegrationReply.status === 'trialing') {
        this.snackBar.info('Subscription created.');
        this.router.navigate(['/checkout/status'], { queryParams: checkoutIntegrationReply });
      } else {
        this.snackBar.error('Could not charge payment method. Please update your payment method.');
      }
    } catch (error) {
      this.log.error('createCheckoutSubscription failed: ' + error);
      this.snackBar.error(errorMessage);
    }
  }

  private allocationPlanQueryParam(): { allocationPlan?: string } {
    const allocationPlan = this.queryParamMap().get('allocationPlan');
    return allocationPlan ? { allocationPlan } : {};
  }
}