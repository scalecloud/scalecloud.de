import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { of } from 'rxjs';
import { Log } from 'src/app/core/logging/log';
import { SnackBar } from 'src/app/core/snackbar/snack-bar';
import { StripeKey } from 'src/app/core/stripe/stripe-key';
import { OpenCloudSubscriptionQuantityPreview } from '../opencloud-management-model';
import { OpenCloudManagementClient } from '../opencloud-management-client';
import { OpenCloudSubscriptionQuantityPage } from './opencloud-subscription-quantity-page';

vi.mock('@stripe/stripe-js', () => ({ loadStripe: vi.fn() }));

const pricePreview = (quantity: number): OpenCloudSubscriptionQuantityPreview => ({
  subscriptionID: 'sub-1',
  currentQuantity: 3,
  quantity,
  minimumQuantity: 2,
  storageAmount: 1,
  storageUnit: 'TB',
  currency: 'USD',
  interval: 'month',
  intervalCount: 1,
  isTrialing: false,
  dueToday: quantity > 3 ? 100 : 0,
  currentRecurringTotal: 300,
  recurringTotal: quantity * 100,
  recurringTax: 0,
  currentPeriodEnd: 1_800_000_000,
  prorationDate: 1_799_000_000,
});

describe('OpenCloudSubscriptionQuantityPage', () => {
  let component: OpenCloudSubscriptionQuantityPage;
  let fixture: ComponentFixture<OpenCloudSubscriptionQuantityPage>;
  let routeSnapshot: {
    paramMap: { get: (name: string) => string | null };
    queryParamMap: { get: (name: string) => string | null };
    data: Record<string, string>;
  };

  beforeEach(async () => {
    routeSnapshot = {
      paramMap: { get: vi.fn(() => 'sub-1') },
      queryParamMap: { get: vi.fn(() => null) },
      data: { quantityStep: 'quantity' },
    };
    TestBed.configureTestingModule({
      imports: [OpenCloudSubscriptionQuantityPage],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: { snapshot: routeSnapshot },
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
    const client = TestBed.inject(OpenCloudManagementClient);
    vi.mocked(client.previewSubscriptionQuantity).mockImplementation(({ quantity }) => of(pricePreview(quantity)));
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
    const event = new Event('input');
    Object.defineProperty(event, 'target', { value: { value: '3' } });
    component.setQuantity(event);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.quantity-change .change-placeholder')).not.toBeNull();
  });

  it('does not decrement below the allocated minimum', () => {
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.quantity-hint')).toBeNull();

    component.adjustQuantity(-1);
    component.adjustQuantity(-1);
    fixture.detectChanges();

    expect(component.quantity()).toBe(2);
    expect(component.canPreview()).toBe(true);
    expect(fixture.nativeElement.querySelector('.quantity-hint')?.textContent).toContain('only remove unallocated storage');
  });

  it('shows a signed storage difference between the current and new totals', () => {
    const setInput = (value: string): void => {
      const event = new Event('input');
      Object.defineProperty(event, 'target', { value: { value } });
      component.setQuantity(event);
      fixture.detectChanges();
    };

    setInput('4');
    expect(fixture.nativeElement.querySelector('.quantity-change .change-badge')?.textContent.trim()).toBe('+1 TB');

    setInput('2');
    expect(fixture.nativeElement.querySelector('.quantity-change .change-badge')?.textContent.trim()).toBe('-1 TB');
  });

  it('previews current and selected monthly prices on the quantity step', async () => {
    const event = new Event('input');
    Object.defineProperty(event, 'target', { value: { value: '4' } });
    component.setQuantity(event);
    fixture.detectChanges();

    await vi.waitFor(() => expect(component.selectionPricePreview()?.quantity).toBe(4));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.quantity-change > div:first-child .monthly-price')?.textContent).toContain('$3.00 per month');
    expect(fixture.nativeElement.querySelector('.quantity-change > div:last-child .monthly-price')?.textContent).toContain('$4.00 per month');
    expect(fixture.nativeElement.querySelector('.monthly-price-change')?.textContent).toContain('+$1.00 per month');
  });

  it('navigates to the review route with the selected quantity', async () => {
    const router = TestBed.inject(Router);
    const event = new Event('input');
    Object.defineProperty(event, 'target', { value: { value: '4' } });
    component.setQuantity(event);

    await component.continueToReview();

    expect(router.navigate).toHaveBeenCalledWith(
      ['/dashboard/opencloud', 'sub-1', 'storage', 'review'],
      { queryParams: { quantity: 4 } },
    );
  });

  it('loads a fresh price preview on the review route', async () => {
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
      currentRecurringTotal: 300,
      recurringTotal: 400,
      recurringTax: 0,
      currentPeriodEnd: 1_800_000_000,
      prorationDate: 1_799_000_000,
    }));
    fixture.destroy();
    routeSnapshot.data.quantityStep = 'review';
    routeSnapshot.queryParamMap.get = vi.fn(() => '4');
    fixture = TestBed.createComponent(OpenCloudSubscriptionQuantityPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.isReviewStep()).toBe(true);
    await vi.waitFor(() => expect(component.preview()?.quantity).toBe(4));
    fixture.detectChanges();
    expect(component.preview()?.quantity).toBe(4);
    expect(fixture.nativeElement.querySelector('.quantity-change .change-badge')?.textContent.trim()).toBe('+1 TB');
    expect(fixture.nativeElement.querySelector('.quantity-change > div:last-child .monthly-price')?.textContent).toContain('$4.00 per month');
    expect(fixture.nativeElement.querySelector('.monthly-price-change')?.textContent).toContain('+$1.00 per month');
    expect(fixture.nativeElement.querySelector('.billing-card:last-child .amount-label')?.textContent).toContain('New total on next invoice');
    expect(fixture.nativeElement.querySelector('.billing-card:last-child strong')?.textContent).toContain('$4.00 per month');
    expect(fixture.nativeElement.querySelector('.billing-card:last-child .invoice-date')?.textContent.trim()).not.toBe('');
    expect(client.previewSubscriptionQuantity).toHaveBeenCalledWith({ subscriptionID: 'sub-1', quantity: 4 });

    fixture.nativeElement.querySelector('.mat-step-header')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await fixture.whenStable();
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(
      ['/dashboard/opencloud', 'sub-1', 'storage'],
      { queryParams: { quantity: 4 } },
    );
  });

  it('returns to Choose total from the review comparison card', async () => {
    const client = TestBed.inject(OpenCloudManagementClient);
    vi.mocked(client.previewSubscriptionQuantity).mockReturnValue(of(pricePreview(4)));
    fixture.destroy();
    routeSnapshot.data.quantityStep = 'review';
    routeSnapshot.queryParamMap.get = vi.fn(() => '4');
    fixture = TestBed.createComponent(OpenCloudSubscriptionQuantityPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(() => expect(component.preview()?.quantity).toBe(4));
    fixture.detectChanges();

    fixture.nativeElement.querySelector('.quantity-panel button')?.click();
    await fixture.whenStable();

    expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(
      ['/dashboard/opencloud', 'sub-1', 'storage'],
      { queryParams: { quantity: 4 } },
    );
  });

  it('updates an increase without loading Stripe when no confirmation is needed', async () => {
    const client = TestBed.inject(OpenCloudManagementClient);
    const stripeKey = TestBed.inject(StripeKey);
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
      currentRecurringTotal: 300,
      recurringTotal: 400,
      recurringTax: 0,
      currentPeriodEnd: 1_800_000_000,
      prorationDate: 1_799_000_000,
    }));
    vi.mocked(client.updateSubscriptionQuantity).mockReturnValue(of({
      subscriptionID: 'sub-1',
      currentQuantity: 4,
      applied: true,
      requiresPaymentConfirmation: false,
    }));
    fixture.destroy();
    routeSnapshot.data.quantityStep = 'review';
    routeSnapshot.queryParamMap.get = vi.fn(() => '4');
    fixture = TestBed.createComponent(OpenCloudSubscriptionQuantityPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(() => expect(component.preview()?.quantity).toBe(4));

    await component.submitChange();

    expect(stripeKey.getPublicKey).not.toHaveBeenCalled();
    expect(component.completion()).toEqual({ quantity: 4, processing: false });
    expect(client.updateSubscriptionQuantity).toHaveBeenCalledWith({
      subscriptionID: 'sub-1',
      quantity: 4,
      prorationDate: 1_799_000_000,
    });
  });

  it('shows the next-invoice reduction for a storage decrease', async () => {
    const client = TestBed.inject(OpenCloudManagementClient);
    vi.mocked(client.previewSubscriptionQuantity).mockReturnValue(of({
      subscriptionID: 'sub-1',
      currentQuantity: 3,
      quantity: 2,
      minimumQuantity: 2,
      storageAmount: 1,
      storageUnit: 'TB',
      currency: 'EUR',
      interval: 'month',
      intervalCount: 1,
      isTrialing: false,
      dueToday: 0,
      currentRecurringTotal: 500,
      recurringTotal: 400,
      recurringTax: 0,
      currentPeriodEnd: 1_800_000_000,
      prorationDate: 1_799_000_000,
    }));
    fixture.destroy();
    routeSnapshot.data.quantityStep = 'review';
    routeSnapshot.queryParamMap.get = vi.fn(() => '2');
    fixture = TestBed.createComponent(OpenCloudSubscriptionQuantityPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(() => expect(component.preview()?.quantity).toBe(2));
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.billing-card:first-child .amount-label')?.textContent).toContain('Next invoice is lower by');
    expect(fixture.nativeElement.querySelector('.billing-card:first-child strong')?.textContent).toContain('€1.00 per month');
    expect(fixture.nativeElement.querySelector('.billing-card:last-child .amount-label')?.textContent).toContain('New total on next invoice');
    expect(fixture.nativeElement.querySelector('.billing-card:last-child strong')?.textContent).toContain('€4.00 per month');
    expect(fixture.nativeElement.querySelector('.billing-card:last-child .invoice-date')?.textContent.trim()).not.toBe('');
  });
});
