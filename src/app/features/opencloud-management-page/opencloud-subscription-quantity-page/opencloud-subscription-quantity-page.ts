import { CurrencyPipe, DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatStepperModule } from '@angular/material/stepper';
import { loadStripe, Stripe } from '@stripe/stripe-js';
import { EMPTY, Subject, catchError, debounceTime, firstValueFrom, switchMap, tap } from 'rxjs';
import { StripeKey } from 'src/app/core/stripe/stripe-key';
import { AsyncButton } from 'src/app/shared/async-button/async-button';
import { Log } from 'src/app/core/logging/log';
import { SnackBar } from 'src/app/core/snackbar/snack-bar';
import { OpenCloudManagementClient } from '../opencloud-management-client';
import { OpenCloudOverviewReply, OpenCloudSubscriptionQuantityPreview } from '../opencloud-management-model';

interface QuantityChangeCompletion {
  quantity: number;
  processing: boolean;
}

interface QuantityPreviewRequest {
  id: number;
  quantity: number;
}

@Component({
  selector: 'app-opencloud-subscription-quantity-page',
  templateUrl: './opencloud-subscription-quantity-page.html',
  styleUrl: './opencloud-subscription-quantity-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    DatePipe,
    DecimalPipe,
    NgTemplateOutlet,
    MatButton,
    MatIcon,
    MatInput,
    MatProgressBar,
    MatStepperModule,
    AsyncButton,
  ],
})
export class OpenCloudSubscriptionQuantityPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly client = inject(OpenCloudManagementClient);
  private readonly stripeKey = inject(StripeKey);
  private readonly log = inject(Log);
  private readonly snackBar = inject(SnackBar);

  readonly subscriptionID = signal('');
  readonly isReviewStep = signal(false);
  readonly currentQuantity = signal(0);
  readonly storageAmount = signal(0);
  readonly storageUnit = signal('');
  readonly minimumQuantity = signal(1);
  readonly quantityInput = signal('');
  readonly quantity = computed(() => Number(this.quantityInput()));
  readonly quantityDelta = computed(() => this.quantity() - this.currentQuantity());
  readonly storageDelta = computed(() => this.quantityDelta() * this.storageAmount());
  readonly selectionPricePreview = signal<OpenCloudSubscriptionQuantityPreview | null>(null);
  readonly selectionPriceLoading = signal(false);
  readonly selectionPriceError = signal('');
  readonly validQuantity = computed(() => {
    const value = this.quantity();
    return Number.isInteger(value) && value >= 1 && value <= 999;
  });
  readonly canPreview = computed(() =>
    this.statusVerified() && this.validQuantity() && this.quantity() >= this.minimumQuantity() && this.quantity() !== this.currentQuantity(),
  );
  readonly preview = signal<OpenCloudSubscriptionQuantityPreview | null>(null);
  readonly stage = signal<'edit' | 'review' | 'pending'>('edit');
  readonly ready = signal(false);
  readonly statusVerified = signal(false);
  readonly previewing = signal(false);
  readonly errorMessage = signal('');
  readonly pendingQuantity = signal<number | null>(null);
  readonly pendingClientSecret = signal('');
  readonly completion = signal<QuantityChangeCompletion | null>(null);
  readonly intervalLabel = computed(() => {
    const quote = this.preview() ?? this.selectionPricePreview();
    if (!quote) return '';
    const unit = quote.interval === 'year' ? 'year' : 'month';
    return quote.intervalCount === 1 ? `per ${unit}` : `every ${quote.intervalCount} ${unit}s`;
  });

  private stripe: Stripe | null = null;
  private readonly selectionPriceRequests = new Subject<QuantityPreviewRequest>();
  private nextSelectionPriceRequestID = 0;

  constructor() {
    this.selectionPriceRequests.pipe(
      debounceTime(350),
      switchMap(({ id, quantity }) => this.client.previewSubscriptionQuantity({
        subscriptionID: this.subscriptionID(),
        quantity,
      }).pipe(
        tap((quote) => {
          if (id !== this.nextSelectionPriceRequestID) return;
          this.selectionPricePreview.set(quote);
          this.selectionPriceLoading.set(false);
        }),
        catchError((error: unknown) => {
          if (id === this.nextSelectionPriceRequestID) {
            this.log.error('OpenCloud quantity price preview failed', error);
            this.selectionPriceError.set(this.userError(error, 'Could not load the updated price. Please try again.'));
            this.selectionPriceLoading.set(false);
          }
          return EMPTY;
        }),
      )),
      takeUntilDestroyed(),
    ).subscribe();
  }

  ngOnInit(): void {
    void this.loadQuantityStatus();
  }

  setQuantity(event: Event): void {
    this.setQuantityValue((event.target as HTMLInputElement).value);
  }

  adjustQuantity(delta: number): void {
    const quantity = Math.min(999, Math.max(this.minimumQuantity(), this.quantity() + delta));
    this.setQuantityValue(String(quantity));
  }

  private setQuantityValue(value: string): void {
    this.quantityInput.set(value);
    this.requestSelectionPricePreview(Number(value));
    this.preview.set(null);
    this.stage.set('edit');
    this.errorMessage.set('');
  }

  private requestSelectionPricePreview(quantity: number): void {
    const id = ++this.nextSelectionPriceRequestID;
    this.selectionPricePreview.set(null);
    this.selectionPriceError.set('');
    if (!Number.isInteger(quantity) || quantity < this.minimumQuantity() || quantity > 999) {
      this.selectionPriceLoading.set(false);
      return;
    }
    this.selectionPriceLoading.set(true);
    this.selectionPriceRequests.next({ id, quantity });
  }

  async continueToReview(): Promise<void> {
    if (!this.canPreview() || this.previewing()) return;
    this.previewing.set(true);
    this.errorMessage.set('');
    try {
      const navigated = await this.router.navigate(
        ['/dashboard/opencloud', this.subscriptionID(), 'storage', 'review'],
        { queryParams: { quantity: this.quantity() } },
      );
      if (!navigated) throw new Error('Navigation to storage review was cancelled.');
    } catch (error: unknown) {
      this.log.error('OpenCloud quantity review navigation failed', error);
      this.errorMessage.set(this.userError(error, 'Could not open the price review. Please try again.'));
    } finally {
      this.previewing.set(false);
    }
  }

  backToStorage(): void {
    void this.returnToStorage();
  }

  backToQuantity(): void {
    void this.navigateToQuantity();
  }

  onStepChange(selectedIndex: number): void {
    if (selectedIndex === 0 && this.isReviewStep()) {
      this.backToQuantity();
    }
  }

  readonly submitChange = async (): Promise<void> => {
    this.errorMessage.set('');
    try {
      const pendingSecret = this.pendingClientSecret();
      if (pendingSecret) {
        const target = this.pendingQuantity();
        if (target === null) throw new Error('Pending storage change is missing its quantity.');
        await this.confirmPendingPayment(pendingSecret, target);
        return;
      }

      const quote = this.preview();
      if (!quote || quote.quantity !== this.quantity()) {
        throw new Error('Review the storage change before confirming it.');
      }
      const reply = await firstValueFrom(this.client.updateSubscriptionQuantity({
        subscriptionID: this.subscriptionID(),
        quantity: quote.quantity,
        prorationDate: quote.quantity > quote.currentQuantity ? quote.prorationDate : undefined,
      }));
      if (reply.applied) {
        this.complete({ quantity: reply.currentQuantity, processing: false });
        return;
      }
      if (!reply.requiresPaymentConfirmation || !reply.clientSecret) {
        throw new Error('Stripe did not confirm the requested storage change.');
      }
      this.pendingQuantity.set(reply.pendingQuantity ?? quote.quantity);
      this.pendingClientSecret.set(reply.clientSecret);
      this.stage.set('pending');
      await this.confirmPendingPayment(reply.clientSecret, reply.pendingQuantity ?? quote.quantity);
    } catch (error: unknown) {
      this.errorMessage.set(this.userError(error, 'Could not change total storage. Please try again.'));
      throw error;
    }
  };

  private async loadQuantityStatus(): Promise<void> {
    this.ready.set(false);
    this.errorMessage.set('');
    const reviewStep = this.route.snapshot.data['quantityStep'] === 'review';
    this.isReviewStep.set(reviewStep);
    const subscriptionID = this.route.snapshot.paramMap.get('subscriptionID');
    if (!subscriptionID) {
      this.errorMessage.set('Subscription details are unavailable. Please return to storage allocation.');
      this.ready.set(true);
      return;
    }
    this.subscriptionID.set(subscriptionID);

    try {
      const status = await firstValueFrom(this.client.getSubscriptionQuantityStatus({ subscriptionID }));
      this.currentQuantity.set(status.currentQuantity);
      this.minimumQuantity.set(status.minimumQuantity);
      this.statusVerified.set(true);
      if (status.pending) {
        this.pendingQuantity.set(status.pendingQuantity ?? null);
        this.pendingClientSecret.set(status.clientSecret ?? '');
        this.stage.set('pending');
        if (!status.clientSecret || !status.pendingQuantity) {
          this.errorMessage.set('A storage change is awaiting payment, but Stripe did not return a confirmation secret. Please contact support.');
        }
        if (!reviewStep) {
          this.isReviewStep.set(true);
          await this.router.navigate(['/dashboard/opencloud', subscriptionID, 'storage', 'review']);
        }
        return;
      }

      if (reviewStep) {
        const quantityValue = this.route.snapshot.queryParamMap.get('quantity');
        const quantity = quantityValue === null ? Number.NaN : Number(quantityValue);
        if (!Number.isInteger(quantity) || quantity < status.minimumQuantity || quantity > 999 || quantity === status.currentQuantity) {
          this.errorMessage.set('Choose a different total storage amount to review.');
          return;
        }
        this.quantityInput.set(String(quantity));
        const quote = await firstValueFrom(this.client.previewSubscriptionQuantity({ subscriptionID, quantity }));
        this.minimumQuantity.set(quote.minimumQuantity);
        this.preview.set(quote);
        this.stage.set('review');
        return;
      }

      const overview = await firstValueFrom(this.client.getOverview({ subscriptionID }));
      this.setOverview(overview, status.currentQuantity);
      const requestedQuantity = this.route.snapshot.queryParamMap.get('quantity');
      if (requestedQuantity !== null) {
        const quantity = Number(requestedQuantity);
        if (Number.isInteger(quantity) && quantity >= 1 && quantity <= 999) {
          this.quantityInput.set(String(quantity));
        }
      }
      this.requestSelectionPricePreview(this.quantity());
    } catch (error: unknown) {
      this.log.error('OpenCloud quantity status could not be loaded', error);
      this.errorMessage.set(this.userError(error, 'Could not load storage details. Please try again.'));
    } finally {
      this.ready.set(true);
    }
  }

  private setOverview(overview: OpenCloudOverviewReply, currentQuantity: number): void {
    this.currentQuantity.set(currentQuantity);
    this.storageAmount.set(overview.storageAmount);
    this.storageUnit.set(overview.storageUnit);
    this.quantityInput.set(String(currentQuantity));
  }

  private async confirmPendingPayment(clientSecret: string, quantity: number): Promise<void> {
    const stripe = await this.getStripe();
    const result = await stripe.confirmPayment({
      clientSecret,
      confirmParams: { return_url: window.location.href },
      redirect: 'if_required',
    });
    if (result.error) {
      throw new Error(result.error.message ?? 'Payment confirmation failed.');
    }
    const paymentStatus = result.paymentIntent?.status;
    if (paymentStatus === 'processing') {
      this.complete({ quantity, processing: true });
      return;
    }
    if (paymentStatus !== 'succeeded') {
      throw new Error(`Payment was not completed${paymentStatus ? ` (${paymentStatus})` : ''}.`);
    }

    const status = await this.waitForQuantityUpdate(quantity);
    this.pendingClientSecret.set('');
    this.complete({ quantity, processing: !status });
  }

  private async waitForQuantityUpdate(quantity: number): Promise<boolean> {
    for (let attempt = 0; attempt < 5; attempt++) {
      const status = await firstValueFrom(this.client.getSubscriptionQuantityStatus({
        subscriptionID: this.subscriptionID(),
      }));
      if (!status.pending && status.currentQuantity === quantity) return true;
      if (attempt < 4) await new Promise((resolve) => setTimeout(resolve, 300));
    }
    return false;
  }

  private async getStripe(): Promise<Stripe> {
    if (this.stripe) return this.stripe;
    const publicKey = this.stripeKey.getPublicKey();
    if (!publicKey) throw new Error('Stripe is unavailable. Please try again later.');
    const stripe = await loadStripe(publicKey);
    if (!stripe) throw new Error('Stripe could not be loaded. Please try again later.');
    this.stripe = stripe;
    return stripe;
  }

  private complete(result: QuantityChangeCompletion): void {
    this.completion.set(result);
    this.errorMessage.set('');
  }

  private async returnToStorage(): Promise<void> {
    try {
      const navigated = await this.router.navigate(['/dashboard/opencloud', this.subscriptionID()]);
      if (!navigated) throw new Error('Navigation to storage allocation was cancelled.');
      if (this.completion()?.processing) {
        this.snackBar.info('Payment is processing. Storage will update when Stripe confirms the change.');
      }
    } catch (error: unknown) {
      this.log.error('OpenCloud quantity page navigation failed', error);
      this.snackBar.error('Could not return to storage allocation. Please try again.');
    }
  }

  private async navigateToQuantity(): Promise<void> {
    try {
      const navigated = await this.router.navigate(
        ['/dashboard/opencloud', this.subscriptionID(), 'storage'],
        { queryParams: { quantity: this.quantity() } },
      );
      if (!navigated) throw new Error('Navigation to storage quantity was cancelled.');
    } catch (error: unknown) {
      this.log.error('OpenCloud quantity edit navigation failed', error);
      this.snackBar.error('Could not return to the storage amount. Please try again.');
    }
  }

  private userError(error: unknown, fallback: string): string {
    if (error instanceof HttpErrorResponse) {
      const body: unknown = error.error;
      if (body && typeof body === 'object' && 'error' in body && typeof body.error === 'string') {
        return body.error;
      }
    }
    return error instanceof Error && error.message ? error.message : fallback;
  }
}
