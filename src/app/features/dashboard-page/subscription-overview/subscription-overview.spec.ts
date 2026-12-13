import { provideRouter, RouterLink }      from '@angular/router';
import { ComponentFixture, TestBed }      from '@angular/core/testing';
import { By }                             from '@angular/platform-browser';

import { describe, beforeEach, it, expect, vi } from 'vitest';

import { SubscriptionOverview } from './subscription-overview';
import { SubscriptionOverviewModel } from './subscription-overview-model';

// ── Fixtures ──────────────────────────────────────────────────────────────────

const MOCK_SUBSCRIPTION: SubscriptionOverviewModel = {
  id:            'sub-123',
  canEditCustomName: true,
  active:        true,
  subscriptionStatus: 'active',
  cancelAtPeriodEnd: false,
  productName:   'Pro Plan',
  productType:   'SaaS',
  storageAmount: 10,
  subscriptionQuantity: 3,
  userCount:     3,
  spaceCount:    0,
};

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Returns trimmed text content for a CSS selector, or null when absent. */
function text(fixture: ComponentFixture<unknown>, selector: string): string | null {
  const el = fixture.nativeElement.querySelector(selector);
  return el ? (el.textContent ?? '').trim() : null;
}

/** Returns true when at least one element matching the selector exists. */
function exists(fixture: ComponentFixture<unknown>, selector: string): boolean {
  return fixture.nativeElement.querySelector(selector) !== null;
}

/** Set an input and wait for the view to settle. */
async function setInput<T>(
  fix: ComponentFixture<T>,
  name: string,
  value: unknown,
): Promise<void> {
  fix.componentRef.setInput(name, value);
  await fix.whenStable();
}

// ── Suite ─────────────────────────────────────────────────────────────────────

describe('SubscriptionOverview', () => {
  let component: SubscriptionOverview;
  let fixture:   ComponentFixture<SubscriptionOverview>;
  const updateCustomName = vi.fn<(request: { subscriptionID: string; customName: string }) => Promise<void>>()
    .mockResolvedValue(undefined);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports:   [SubscriptionOverview],
      providers: [
        provideRouter([]),
      ],
    }).compileComponents();

    fixture   = TestBed.createComponent(SubscriptionOverview);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('updateCustomName', updateCustomName);
    await fixture.whenStable();
  });

  // ── Creation ─────────────────────────────────────────────────────────────────

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  // ── No input (undefined) ─────────────────────────────────────────────────────

  describe('when subscriptionOverview is undefined', () => {
    it('totalStorageAmount signal returns 0', () => {
      expect(component.totalStorageAmount()).toBe(0);
    });

    it('renders no active/inactive chip', () => {
      expect(exists(fixture, 'mat-chip')).toBe(false);
    });
  });

  // ── With input ────────────────────────────────────────────────────────────────

  describe('when subscriptionOverview is provided', () => {
    beforeEach(async () => {
      await setInput(fixture, 'subscriptionOverview', MOCK_SUBSCRIPTION);
    });

    // ── Logic ──────────────────────────────────────────────────────────────────

    it('exposes id, active, productName, and productType via the input signal', () => {
      const sub = component.subscriptionOverviewModel();
      expect(sub?.id).toBe('sub-123');
      expect(sub?.active).toBe(true);
      expect(sub?.productName).toBe('Pro Plan');
      expect(sub?.productType).toBe('SaaS');
    });

    it('calculates totalStorageAmount as storageAmount × subscription quantity', () => {
      expect(component.totalStorageAmount()).toBe(30); // 10 × 3
    });

    it('uses subscription quantity for storage when OpenCloud user count differs', async () => {
      await setInput(fixture, 'subscriptionOverview', {
        ...MOCK_SUBSCRIPTION,
        productType: 'OpenCloud',
        subscriptionQuantity: 12,
        userCount: 3,
      });
      expect(component.totalStorageAmount()).toBe(120);
    });

    it('returns 0 for totalStorageAmount when storageAmount is 0', async () => {
      await setInput(fixture, 'subscriptionOverview', { ...MOCK_SUBSCRIPTION, storageAmount: 0 });
      expect(component.totalStorageAmount()).toBe(0);
    });

    it('returns 0 for totalStorageAmount when subscription quantity is 0', async () => {
      await setInput(fixture, 'subscriptionOverview', { ...MOCK_SUBSCRIPTION, subscriptionQuantity: 0 });
      expect(component.totalStorageAmount()).toBe(0);
    });

    it('handles large values without overflow', async () => {
      await setInput(fixture, 'subscriptionOverview', { ...MOCK_SUBSCRIPTION, storageAmount: 1_000, subscriptionQuantity: 1_000 });
      expect(component.totalStorageAmount()).toBe(1_000_000);
    });

    it('reflects an inactive subscription on the signal', async () => {
      await setInput(fixture, 'subscriptionOverview', { ...MOCK_SUBSCRIPTION, active: false });
      expect(component.subscriptionOverviewModel()?.active).toBe(false);
    });

    // ── DOM / template ─────────────────────────────────────────────────────────

    it('renders the product name as the card title', () => {
      expect(text(fixture, 'mat-card-title')).toBe('Pro Plan');
    });

    it('does not repeat identical product labels and places Active in the header', async () => {
      await setInput(fixture, 'subscriptionOverview', {
        ...MOCK_SUBSCRIPTION,
        productName: 'OpenCloud',
        productType: 'OpenCloud',
      });

      expect(text(fixture, 'mat-card-title')).toBe('OpenCloud');
      expect(fixture.nativeElement.querySelector('.subtitle-row')?.textContent.trim()).toBe('');
      expect(fixture.nativeElement.querySelector('.subscription-header mat-chip')?.textContent.trim()).toBe('Active');
    });

    it('hides the custom-name editor for non-admin subscription members', async () => {
      await setInput(fixture, 'subscriptionOverview', { ...MOCK_SUBSCRIPTION, canEditCustomName: false });
      expect(fixture.nativeElement.querySelector('[aria-label="Edit custom subscription name"]')).toBeNull();
    });

    it('uses the custom subscription name as the card title when set', async () => {
      await setInput(fixture, 'subscriptionOverview', { ...MOCK_SUBSCRIPTION, customName: 'Personal' });
      expect(text(fixture, 'mat-card-title')).toContain('Personal');
    });

    it('saves the new custom name through the supplied async action', async () => {
      component.startEditingCustomName();
      component.customNameDraft.set('Team storage');
      await component.saveCustomName();

      expect(updateCustomName).toHaveBeenCalledWith({
        subscriptionID: 'sub-123',
        customName: 'Team storage',
      });
    });

    it('renders the product type as the card subtitle', () => {
      const subtitle = fixture.nativeElement.querySelector('mat-card-subtitle');
      expect(subtitle?.textContent).toContain('SaaS');
    });

    it('renders the subscription id in the list', () => {
      const items: NodeListOf<Element> = fixture.nativeElement.querySelectorAll('mat-list-item');
      const idItem = Array.from(items).find(el => el.textContent?.includes('sub-123'));
      expect(idItem).toBeTruthy();
    });

    it('renders the computed storage amount in the list', () => {
      const items: NodeListOf<Element> = fixture.nativeElement.querySelectorAll('mat-list-item');
      const storageItem = Array.from(items).find(el => el.textContent?.includes('Storage:'));
      expect(storageItem?.textContent).toContain('30 TB');
    });

    it('renders the user count in the list', () => {
      const items: NodeListOf<Element> = fixture.nativeElement.querySelectorAll('mat-list-item');
      const usersItem = Array.from(items).find(el => el.textContent?.includes('Users:'));
      expect(usersItem?.textContent).toContain('3');
    });

    it('renders OpenCloud spaces alongside its actual user count', async () => {
      await setInput(fixture, 'subscriptionOverview', {
        ...MOCK_SUBSCRIPTION,
        productType: 'OpenCloud',
        subscriptionQuantity: 12,
        userCount: 3,
        spaceCount: 2,
      });
      const items: NodeListOf<Element> = fixture.nativeElement.querySelectorAll('mat-list-item');
      const usersItem = Array.from(items).find(el => el.textContent?.includes('Users:'));
      const spacesItem = Array.from(items).find(el => el.textContent?.includes('Spaces:'));
      expect(usersItem?.textContent).toContain('3');
      expect(spacesItem?.textContent).toContain('2');
      expect(spacesItem?.querySelector('mat-icon')?.textContent?.trim()).toBe('grid_view');
    });

    it('does not render a spaces count for non-OpenCloud subscriptions', () => {
      const items: NodeListOf<Element> = fixture.nativeElement.querySelectorAll('mat-list-item');
      expect(Array.from(items).some(el => el.textContent?.includes('Spaces:'))).toBe(false);
    });

    it('shows the "Active" chip for an active subscription', () => {
      const chip = fixture.nativeElement.querySelector('mat-chip');
      expect(chip?.textContent?.trim()).toBe('Active');
    });

    it('uses the Stripe subscription status rather than the product active flag', async () => {
      await setInput(fixture, 'subscriptionOverview', {
        ...MOCK_SUBSCRIPTION,
        active: false,
        subscriptionStatus: 'canceled',
      });
      const chip = fixture.nativeElement.querySelector('mat-chip');
      expect(chip?.textContent?.trim()).toBe('Canceled');
      expect(chip?.classList.contains('status-chip--danger')).toBe(true);
    });

    it('the details button links to the correct subscription route', () => {
      const btn = fixture.debugElement.query(By.directive(RouterLink));
      expect(btn).toBeTruthy();
      const routerLink = btn.injector.get(RouterLink);
      expect(routerLink.urlTree?.toString()).toContain('sub-123');
    });

    it('links OpenCloud subscriptions to storage management', async () => {
      await setInput(fixture, 'subscriptionOverview', {
        ...MOCK_SUBSCRIPTION,
        productType: 'OpenCloud',
      });

      const btn = fixture.debugElement.query(By.directive(RouterLink));
      const routerLink = btn.injector.get(RouterLink);
      expect(routerLink.urlTree?.toString()).toContain('/dashboard/opencloud/sub-123');
      expect(btn.nativeElement.textContent.trim()).toBe('Manage storage');
    });
  });
});