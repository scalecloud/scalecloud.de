import { Component, input, output } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { MatStepper } from '@angular/material/stepper';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Subject, of, throwError } from 'rxjs';
import { loadStripe } from '@stripe/stripe-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Auth } from 'src/app/core/auth/auth';
import { Log } from 'src/app/core/logging/log';
import { SnackBar } from 'src/app/core/snackbar/snack-bar';
import { StripeKey } from 'src/app/core/stripe/stripe-key';
import { PaymentMethodOverview } from '../../../../dashboard-page/payment-method-overview/payment-method-overview';
import { CheckoutAccountPage } from '../../checkout-account-page/checkout-account-page';
import { CheckoutReview } from '../../checkout-review/checkout-review';
import { CheckoutCreateSubscriptionRequest } from '../../models/checkout-create-subscription';
import { checkoutRoutes } from '../../checkout.routes';
import { CheckoutStepper } from './checkout-stepper';
import { CheckoutSubscriptionClient } from './checkout-subscription-client';

vi.mock('@stripe/stripe-js', () => ({ loadStripe: vi.fn() }));

@Component({ selector: 'app-checkout-account-page', template: '[account-content]' })
class MockAccount {}

@Component({ selector: 'app-payment-method-overview', template: '[payment-content]' })
class MockPayment {
  readonly checkoutMode = input(false);
  readonly continueToReview = output<void>();
}

@Component({ selector: 'app-checkout-review', template: '[review-content]' })
class MockReview {
  readonly submitting = input(false);
  readonly placeOrder = input<(request: CheckoutCreateSubscriptionRequest) => Promise<boolean>>();
}

@Component({ template: '' })
class Dummy {}

const ORDER = 'productID=prod_123&quantity=2&allocationPlan=o1%2Cu1';
const ORDER_PARAMS = { productID: 'prod_123', quantity: '2', allocationPlan: 'o1,u1' };
const CHECKOUT_ID = '123e4567-e89b-42d3-a456-426614174000';
const ORDER_WITH_CHECKOUT_ID = `${ORDER}&checkoutID=${CHECKOUT_ID}`;
const ACCOUNT = `/checkout/account?returnUrl=${encodeURIComponent(`/checkout?${ORDER}`)}`;

describe('CheckoutStepper', () => {
  const auth = { ensureAuthenticated: vi.fn() };
  const client = { createCheckoutSubscription: vi.fn() };
  const snackBar = { info: vi.fn(), error: vi.fn() };
  const stripeKey = { getPublicKey: vi.fn() };
  let harness: RouterTestingHarness;
  let router: Router;

  beforeEach(async () => {
    vi.clearAllMocks();
    auth.ensureAuthenticated.mockResolvedValue(true);
    stripeKey.getPublicKey.mockReturnValue('pk_test_123');
    vi.mocked(loadStripe).mockReset();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'checkout/status', component: Dummy },
          { path: 'opencloud', component: Dummy },
          ...checkoutRoutes,
        ]),
        { provide: Auth, useValue: auth },
        { provide: Log, useValue: { error: vi.fn() } },
        { provide: SnackBar, useValue: snackBar },
        { provide: StripeKey, useValue: stripeKey },
        { provide: CheckoutSubscriptionClient, useValue: client },
      ],
    }).overrideComponent(CheckoutStepper, {
      remove: { imports: [CheckoutAccountPage, PaymentMethodOverview, CheckoutReview] },
      add: { imports: [MockAccount, MockPayment, MockReview] },
    });
    harness = await RouterTestingHarness.create();
    router = TestBed.inject(Router);
  });

  async function settle(): Promise<void> {
    await harness.fixture.whenStable();
    harness.detectChanges();
    await harness.fixture.whenStable();
  }

  async function open(url: string): Promise<CheckoutStepper> {
    await router.navigateByUrl(url);
    await settle();
    return stepperComponent();
  }

  const stepperComponent = () =>
    harness.fixture.debugElement.query(By.directive(CheckoutStepper)).componentInstance as CheckoutStepper;
  const materialIndex = () =>
    (harness.fixture.debugElement.query(By.directive(MatStepper)).componentInstance as MatStepper).selectedIndex;
  const text = () => (harness.fixture.nativeElement as HTMLElement).textContent ?? '';

  it('keeps the Material header and content in step with the URL in both directions', async () => {
    const visits: [string, number, string][] = [
      [ACCOUNT, 1, 'account-content'],
      [`/checkout?${ORDER}&step=payment`, 2, 'payment-content'],
      [`/checkout?${ORDER}&step=review`, 3, 'review-content'],
      [`/checkout?${ORDER}&step=payment`, 2, 'payment-content'],
      [ACCOUNT, 1, 'account-content'],
    ];
    let first: CheckoutStepper | undefined;
    for (const [url, index, content] of visits) {
      const component = await open(url);
      first ??= component;
      expect(component).toBe(first);
      expect(materialIndex()).toBe(index);
      expect(text().match(/\[\w+-content\]/g)).toEqual([`[${content}]`]);
    }
  });

  it('opens directly on a later step', async () => {
    await open(`/checkout?${ORDER}&step=review`);
    expect(materialIndex()).toBe(3);
  });

  it('guards payment and review URLs', async () => {
    auth.ensureAuthenticated.mockResolvedValue(false);
    await open(`/checkout?${ORDER}&step=review`);
    expect(router.url).toContain('/checkout/account?returnUrl=');
    expect(materialIndex()).toBe(1);
  });

  it('navigates backward when an earlier header is clicked', async () => {
    await open(`/checkout?${ORDER}&step=review`);
    (harness.fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('mat-step-header')[2].click();
    await settle();
    expect(router.parseUrl(router.url).queryParams).toEqual({ ...ORDER_PARAMS, step: 'payment' });
    expect(materialIndex()).toBe(2);
  });

  it('ignores clicks on later headers', async () => {
    await open(`/checkout?${ORDER}&step=payment`);
    (harness.fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('mat-step-header')[3].click();
    await settle();
    expect(materialIndex()).toBe(2);
    expect(router.url).toContain('step=payment');
  });

  it('preserves the order when going from Review to Account', async () => {
    const component = await open(`/checkout?${ORDER}&step=review`);
    component.onSelectionChange(1);
    await settle();
    const returnUrl = router.parseUrl(router.url).queryParams['returnUrl'] as string;
    expect(router.url.startsWith('/checkout/account')).toBe(true);
    expect(router.parseUrl(returnUrl).queryParams).toEqual(ORDER_PARAMS);
  });

  it('returns from Account to Plan with its storage allocation', async () => {
    const component = await open(ACCOUNT);
    component.onSelectionChange(0);
    await settle();
    expect(router.url.startsWith('/opencloud')).toBe(true);
    expect(router.parseUrl(router.url).queryParams).toEqual(ORDER_PARAMS);
  });

  it('opens Review without submitting the order', async () => {
    const component = await open(`/checkout?${ORDER}&step=payment`);
    component.continueToReview();
    await settle();
    const queryParams = router.parseUrl(router.url).queryParams;
    expect(queryParams).toMatchObject({ ...ORDER_PARAMS, step: 'review' });
    expect(queryParams['checkoutID']).toMatch(/^[0-9a-f-]{36}$/i);
    expect(client.createCheckoutSubscription).not.toHaveBeenCalled();
  });

  it('does not open Review for an invalid quantity', async () => {
    const component = await open('/checkout?productID=prod_123&quantity=1000&step=payment');
    component.continueToReview();
    expect(snackBar.error).toHaveBeenCalled();
  });

  it('sends an order once and replaces Review with the status page', async () => {
    const reply = new Subject<unknown>();
    client.createCheckoutSubscription.mockReturnValue(reply);
    const component = await open(`/checkout?${ORDER_WITH_CHECKOUT_ID}&step=review`);
    const navigate = vi.spyOn(router, 'navigate');
    const request = { productID: 'prod_123', quantity: 2, checkoutID: CHECKOUT_ID };
    const pending = component.createCheckoutSubscription(request);
    void component.createCheckoutSubscription(request);
    reply.next({ status: 'active', subscriptionID: 'sub_1' });
    reply.complete();
    await pending;
    expect(client.createCheckoutSubscription).toHaveBeenCalledTimes(1);
    expect(component.submitting()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/checkout/status'], {
      queryParams: { subscriptionID: 'sub_1' },
      replaceUrl: true,
    });
  });

  it('confirms an incomplete subscription and routes using only its ID', async () => {
    client.createCheckoutSubscription.mockReturnValue(
      of({ status: 'incomplete', subscriptionID: 'sub_2', clientSecret: 'pi_secret' }),
    );
    const confirmPayment = vi.fn().mockResolvedValue({ paymentIntent: { status: 'succeeded' } });
    vi.mocked(loadStripe).mockResolvedValue({
      confirmPayment,
    } as unknown as NonNullable<Awaited<ReturnType<typeof loadStripe>>>);
    const component = await open(`/checkout?${ORDER_WITH_CHECKOUT_ID}&step=review`);
    const navigate = vi.spyOn(router, 'navigate');

    await component.createCheckoutSubscription({ productID: 'prod_123', quantity: 2, checkoutID: CHECKOUT_ID });

    expect(loadStripe).toHaveBeenCalled();
    expect(confirmPayment).toHaveBeenCalledWith({
      clientSecret: 'pi_secret',
      confirmParams: { return_url: expect.stringContaining('/checkout/status?subscriptionID=sub_2') },
      redirect: 'if_required',
    });
    expect(navigate).toHaveBeenCalledWith(['/checkout/status'], {
      queryParams: { subscriptionID: 'sub_2' },
      replaceUrl: true,
    });
    expect(component.submitting()).toBe(false);
  });

  it.each([
    ['an error', () => throwError(() => new Error('boom'))],
    ['an unpaid status', () => of({ status: 'incomplete' })],
  ])('allows another attempt after %s', async (_name, response) => {
    client.createCheckoutSubscription.mockImplementation(response);
    const component = await open(`/checkout?${ORDER}&step=review`);
    await component.createCheckoutSubscription({ productID: 'prod_123', quantity: 2, checkoutID: CHECKOUT_ID });
    expect(component.submitting()).toBe(false);
    expect(snackBar.error).toHaveBeenCalled();
  });
});
