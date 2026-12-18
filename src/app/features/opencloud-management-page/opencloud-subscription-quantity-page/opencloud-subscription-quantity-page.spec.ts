import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { of } from 'rxjs';
import { Log } from 'src/app/core/logging/log';
import { SnackBar } from 'src/app/core/snackbar/snack-bar';
import { StripeKey } from 'src/app/core/stripe/stripe-key';
import { OpenCloudManagementClient } from '../opencloud-management-client';
import { OpenCloudSubscriptionQuantityPage } from './opencloud-subscription-quantity-page';

vi.mock('@stripe/stripe-js', () => ({ loadStripe: vi.fn() }));

describe('OpenCloudSubscriptionQuantityPage', () => {
  let component: OpenCloudSubscriptionQuantityPage;
  let fixture: ComponentFixture<OpenCloudSubscriptionQuantityPage>;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [OpenCloudSubscriptionQuantityPage],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: { get: vi.fn(() => 'sub-1') } } },
        },
        { provide: Router, useValue: { navigate: vi.fn(() => Promise.resolve(true)) } },
        {
          provide: OpenCloudManagementClient,
          useValue: {
            getOverview: vi.fn(() => of({
              subscriptionID: 'sub-1',
              totalQuantity: 3,
              storageAmount: 1,
              storageUnit: 'TB',
              users: [],
              spaces: [],
            })),
            getSubscriptionQuantityStatus: vi.fn(() => of({
              subscriptionID: 'sub-1',
              currentQuantity: 3,
              minimumQuantity: 2,
              pending: false,
            })),
            previewSubscriptionQuantity: vi.fn(),
            updateSubscriptionQuantity: vi.fn(),
          },
        },
        { provide: StripeKey, useValue: { getPublicKey: vi.fn() } },
        { provide: Log, useValue: { error: vi.fn() } },
        { provide: SnackBar, useValue: { info: vi.fn(), error: vi.fn() } },
      ],
    });
    await TestBed.compileComponents();
    fixture = TestBed.createComponent(OpenCloudSubscriptionQuantityPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
  });

  it('allows increases but prevents reductions below allocated storage', () => {
    expect(component.canPreview()).toBe(false);

    const setInput = (value: string): void => {
      const event = new Event('input');
      Object.defineProperty(event, 'target', { value: { value } });
      component.setQuantity(event);
    };

    setInput('1');
    expect(component.canPreview()).toBe(false);
    setInput('2');
    expect(component.canPreview()).toBe(true);
    setInput('8');
    expect(component.canPreview()).toBe(true);
  });

  it('loads the current quantity and minimum allocation', () => {
    expect(component.statusVerified()).toBe(true);
    expect(component.currentQuantity()).toBe(3);
    expect(component.minimumQuantity()).toBe(2);
  });

  it('does not decrement below the allocated minimum', () => {
    component.adjustQuantity(-1);
    component.adjustQuantity(-1);

    expect(component.quantity()).toBe(2);
    expect(component.canPreview()).toBe(true);
  });

  it('advances to review after a successful preview', async () => {
    const client = TestBed.inject(OpenCloudManagementClient);
    vi.mocked(client.previewSubscriptionQuantity).mockReturnValue(of({
      subscriptionID: 'sub-1',
      currentQuantity: 3,
      quantity: 4,
      minimumQuantity: 2,
      storageAmount: 1,
      storageUnit: 'TB',
      currency: 'USD',
      interval: 'month',
      intervalCount: 1,
      isTrialing: false,
      dueToday: 100,
      recurringTotal: 400,
      recurringTax: 0,
      currentPeriodEnd: 1_800_000_000,
      prorationDate: 1_799_000_000,
    }));
    const event = new Event('input');
    Object.defineProperty(event, 'target', { value: { value: '4' } });
    component.setQuantity(event);

    await component.loadPreview();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.stepIndex()).toBe(1);
    expect(component.firstStepCompleted()).toBe(true);
    expect(component.preview()?.quantity).toBe(4);
  });
});
