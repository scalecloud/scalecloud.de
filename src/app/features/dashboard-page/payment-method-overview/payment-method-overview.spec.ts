import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, afterEach, it, expect, vi } from 'vitest';
import { PaymentMethodOverview } from './payment-method-overview';
import { PaymentMethodOverviewReply } from './payment-method-overview-model';
import { PaymentMethodOverviewClient } from './payment-method-overview-client';
import { ServiceStatus } from 'src/app/shared/client-status';
import { NEVER, of, throwError } from 'rxjs';
import { Log } from 'src/app/core/logging/log';
import { ReturnUrl } from 'src/app/core/redirect/return-url';

const mockReply: PaymentMethodOverviewReply = {
  has_valid_payment_method: true,
  type: 'card',
  card: { brand: 'visa', last4: '4242', exp_month: 12, exp_year: 2026 },
  sepa_debit: { country: 'DE', last4: '1234' },
  paypal: { email: 'test@example.com' },
};

const paymentMethodServiceMock = {
  getPaymentMethodOverview: vi.fn(),
};

const logMock = {
  error: vi.fn(),
};

const returnUrlMock = {
  openUrlAddReturnUrl: vi.fn(),
};

/**
 * Fully resets the testing module and the mocks, then creates + settles a
 * fresh PaymentOverviewComponent.
 *
 * Every test calls this itself rather than sharing a fixture created in an
 * outer `beforeEach`. That's what actually prevents cross-test pollution —
 * `vi.resetAllMocks()` alone isn't enough if a stale `fixture`/`component`
 * from a previous test is still what a later test reads from.
 *
 * `servicePending: true` keeps the API request open so pre-load assertions
 * don't depend on a microtask race against the response.
 */
async function createComponent(
  options: {
    reply?: PaymentMethodOverviewReply;
    serviceError?: boolean;
    servicePending?: boolean;
  } = {}
): Promise<{ fixture: ComponentFixture<PaymentMethodOverview>; component: PaymentMethodOverview }> {
  const { reply = mockReply, serviceError = false, servicePending = false } = options;

  vi.resetAllMocks();

  paymentMethodServiceMock.getPaymentMethodOverview.mockReturnValue(
    servicePending ? NEVER : serviceError ? throwError(() => new Error('API error')) : of(reply)
  );

  TestBed.resetTestingModule();
  await TestBed.configureTestingModule({
    imports: [PaymentMethodOverview],
    providers: [
      { provide: PaymentMethodOverviewClient, useValue: paymentMethodServiceMock },
      { provide: Log, useValue: logMock },
      { provide: ReturnUrl, useValue: returnUrlMock },
    ],
  }).compileComponents();

  const fixture = TestBed.createComponent(PaymentMethodOverview);
  const component = fixture.componentInstance;
  fixture.detectChanges();

  return { fixture, component };
}

describe('PaymentOverviewComponent', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should create', async () => {
    const { component } = await createComponent();
    expect(component).toBeTruthy();
  });

  it('should reach Success status after loading', async () => {
    const { fixture, component } = await createComponent();
    await fixture.whenStable();
    expect(component.serviceStatus()).toBe(ServiceStatus.Success);
  });

  it('should populate reply after loading', async () => {
    const { fixture, component } = await createComponent();
    await fixture.whenStable();
    expect(component.reply()).toEqual(mockReply);
  });

  describe('computed: payment type flags', () => {
    it('should detect credit card type', async () => {
      const { fixture, component } = await createComponent();
      await fixture.whenStable();

      expect(component.isCreditCard()).toBe(true);
      expect(component.isSEPA()).toBe(false);
      expect(component.isPayPal()).toBe(false);
    });

    it('should detect SEPA type', async () => {
      const { fixture, component } = await createComponent({ reply: { ...mockReply, type: 'sepa_debit' } });
      await fixture.whenStable();

      expect(component.isSEPA()).toBe(true);
      expect(component.isCreditCard()).toBe(false);
    });

    it('should detect PayPal type', async () => {
      const { fixture, component } = await createComponent({ reply: { ...mockReply, type: 'paypal' } });
      await fixture.whenStable();

      expect(component.isPayPal()).toBe(true);
      expect(component.isCreditCard()).toBe(false);
    });
  });

  describe('computed: paymentMethodDisplay', () => {
    it('should format card display correctly', async () => {
      const { fixture, component } = await createComponent();
      await fixture.whenStable();
      expect(component.paymentMethodDisplay()).toBe('**** **** **** 4242 - 12/2026');
    });

    it('should format SEPA debit display correctly', async () => {
      const { fixture, component } = await createComponent({ reply: { ...mockReply, type: 'sepa_debit' } });
      await fixture.whenStable();
      expect(component.paymentMethodDisplay()).toBe('DE** **** **** **** **12 34');
    });

    it('should return PayPal email as display', async () => {
      const { fixture, component } = await createComponent({ reply: { ...mockReply, type: 'paypal' } });
      await fixture.whenStable();
      expect(component.paymentMethodDisplay()).toBe('test@example.com');
    });
  });

  describe('computed: card brand flags', () => {
    it('should detect visa', async () => {
      const { fixture, component } = await createComponent();
      await fixture.whenStable();
      expect(component.isVisa()).toBe(true);
    });

    it('should detect amex', async () => {
      const { fixture, component } = await createComponent({
        reply: { ...mockReply, card: { ...mockReply.card, brand: 'amex' } },
      });
      await fixture.whenStable();
      expect(component.isAmericanExpress()).toBe(true);
      expect(component.isVisa()).toBe(false);
    });
  });

  describe('computed: cardBrand', () => {
    it('should capitalize the brand name', async () => {
      const { fixture, component } = await createComponent();
      await fixture.whenStable();
      expect(component.cardBrand()).toBe('Visa');
    });
  });

  describe('computed: hasPaymentMethod', () => {
    it('should return true when has_valid_payment_method is true', async () => {
      const { fixture, component } = await createComponent();
      await fixture.whenStable();
      expect(component.hasPaymentMethod()).toBe(true);
    });

    it('should return false when reply is null', async () => {
      const { component } = await createComponent({ servicePending: true });
      // The API request has not replied, so reply() remains null.
      expect(component.reply()).toBeNull();
      expect(component.hasPaymentMethod()).toBe(false);
    });
  });

  it('should set Error status when service fails', async () => {
    const { fixture, component } = await createComponent({ serviceError: true });
    await fixture.whenStable();
    expect(component.serviceStatus()).toBe(ServiceStatus.Error);
  });

  it('should call returnUrl when openUrlChangePaymentMethod is called', async () => {
    const { component } = await createComponent();
    component.openUrlChangePaymentMethod();
    expect(returnUrlMock.openUrlAddReturnUrl).toHaveBeenCalledWith('/dashboard/change-payment');
  });

  it('shows the payment method card and change action outside checkout mode', async () => {
    const { fixture } = await createComponent();
    await fixture.whenStable();
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('mat-card')).not.toBeNull();
    expect(element.querySelector('mat-card-actions button')?.textContent).toContain('Change payment method');
    expect(element.textContent).toContain('**** **** **** 4242');
  });

  it('offers a checkout continuation in checkout mode', async () => {
    const { fixture, component } = await createComponent();
    const continueToReview = vi.fn();
    component.continueToReview.subscribe(continueToReview);
    fixture.componentRef.setInput('checkoutMode', true);
    await fixture.whenStable();
    fixture.detectChanges();

    const button = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('mat-card-actions button:last-child');
    expect((fixture.nativeElement as HTMLElement).querySelector('mat-card')?.classList)
      .toContain('sc-card--full-width');
    expect(button?.classList).toContain('continue-to-review');
    expect(button?.textContent).toContain('Continue to review');
    button?.click();
    expect(continueToReview).toHaveBeenCalled();
  });

  it('lets the customer add a payment method before checkout can continue', async () => {
    const { fixture } = await createComponent({ reply: { ...mockReply, has_valid_payment_method: false } });
    fixture.componentRef.setInput('checkoutMode', true);
    await fixture.whenStable();
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Add a payment method to continue');
    expect((fixture.nativeElement as HTMLElement).querySelector('mat-card-actions button')?.textContent).toContain('Add payment method');
  });
});