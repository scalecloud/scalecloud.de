import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Log } from 'src/app/core/logging/log';
import { StripeKey } from 'src/app/core/stripe/stripe-key';
import { CheckoutSubscriptionClient } from '../checkout-flow/checkout-stepper/checkout-subscription-client';
import { CheckoutStatusPage } from './checkout-status-page';

describe('CheckoutStatusPage', () => {
  let fixture: ComponentFixture<CheckoutStatusPage>;
  const client = { getCheckoutSubscriptionStatus: vi.fn() };
  const route = { snapshot: { queryParamMap: convertToParamMap({ subscriptionID: 'sub_123' }) } };

  beforeEach(async () => {
    vi.clearAllMocks();
    route.snapshot.queryParamMap = convertToParamMap({ subscriptionID: 'sub_123' });
    client.getCheckoutSubscriptionStatus.mockReturnValue(of({
      status: 'active',
      subscriptionID: 'sub_123',
      productName: 'OpenCloud',
      trialEnd: 0,
    }));
    await TestBed.configureTestingModule({
      imports: [CheckoutStatusPage],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: route,
        },
        { provide: CheckoutSubscriptionClient, useValue: client },
        { provide: Log, useValue: { error: vi.fn() } },
        { provide: StripeKey, useValue: { getPublicKey: () => undefined } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(CheckoutStatusPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('loads the verified status by subscription ID and displays the server response', () => {
    expect(client.getCheckoutSubscriptionStatus).toHaveBeenCalledWith('sub_123');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Your subscription is active');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('OpenCloud');
  });

  it('preserves the SetupIntent return view without requesting subscription status', () => {
    fixture.destroy();
    vi.clearAllMocks();
    route.snapshot.queryParamMap = convertToParamMap({
      setup_intent: 'seti_123',
      setup_intent_client_secret: 'secret_123',
      redirect_status: 'succeeded',
    });

    fixture = TestBed.createComponent(CheckoutStatusPage);
    fixture.detectChanges();

    expect(client.getCheckoutSubscriptionStatus).not.toHaveBeenCalled();
    expect((fixture.nativeElement as HTMLElement).querySelector('app-change-payment-status-page')).not.toBeNull();
  });
});
