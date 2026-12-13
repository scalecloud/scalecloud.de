import { Component, DOCUMENT, afterRenderEffect, computed, inject, signal, untracked, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatStepper, MatStepperModule } from '@angular/material/stepper';
import { NavigationEnd, NavigationExtras, Params, Router } from '@angular/router';
import { loadStripe } from '@stripe/stripe-js';
import { filter, firstValueFrom, map } from 'rxjs';
import { Log } from 'src/app/core/logging/log';
import { SnackBar } from 'src/app/core/snackbar/snack-bar';
import { StripeKey } from 'src/app/core/stripe/stripe-key';
import { PaymentMethodOverview } from '../../../../dashboard-page/payment-method-overview/payment-method-overview';
import { CheckoutAccountPage } from '../../checkout-account-page/checkout-account-page';
import { CheckoutReview } from '../../checkout-review/checkout-review';
import { CheckoutCreateSubscriptionRequest } from '../../models/checkout-create-subscription';
import { parseQuantity } from '../../models/checkout-quantity';
import { CheckoutSubscriptionClient } from './checkout-subscription-client';

export type CheckoutStepId = 'plan' | 'account' | 'payment' | 'review';

const STEPS: readonly { id: CheckoutStepId; label: string }[] = [
  { id: 'plan', label: 'Plan' },
  { id: 'account', label: 'Account' },
  { id: 'payment', label: 'Payment' },
  { id: 'review', label: 'Review' },
];

/** The checkout: the URL decides the step, the stepper shows the matching component. */
@Component({
  selector: 'app-checkout-stepper',
  templateUrl: './checkout-stepper.html',
  styleUrl: './checkout-stepper.scss',
  imports: [MatStepperModule, CheckoutAccountPage, PaymentMethodOverview, CheckoutReview],
})
export class CheckoutStepper {
  private readonly router = inject(Router);
  private readonly log = inject(Log);
  private readonly snackBar = inject(SnackBar);
  private readonly stripeKey = inject(StripeKey);
  private readonly subscriptionClient = inject(CheckoutSubscriptionClient);
  private readonly document = inject<Document>(DOCUMENT);
  private readonly stepper = viewChild.required(MatStepper);

  readonly steps = STEPS;
  readonly submitting = signal(false);
  readonly createCheckoutSubscriptionAction = (request: CheckoutCreateSubscriptionRequest) =>
    this.createCheckoutSubscription(request);

  readonly currentStep = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => this.stepForUrl(event.urlAfterRedirects)),
    ),
    { initialValue: this.stepForUrl(this.router.url) },
  );
  readonly selectedIndex = computed(() => STEPS.findIndex((step) => step.id === this.currentStep()));

  constructor() {
    afterRenderEffect(() => {
      this.selectedIndex();
      this.stepper();
      untracked(() => this.syncStepper());
    });
  }

  onSelectionChange(index: number): void {
    if (index < this.selectedIndex()) {
      this.goBackTo(STEPS[index].id);
    }
  }

  continueToReview(): void {
    const { productID, quantity: rawQuantity, allocationPlan } = this.orderQueryParams();
    const quantity = parseQuantity(rawQuantity);
    if (!productID || quantity === null) {
      this.snackBar.error('Could not continue to order review. Please try again.');
      return;
    }
    this.navigate(['/checkout'], {
      queryParams: {
        productID,
        quantity,
        checkoutID: crypto.randomUUID(),
        ...(allocationPlan ? { allocationPlan } : {}),
        step: 'review',
      },
    });
  }

  async createCheckoutSubscription(request: CheckoutCreateSubscriptionRequest): Promise<boolean> {
    if (this.submitting()) {
      return false;
    }
    const errorMessage = 'Could not create Subscription. Please try again.';
    if (!request.productID || parseQuantity(String(request.quantity)) === null) {
      this.snackBar.error(errorMessage);
      return false;
    }

    this.submitting.set(true);
    try {
      const checkoutID = request.checkoutID || crypto.randomUUID();
      const checkoutRequest = { ...request, checkoutID };
      const urlTree = this.router.parseUrl(this.router.url);
      if (urlTree.queryParams['checkoutID'] !== checkoutID) {
        urlTree.queryParams = { ...urlTree.queryParams, checkoutID };
        if (!(await this.router.navigateByUrl(urlTree, { replaceUrl: true }))) {
          throw new Error('Could not persist checkout ID in the URL');
        }
      }
      const reply = await firstValueFrom(this.subscriptionClient.createCheckoutSubscription(checkoutRequest));
      if (reply?.status === 'active' || reply?.status === 'trialing') {
        this.snackBar.info('Subscription created.');
        this.navigateToStatus(reply.subscriptionID);
        return true;
      }
      if (reply?.status === 'incomplete' && reply.clientSecret) {
        if (await this.confirmSubscriptionPayment(reply.clientSecret, reply.subscriptionID)) {
          this.navigateToStatus(reply.subscriptionID);
          return true;
        }
        return false;
      }
      this.snackBar.error(
        reply?.status ? 'Could not charge payment method. Please update your payment method.' : errorMessage,
      );
      return false;
    } catch (error) {
      this.log.error(`createCheckoutSubscription failed: ${error}`);
      this.snackBar.error(errorMessage);
      return false;
    } finally {
      this.submitting.set(false);
    }
  }

  private async confirmSubscriptionPayment(clientSecret: string, subscriptionID: string): Promise<boolean> {
    const publicKey = this.stripeKey.getPublicKey();
    if (!publicKey) {
      this.log.error('Cannot confirm checkout payment because the Stripe public key is unavailable.');
      this.snackBar.error('Could not confirm payment. Please try again.');
      return false;
    }
    try {
      const stripe = await loadStripe(publicKey);
      if (!stripe) {
        throw new Error('Stripe.js could not be loaded');
      }
      const returnUrl = new URL(
        this.router.serializeUrl(
          this.router.createUrlTree(['/checkout/status'], { queryParams: { subscriptionID } }),
        ),
        this.document.location.origin,
      ).toString();
      const result = await stripe.confirmPayment({
        clientSecret,
        confirmParams: { return_url: returnUrl },
        redirect: 'if_required',
      });
      if (result.error) {
        this.log.error(`Checkout payment confirmation failed: ${result.error.message}`);
        this.snackBar.error('Payment confirmation failed. Please update your payment method and try again.');
        return false;
      }
      const status = result.paymentIntent?.status;
      if (status === 'succeeded' || status === 'processing') {
        return true;
      }
      this.log.error(`Checkout payment confirmation ended with status ${status ?? 'unknown'}.`);
      this.snackBar.error('Payment is not complete. Please update your payment method and try again.');
      return false;
    } catch (error) {
      this.log.error('Checkout payment confirmation failed', error);
      this.snackBar.error('Could not confirm payment. Please try again.');
      return false;
    }
  }

  private navigateToStatus(subscriptionID: string): void {
    this.navigate(['/checkout/status'], { queryParams: { subscriptionID }, replaceUrl: true });
  }

  private goBackTo(step: CheckoutStepId): void {
    const queryParams = this.orderQueryParams();
    switch (step) {
      case 'plan':
        this.navigate(['/opencloud'], { queryParams });
        break;
      case 'account': {
        const returnUrl = this.router.createUrlTree(['/checkout'], { queryParams }).toString();
        this.navigate(['/checkout/account'], { queryParams: { returnUrl } });
        break;
      }
      case 'payment':
        this.navigate(['/checkout'], { queryParams: { ...queryParams, step: 'payment' } });
        break;
    }
  }

  private navigate(commands: string[], extras: NavigationExtras): void {
    this.router.navigate(commands, extras).then(
      (succeeded) => succeeded || this.syncStepper(),
      (error: unknown) => {
        this.log.error('Checkout navigation failed', error);
        this.syncStepper();
      },
    );
  }

  private syncStepper(): void {
    this.stepper().selectedIndex = this.selectedIndex();
  }

  private stepForUrl(url: string): CheckoutStepId {
    const tree = this.router.parseUrl(url);
    const [first, second] = tree.root.children['primary']?.segments.map((segment) => segment.path) ?? [];

    if (first === 'opencloud') {
      return 'plan';
    }
    if (first === 'checkout' && second === 'account') {
      return 'account';
    }
    return tree.queryParams['step'] === 'review' ? 'review' : 'payment';
  }

  private orderQueryParams(): Params {
    const queryParams = this.router.parseUrl(this.router.url).queryParams;
    const returnUrl = queryParams['returnUrl'];
    const source = typeof returnUrl === 'string' ? this.router.parseUrl(returnUrl).queryParams : queryParams;

    return Object.fromEntries(
      ['productID', 'quantity', 'allocationPlan', 'checkoutID']
        .filter((key) => source[key])
        .map((key) => [key, source[key]]),
    );
  }
}
