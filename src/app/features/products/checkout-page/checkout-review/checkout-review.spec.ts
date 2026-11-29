import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { Log } from 'src/app/core/logging/log';
import { LoadingFailed } from 'src/app/shared/loading-failed/loading-failed';
import { PaymentMethodOverviewClient } from '../../../dashboard-page/payment-method-overview/payment-method-overview-client';
import { PaymentMethodOverviewReply } from '../../../dashboard-page/payment-method-overview/payment-method-overview-model';
import { CheckoutProductClient } from './checkout-product-client';
import { CheckoutProductReply } from './checkout-product-model';
import { CheckoutReview } from './checkout-review';

@Component({ selector: 'app-loading-failed', template: '<p>Unable to load order details.</p>' })
class MockLoadingFailed {}

const productReply: CheckoutProductReply = {
  productID: 'prod_123',
  name: 'OpenCloud',
  storageAmount: 100,
  storageUnit: 'GB',
  trialDays: 30,
  pricePerMonth: 800,
  currency: 'EUR',
  has_valid_payment_method: true,
};

const paymentMethodReply: PaymentMethodOverviewReply = {
  has_valid_payment_method: true,
  type: 'card',
  card: { brand: 'visa', last4: '4242', exp_month: 12, exp_year: 2026 },
  sepa_debit: { country: 'DE', last4: '1234' },
  paypal: { email: 'test@example.com' },
};

describe('CheckoutReview', () => {
  let fixture: ComponentFixture<CheckoutReview>;
  let component: CheckoutReview;

  const checkoutProductClient = { getCheckoutProduct: vi.fn() };
  const paymentMethodClient = { getPaymentMethodOverview: vi.fn() };
  const log = { error: vi.fn() };

  async function setup(options: {
    quantity?: string;
    product?: CheckoutProductReply;
    paymentMethod?: PaymentMethodOverviewReply;
  } = {}): Promise<void> {
    const { quantity = '1', product = productReply, paymentMethod = paymentMethodReply } = options;
    checkoutProductClient.getCheckoutProduct.mockReturnValue(of(product));
    paymentMethodClient.getPaymentMethodOverview.mockReturnValue(of(paymentMethod));

    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [CheckoutReview],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: convertToParamMap({ productID: product.productID, quantity }) },
            queryParamMap: of(convertToParamMap({ productID: product.productID, quantity })),
          },
        },
        { provide: CheckoutProductClient, useValue: checkoutProductClient },
        { provide: PaymentMethodOverviewClient, useValue: paymentMethodClient },
        { provide: Log, useValue: log },
      ],
    })
      .overrideComponent(CheckoutReview, {
        remove: { imports: [LoadingFailed] },
        add: { imports: [MockLoadingFailed] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(CheckoutReview);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows one order card with the relevant summary and no quantity row', async () => {
    await setup();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelectorAll('mat-card')).toHaveLength(1);
    expect(element.querySelectorAll('button')).toHaveLength(1);
    expect(element.textContent).toContain('OpenCloud');
    expect(element.textContent).toContain('100GB');
    expect(element.textContent).toContain('30-day free trial included');
    expect(element.textContent).toContain('Visa ending in 4242');
    expect(element.textContent).toContain('Monthly total');
    expect(element.textContent).toContain('Place order');
    expect(element.textContent).not.toContain('Quantity');
  });

  it('emits the selected product and quantity when the order is placed', async () => {
    await setup({ quantity: '2' });
    const placeOrder = vi.fn();
    component.placeOrder.subscribe(placeOrder);

    (fixture.nativeElement as HTMLElement).querySelector('button')?.click();

    expect(placeOrder).toHaveBeenCalledWith({ productID: 'prod_123', quantity: 2 });
  });

  it('does not enable order placement without a valid payment method', async () => {
    await setup({
      product: { ...productReply, has_valid_payment_method: false },
      paymentMethod: { ...paymentMethodReply, has_valid_payment_method: false },
    });

    const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button');
    expect(button?.disabled).toBe(true);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('No valid payment method');
  });
});
