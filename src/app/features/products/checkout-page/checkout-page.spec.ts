import { Component, input, output } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { CheckoutPage } from './checkout-page';
import { CheckoutReview } from './checkout-review/checkout-review';
import { CheckoutCreateSubscriptionRequest } from './checkout-create-subscription';
import { CheckoutSubscriptionClient } from './checkout-payment/checkout-subscription-client';
import { Log } from 'src/app/core/logging/log';
import { SnackBar } from 'src/app/core/snackbar/snack-bar';
import { PaymentMethodOverview } from '../../dashboard-page/payment-method-overview/payment-method-overview';

// ─── Stubs for the child components CheckoutComponent renders ─────────────────
// CheckoutReview and PaymentMethodOverview each pull in their own
// large dependency trees (HttpClient, ActivatedRoute -> Auth ->
// ReturnUrl, etc.) that have nothing to do with what CheckoutComponent
// itself is responsible for. Stubbing them out keeps this a unit test of
// CheckoutComponent rather than a full integration test of the whole checkout
// page, and avoids needing to recreate that entire dependency graph here.

@Component({ selector: 'app-payment-method-overview', template: '' })
class MockPaymentMethodOverviewComponent {
  readonly checkoutMode = input(false);
  readonly continueToReview = output<void>();
}

@Component({ selector: 'app-checkout-review', template: '' })
class MockCheckoutReviewComponent {
  readonly placeOrder = output<CheckoutCreateSubscriptionRequest>();
}

describe('CheckoutPage', () => {
  let component: CheckoutPage;
  let fixture: ComponentFixture<CheckoutPage>;
  let router: Router;
  let checkoutSubscriptionClientMock: { createCheckoutSubscription: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    checkoutSubscriptionClientMock = { createCheckoutSubscription: vi.fn() };
    await TestBed.configureTestingModule({
      imports: [CheckoutPage],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap({
                productID: 'prod_123',
                quantity: '2',
                allocationPlan: 'o1,u1',
              }),
            },
            queryParamMap: of(convertToParamMap({
              productID: 'prod_123',
              quantity: '2',
              allocationPlan: 'o1,u1',
            })),
          },
        },
        { provide: Log, useValue: { error: vi.fn() } },
        { provide: SnackBar, useValue: { info: vi.fn(), error: vi.fn() } },
        { provide: CheckoutSubscriptionClient, useValue: checkoutSubscriptionClientMock },
      ],
    })
      .overrideComponent(CheckoutPage, {
      remove: { imports: [PaymentMethodOverview, CheckoutReview] },
      add: { imports: [MockPaymentMethodOverviewComponent, MockCheckoutReviewComponent] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(CheckoutPage);
    component = fixture.componentInstance;
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('opens the review step before submitting the order', () => {
    component.continueToReview();

    expect(router.navigate).toHaveBeenCalledWith(['/checkout'], {
      queryParams: { productID: 'prod_123', quantity: 2, allocationPlan: 'o1,u1', step: 'review' },
    });
    expect(checkoutSubscriptionClientMock.createCheckoutSubscription).not.toHaveBeenCalled();
  });

  it('marks the Payment step as completed before returning from Review', () => {
    component.backToPayment();

    expect(router.navigate).toHaveBeenCalledWith(['/checkout'], {
      queryParams: {
        productID: 'prod_123',
        quantity: '2',
        allocationPlan: 'o1,u1',
        step: 'payment',
      },
    });
  });

  it('returns to the plan with the selected quantity', () => {
    component.goToStep('plan');

    expect(router.navigate).toHaveBeenCalledWith(['/opencloud'], {
      queryParams: { quantity: '2', allocationPlan: 'o1,u1' },
    });
  });

  it('returns to the account step with the payment URL preserved', () => {
    component.goToStep('account');

    const navigation = vi.mocked(router.navigate).mock.calls[0];
    expect(navigation?.[0]).toEqual(['/checkout/account']);
    const returnUrl = navigation?.[1]?.queryParams?.['returnUrl'];
    expect(typeof returnUrl).toBe('string');
    expect(router.parseUrl(returnUrl as string).queryParams).toEqual({
      productID: 'prod_123',
      quantity: '2',
      allocationPlan: 'o1,u1',
    });
  });
});