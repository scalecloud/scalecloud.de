import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Log } from 'src/app/core/logging/log';
import { LoadingFailed } from 'src/app/shared/loading-failed/loading-failed';
import { CheckoutPreviewClient } from './checkout-preview-client';
import { CheckoutPreviewReply } from './checkout-preview-model';
import { CheckoutReview } from './checkout-review';

@Component({ selector: 'app-loading-failed', template: '<p>Unable to load order details.</p>' })
class MockLoadingFailed {}

const trialOrder: CheckoutPreviewReply = {
  productID: 'prod_123',
  productName: 'OpenCloud',
  quantity: 1,
  storagePerUnit: 100,
  storageUnit: 'GB',
  currency: 'EUR',
  interval: 'month',
  intervalCount: 1,
  dueToday: 0,
  recurringTotal: 800,
  recurringTax: 128,
  trialDays: 30,
  trialUnavailableReason: '',
  paymentMethod: {
    has_valid_payment_method: true,
    type: 'card',
    card: { brand: 'visa', last4: '4242', exp_month: 12, exp_year: 2030 },
    sepa_debit: { country: 'DE', last4: '1234' },
    paypal: { email: 'test@example.com' },
  },
};

const paidOrder: CheckoutPreviewReply = {
  ...trialOrder,
  quantity: 2,
  dueToday: 1600,
  recurringTotal: 1600,
  trialDays: 0,
  trialUnavailableReason: 'quantity',
};

describe('CheckoutReview', () => {
  let fixture: ComponentFixture<CheckoutReview>;
  const client = { getCheckoutPreview: vi.fn() };

  async function create(
    params: Record<string, string>,
    reply: CheckoutPreviewReply = trialOrder,
    fails = false,
  ): Promise<HTMLElement> {
    client.getCheckoutPreview.mockReturnValue(
      fails ? throwError(() => new Error('preview unavailable')) : of(reply),
    );
    await TestBed.configureTestingModule({
      imports: [CheckoutReview],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: convertToParamMap(params) },
            queryParamMap: of(convertToParamMap(params)),
          },
        },
        { provide: CheckoutPreviewClient, useValue: client },
        { provide: Log, useValue: { error: vi.fn() } },
      ],
    })
      .overrideComponent(CheckoutReview, {
        remove: { imports: [LoadingFailed] },
        add: { imports: [MockLoadingFailed] },
      })
      .compileComponents();
    fixture = TestBed.createComponent(CheckoutReview);
    fixture.componentRef.setInput('placeOrder', vi.fn().mockResolvedValue(true));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const text = (element: HTMLElement) => (element.textContent ?? '').replace(/\s+/g, ' ');
  const button = (element: HTMLElement) => element.querySelector<HTMLButtonElement>('button')!;
  const buttonLabel = (element: HTMLElement) => button(element).querySelector('[aria-live="polite"]')?.textContent?.trim();

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.resetTestingModule();
  });

  it('displays the server preview, including its trial, taxes, and payment method', async () => {
    const element = await create({ productID: 'prod_123', quantity: '1' });

    for (const expected of [
      'Review your order',
      '1 × 100 GB each',
      'Total storage: 100 GB',
      '30-day free trial included',
      'Due today€0.00',
      'After 30-day trial',
      '€8.00',
      'Includes VAT per month€1.28',
      '**** **** **** 4242 - 12/2030',
      'Renews every month until cancelled',
    ]) {
      expect(text(element)).toContain(expected);
    }
    expect(element.querySelector('.payment-logo')?.getAttribute('src')).toBe('img/logo/payment/visa_logo.png');
    expect(buttonLabel(element)).toBe('Order with obligation to pay');
    expect(button(element).querySelector('mat-icon')?.textContent?.trim()).toBe('shopping_cart');
  });

  it('uses the server total when the order has no trial', async () => {
    const element = await create({ productID: 'prod_123', quantity: '2' }, paidOrder);
    expect(text(element)).toContain('No free trial for this order');
    expect(text(element)).toContain('A free trial is available only when ordering one unit');
    expect(text(element)).toContain('€16.00');
    expect(text(element)).toContain('Renews every month');
  });

  it('submits the server-confirmed quantity and allocation plan', async () => {
    const element = await create(
      { productID: 'prod_123', quantity: '2', allocationPlan: 'o1,u1' },
      paidOrder,
    );
    const placeOrder = vi.fn().mockResolvedValue(true);
    fixture.componentRef.setInput('placeOrder', placeOrder);
    button(element).click();
    await fixture.whenStable();
    expect(placeOrder).toHaveBeenCalledWith({
      productID: 'prod_123',
      quantity: 2,
      checkoutID: expect.stringMatching(/^[0-9a-f-]{36}$/i),
      allocationPlan: 'o1,u1',
    });
  });

  it('disables ordering when a valid payment method is missing', async () => {
    const withoutPayment = await create(
      { productID: 'prod_123', quantity: '1' },
      {
        ...trialOrder,
        paymentMethod: { ...trialOrder.paymentMethod, has_valid_payment_method: false },
      },
    );
    expect(button(withoutPayment).disabled).toBe(true);
  });

  it('allows another subscription when one already exists', async () => {
    const element = await create({ productID: 'prod_123', quantity: '1' });
    expect(button(element).disabled).toBe(false);
    expect(text(element)).not.toContain('You already have this subscription');
  });

  it.each(['0', '1000', 'abc', '1.5'])('rejects invalid quantity %s instead of requesting a preview', async (quantity) => {
    const element = await create({ productID: 'prod_123', quantity });
    expect(client.getCheckoutPreview).not.toHaveBeenCalled();
    expect(text(element)).toContain('Unable to load order details');
  });

  it('shows an error state when the preview request fails', async () => {
    const element = await create({ productID: 'prod_123', quantity: '1' }, trialOrder, true);
    expect(text(element)).toContain('Unable to load order details');
    expect(element.querySelector('button')).toBeNull();
  });
});
