import { CurrencyPipe } from '@angular/common';
import { Component, ChangeDetectionStrategy, computed, effect, inject, OnInit, output, resource, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatCard, MatCardActions, MatCardContent, MatCardHeader, MatCardTitle } from '@angular/material/card';
import { MatDivider } from '@angular/material/divider';
import { MatIcon } from '@angular/material/icon';
import { MatList, MatListItem, MatListItemLine, MatListItemMeta, MatListItemTitle } from '@angular/material/list';
import { MatProgressBar } from '@angular/material/progress-bar';
import { ActivatedRoute } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { CheckoutCreateSubscriptionRequest } from '../models/checkout-create-subscription';
import { PaymentMethodOverviewClient } from '../../../dashboard-page/payment-method-overview/payment-method-overview-client';
import { PaymentMethodOverviewReply } from '../../../dashboard-page/payment-method-overview/payment-method-overview-model';
import { LoadingFailed } from 'src/app/shared/loading-failed/loading-failed';
import { Log } from 'src/app/core/logging/log';
import { ServiceStatus } from 'src/app/shared/client-status';
import { CheckoutProductClient } from './checkout-product-client';
import { CheckoutProductRequest } from './checkout-product-model';
import { formatPaymentMethodDisplay } from 'src/app/shared/payment-method-display';
import { getPaymentMethodLogo } from 'src/app/shared/payment-method-logo';

@Component({
  selector: 'app-checkout-review',
  templateUrl: './checkout-review.html',
  styleUrl: './checkout-review.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    MatButton,
    MatCard,
    MatCardHeader,
    MatCardTitle,
    MatCardContent,
    MatCardActions,
    MatDivider,
    MatIcon,
    MatList,
    MatListItem,
    MatListItemLine,
    MatListItemMeta,
    MatListItemTitle,
    MatProgressBar,
    LoadingFailed,
  ],
})
export class CheckoutReview implements OnInit {
  private readonly checkoutProductClient = inject(CheckoutProductClient);
  private readonly paymentMethodClient = inject(PaymentMethodOverviewClient);
  private readonly route = inject(ActivatedRoute);
  private readonly log = inject(Log);

  readonly ServiceStatus = ServiceStatus;
  readonly placeOrder = output<CheckoutCreateSubscriptionRequest>();
  readonly paymentMethod = signal<PaymentMethodOverviewReply | null>(null);
  readonly paymentStatus = signal<ServiceStatus>(ServiceStatus.Initializing);

  private readonly queryParamMap = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });

  private readonly productID = computed(() => this.queryParamMap().get('productID') ?? undefined);
  private readonly productResource = resource({
    params: (): CheckoutProductRequest | undefined => {
      const productID = this.productID();
      return productID ? { productID } : undefined;
    },
    loader: async ({ params }) => firstValueFrom(this.checkoutProductClient.getCheckoutProduct(params)),
  });

  readonly product = this.productResource.value;
  readonly productStatus = computed<ServiceStatus>(() => {
    if (!this.productID()) {
      return ServiceStatus.Error;
    }

    switch (this.productResource.status()) {
      case 'loading':
      case 'reloading':
        return ServiceStatus.Loading;
      case 'resolved':
      case 'local':
        return ServiceStatus.Success;
      case 'error':
        return ServiceStatus.Error;
      default:
        return ServiceStatus.Initializing;
    }
  });

  readonly serviceStatus = computed<ServiceStatus>(() => {
    if (this.productStatus() === ServiceStatus.Error || this.paymentStatus() === ServiceStatus.Error) {
      return ServiceStatus.Error;
    }
    if (this.productStatus() === ServiceStatus.Success && this.paymentStatus() === ServiceStatus.Success) {
      return ServiceStatus.Success;
    }
    return ServiceStatus.Loading;
  });

  readonly quantity = computed(() => {
    const raw = this.queryParamMap().get('quantity');
    const quantity = raw === null ? 1 : Number(raw);
    return Number.isInteger(quantity) && quantity >= 1 && quantity <= 999 ? quantity : 1;
  });
  readonly storageAmount = computed(() => (this.product()?.storageAmount ?? 0) * this.quantity());
  readonly trialDays = computed(() => Math.max(this.product()?.trialDays ?? 0, 0));
  readonly isTrialIncluded = computed(() =>
    this.hasPaymentMethod() && this.quantity() === 1 && this.trialDays() > 0
  );
  readonly monthlyTotal = computed(() => {
    const pricePerMonth = this.product()?.pricePerMonth ?? 0;
    return pricePerMonth > 0 ? (pricePerMonth / 100) * this.quantity() : 0;
  });
  readonly hasPaymentMethod = computed(() =>
    this.product()?.has_valid_payment_method === true
      && this.paymentMethod()?.has_valid_payment_method === true
  );
  readonly trialStatus = computed(() => {
    if (!this.hasPaymentMethod()) {
      return {
        title: 'Payment method required',
        message: "Add a valid payment method to confirm trial eligibility and today's charge.",
      };
    }

    if (this.isTrialIncluded()) {
      return {
        title: `${this.trialDays()}-day free trial included`,
        message: 'No charge today. Your first payment is due after the trial.',
      };
    }

    return {
      title: 'No free trial for this order',
      message: this.quantity() > 1 && this.trialDays() > 0
        ? 'A free trial is available only when ordering one unit. Your subscription starts today.'
        : 'Your subscription starts today.',
    };
  });
  readonly amountDueToday = computed(() => {
    if (!this.hasPaymentMethod()) {
      return null;
    }

    return this.isTrialIncluded() ? 0 : this.monthlyTotal();
  });
  readonly paymentMethodLogo = computed(() => getPaymentMethodLogo(this.paymentMethod()));
  readonly paymentMethodSummary = computed(() => {
    const paymentMethod = this.paymentMethod();
    if (!paymentMethod || !this.hasPaymentMethod()) {
      return 'No valid payment method';
    }

    return formatPaymentMethodDisplay(paymentMethod) ?? 'Saved payment method';
  });

  constructor() {
    effect(() => {
      if (!this.productID()) {
        this.log.error('Could not determine productID from the query params.');
      }
      const error = this.productResource.error();
      if (error) {
        this.log.error(`getCheckoutProduct failed: ${error}`);
      }
    });
  }

  ngOnInit(): void {
    this.paymentStatus.set(ServiceStatus.Loading);
    this.paymentMethodClient.getPaymentMethodOverview().subscribe({
      next: (paymentMethod) => {
        this.paymentMethod.set(paymentMethod);
        this.paymentStatus.set(ServiceStatus.Success);
      },
      error: (error) => {
        this.paymentStatus.set(ServiceStatus.Error);
        this.log.error(`getPaymentMethodOverview failed: ${error}`);
      },
    });
  }

  submitOrder(): void {
    const productID = this.product()?.productID;
    if (!productID) {
      this.log.error('Cannot place an order without a loaded product.');
      return;
    }
    if (!this.hasPaymentMethod()) {
      this.log.error('Cannot place an order without a valid payment method.');
      return;
    }

    this.placeOrder.emit({ productID, quantity: this.quantity() });
  }
}
