import { CurrencyPipe } from '@angular/common';
import { Component, computed, effect, inject, input } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { MatCard, MatCardActions, MatCardContent, MatCardHeader, MatCardTitle } from '@angular/material/card';
import { MatDivider } from '@angular/material/divider';
import { MatProgressBar } from '@angular/material/progress-bar';
import { ActivatedRoute } from '@angular/router';
import { Log } from 'src/app/core/logging/log';
import { AsyncButton } from 'src/app/shared/async-button/async-button';
import { LoadingFailed } from 'src/app/shared/loading-failed/loading-failed';
import { formatPaymentMethodDisplay } from 'src/app/shared/payment-method-display';
import { getPaymentMethodLogo } from 'src/app/shared/payment-method-logo';
import { CheckoutCreateSubscriptionRequest } from '../models/checkout-create-subscription';
import { parseQuantity } from '../models/checkout-quantity';
import { CheckoutPreviewClient } from './checkout-preview-client';
import { CheckoutPreviewRequest } from './checkout-preview-model';

@Component({
  selector: 'app-checkout-review',
  templateUrl: './checkout-review.html',
  styleUrl: './checkout-review.scss',
  imports: [
    AsyncButton,
    CurrencyPipe,
    MatCard,
    MatCardActions,
    MatCardContent,
    MatCardHeader,
    MatCardTitle,
    MatDivider,
    MatProgressBar,
    LoadingFailed,
  ],
})
export class CheckoutReview {
  private readonly client = inject(CheckoutPreviewClient);
  private readonly route = inject(ActivatedRoute);
  private readonly log = inject(Log);

  readonly submitting = input(false);
  readonly placeOrder = input.required<(request: CheckoutCreateSubscriptionRequest) => Promise<boolean>>();

  private readonly queryParamMap = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });

  readonly request = computed<CheckoutPreviewRequest | undefined>(
    () => {
      const productID = this.queryParamMap().get('productID');
      const quantity = parseQuantity(this.queryParamMap().get('quantity'));
      return productID && quantity !== null ? { productID, quantity } : undefined;
    },
    { equal: (a, b) => a?.productID === b?.productID && a?.quantity === b?.quantity },
  );

  readonly preview = rxResource({
    params: () => this.request(),
    stream: ({ params }) => this.client.getCheckoutPreview(params),
  });

  readonly order = computed(() => (this.preview.hasValue() ? this.preview.value() : undefined));
  readonly totalStorage = computed(() => {
    const order = this.order();
    return order ? order.storagePerUnit * order.quantity : 0;
  });
  readonly hasPaymentMethod = computed(() => this.order()?.paymentMethod.has_valid_payment_method === true);
  readonly canOrder = computed(() => this.hasPaymentMethod() && this.order() !== undefined);
  readonly paymentMethodLogo = computed(() => {
    const order = this.order();
    return order && this.hasPaymentMethod() ? getPaymentMethodLogo(order.paymentMethod) : null;
  });
  readonly paymentMethodSummary = computed(() => {
    const order = this.order();
    if (!order || !this.hasPaymentMethod()) {
      return 'No valid payment method';
    }
    return formatPaymentMethodDisplay(order.paymentMethod) ?? 'Saved payment method';
  });

  constructor() {
    effect(() => {
      if (!this.request()) {
        this.log.error('Invalid productID or quantity in the query params.');
      }
      const error = this.preview.error();
      if (error) {
        this.log.error(`getCheckoutPreview failed: ${error}`);
      }
    });
  }

  readonly submitOrder = async (): Promise<void> => {
    const order = this.order();
    if (!order || !this.canOrder() || this.submitting()) {
      this.log.error('The order cannot be placed in the current state.');
      throw new Error('The order cannot be placed in the current state.');
    }
    const allocationPlan = this.queryParamMap().get('allocationPlan');
    const checkoutID = this.queryParamMap().get('checkoutID') ?? crypto.randomUUID();
    const placed = await this.placeOrder()({
      productID: order.productID,
      quantity: order.quantity,
      checkoutID,
      ...(allocationPlan ? { allocationPlan } : {}),
    });
    if (!placed) {
      throw new Error('The checkout order was not completed.');
    }
  };
}
