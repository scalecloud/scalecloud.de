import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { NEVER, of, throwError } from 'rxjs';
import { describe, beforeEach, it, expect, vi } from 'vitest';

import { SubscriptionDetailCard } from './subscription-detail-card';
import { CancelState } from '../cancel-state/cancel-state';
import { ServiceStatus } from 'src/app/shared/client-status';
import { SubscriptionDetailReply } from './subscription-detail-card-model';
import { API_URL } from 'src/app/core/config/api-token';
import { Log } from 'src/app/core/logging/log';
import { SnackBar } from 'src/app/core/snackbar/snack-bar';
import { PermissionStore } from 'src/app/core/permission-store/permission-store';
import { SubscriptionDetailCardClient } from './subscription-detail-card-client';
import { SubscriptionNavigationClient } from '../../../core/subscription-navigation/subscription-navigation-client';

// ─── Factories ───────────────────────────────────────────────────────────────

function makeReply(overrides: Partial<SubscriptionDetailReply> = {}): SubscriptionDetailReply {
  return {
    id: 'sub_123',
    active: true,
    product_name: 'Pro Plan',
    product_type: 'cloud',
    storage_amount: 2,
    user_count: 5,
    price_per_month: 999,
    currency: 'usd',
    cancel_at_period_end: false,
    cancel_at: 0,
    status: 'active',
    trial_end: 0,
    current_period_end: 1_800_000_000,
    canEditCustomName: false,
    ...overrides,
  };
}

// ─── Mocks ───────────────────────────────────────────────────────────────────

function makeActivatedRoute(subscriptionID = 'sub_123') {
  return {
    snapshot: { paramMap: convertToParamMap({ subscriptionID }) },
  };
}

function makePermissionStore(hasPermission = true) {
  return { hasSeat: vi.fn().mockResolvedValue(hasPermission) };
}

function makeSubscriptionService(reply = makeReply()) {
  return {
    getSubscriptionDetail: vi.fn().mockReturnValue(of(reply)),
  };
}

function makeSubscriptionNavigation() {
  return { updateCustomName: vi.fn().mockReturnValue(of({ success: true })) };
}

function makeLog() {
  return { error: vi.fn() };
}

function makeSnackBar() {
  return { error: vi.fn(), info: vi.fn() };
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function stabilize(fixture: ComponentFixture<unknown>): Promise<void> {
  await fixture.whenStable();
  fixture.detectChanges();
}

// ─── Suite ───────────────────────────────────────────────────────────────────

describe('SubscriptionDetailCard', () => {
  let component: SubscriptionDetailCard;
  let fixture: ComponentFixture<SubscriptionDetailCard>;

  let permissionStore: ReturnType<typeof makePermissionStore>;
  let subscriptionDetailCardClient: ReturnType<typeof makeSubscriptionService>;
  let subscriptionNavigation: ReturnType<typeof makeSubscriptionNavigation>;
  let log: ReturnType<typeof makeLog>;
  let snackBar: ReturnType<typeof makeSnackBar>;

  async function setup(options: {
    subscriptionID?: string;
    hasPermission?: boolean;
    openCloud?: boolean;
    reply?: SubscriptionDetailReply;
  } = {}) {
    const {
      subscriptionID = 'sub_123',
      hasPermission = true,
      openCloud = false,
      reply = makeReply(),
    } = options;

    permissionStore = makePermissionStore(hasPermission);
    subscriptionDetailCardClient = makeSubscriptionService(reply);
    subscriptionNavigation = makeSubscriptionNavigation();
    log = makeLog();
    snackBar = makeSnackBar();

    await TestBed.configureTestingModule({
      imports: [SubscriptionDetailCard],
      providers: [
        // Stub API_URL so any deep dependency that escapes the override below
        // does not blow up the injector.
        { provide: API_URL, useValue: 'https://api.test' },
        { provide: ActivatedRoute, useValue: makeActivatedRoute(subscriptionID) },
        { provide: PermissionStore, useValue: permissionStore },
        { provide: SubscriptionDetailCardClient, useValue: subscriptionDetailCardClient },
        { provide: SubscriptionNavigationClient, useValue: subscriptionNavigation },
        { provide: Log, useValue: log },
        { provide: SnackBar, useValue: snackBar },
      ],
    })
    // CancelStateComponent is a child rendered by the template. Replacing its
    // template and clearing imports/providers prevents Angular from compiling
    // child templates (app-loading-failed etc.) and instantiating the whole
    .overrideComponent(CancelState, { set: { template: '', imports: [], providers: [] } })
    .compileComponents();

    fixture = TestBed.createComponent(SubscriptionDetailCard);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('openCloud', openCloud);
  }

  // ── Creation ──────────────────────────────────────────────────────────────

  it('should create', async () => {
    await setup();
    await stabilize(fixture);
    expect(component).toBeTruthy();
  });

  // ── Permission check ──────────────────────────────────────────────────────

  it('sets serviceStatus to Success after a successful load', async () => {
    await setup();
    await stabilize(fixture);

    expect(permissionStore.hasSeat).toHaveBeenCalledWith('sub_123');
    expect(subscriptionDetailCardClient.getSubscriptionDetail).toHaveBeenCalledWith('sub_123');
    expect(component.serviceStatus()).toBe(ServiceStatus.Success);
  });

  it('renders the active subscription status chip', async () => {
    await setup();
    await stabilize(fixture);

    expect(fixture.nativeElement.querySelector('app-subscription-status-chip')?.textContent.trim()).toBe('Active');
  });

  it('renders the canceled subscription status chip', async () => {
    await setup({ reply: makeReply({ status: 'canceled' }) });
    await stabilize(fixture);

    expect(fixture.nativeElement.querySelector('app-subscription-status-chip')?.textContent.trim()).toBe('Canceled');
  });

  it('shows a warning chip for an active subscription scheduled to cancel', async () => {
    await setup({ reply: makeReply({ cancel_at_period_end: true }) });
    await stabilize(fixture);

    const chip = fixture.nativeElement.querySelector('mat-chip');
    expect(chip?.textContent.trim()).toBe('Canceling');
    expect(chip?.classList.contains('status-chip--warning')).toBe(true);
  });

  it('sets serviceStatus to NoPermission when the user lacks access', async () => {
    await setup({ hasPermission: false });
    await stabilize(fixture);

    expect(component.serviceStatus()).toBe(ServiceStatus.NoPermission);
    expect(subscriptionDetailCardClient.getSubscriptionDetail).not.toHaveBeenCalled();
  });

  it('loads OpenCloud subscription details without checking Synology seat permissions', async () => {
    await setup({ openCloud: true, hasPermission: false });
    await stabilize(fixture);

    expect(permissionStore.hasSeat).not.toHaveBeenCalled();
    expect(subscriptionDetailCardClient.getSubscriptionDetail).toHaveBeenCalledWith('sub_123');
    expect(component.serviceStatus()).toBe(ServiceStatus.Success);
    expect(fixture.nativeElement.querySelector('app-cancel-state')).toBeNull();
  });

  it('shows OpenCloud capacity without labeling its purchased quantity as users', async () => {
    await setup({
      openCloud: true,
      reply: makeReply({ product_type: 'OpenCloud', storage_amount: 2, storage_unit: 'TB', user_count: 3 }),
    });
    await stabilize(fixture);

    expect(fixture.nativeElement.textContent).toContain('Storage: 6 TB');
    expect(fixture.nativeElement.textContent).not.toContain('Users:');
  });

  it('edits the custom name through the shared subscription naming client', async () => {
    await setup({ reply: makeReply({ customName: 'Existing name', canEditCustomName: true }) });
    await stabilize(fixture);

    component.startEditingCustomName();
    component.customNameDraft.set('Team storage');
    component.saveCustomName(new Event('submit'));

    expect(subscriptionNavigation.updateCustomName).toHaveBeenCalledWith({
      subscriptionID: 'sub_123',
      customName: 'Team storage',
    });
    expect(component.getCustomName()).toBe('Team storage');
    expect(component.editingCustomName()).toBe(false);
  });

  it('sets serviceStatus to Error and shows a snackbar when permission check throws', async () => {
    await setup();
    permissionStore.hasSeat.mockRejectedValue(new Error('network'));

    await stabilize(fixture);

    expect(component.serviceStatus()).toBe(ServiceStatus.Error);
    expect(snackBar.error).toHaveBeenCalledWith(
      'An error occurred while checking permissions.',
    );
  });

  it('sets serviceStatus to Error and logs when subscriptionID is missing', async () => {
    await setup({ subscriptionID: '' });
    await stabilize(fixture);

    expect(component.serviceStatus()).toBe(ServiceStatus.Error);
    expect(log.error).toHaveBeenCalled();
  });

  // ── Data loading ──────────────────────────────────────────────────────────

  it('sets serviceStatus to Error when the API call fails', async () => {
    await setup();
    subscriptionDetailCardClient.getSubscriptionDetail.mockReturnValue(
      throwError(() => new Error('500')),
    );

    await stabilize(fixture);

    expect(component.serviceStatus()).toBe(ServiceStatus.Error);
    expect(log.error).toHaveBeenCalled();
  });

  // ── Accessor methods ──────────────────────────────────────────────────────

  describe('accessor methods', () => {
    const reply = makeReply({
      id: 'sub_abc',
      product_name: 'Enterprise',
      product_type: 'on-premise',
      storage_amount: 10,
      user_count: 3,
      price_per_month: 500,
      currency: 'eur',
      status: 'trialing',
      trial_end: 1_700_000_000,
      cancel_at_period_end: true,
      cancel_at: 1_750_000_000,
      current_period_end: 1_800_000_000,
    });

    beforeEach(async () => {
      await setup({ reply });
      await stabilize(fixture);
    });

    it('getID returns the subscription id', () => {
      expect(component.getID()).toBe('sub_abc');
    });

    it('getProductName returns the product name', () => {
      expect(component.getProductName()).toBe('Enterprise');
    });

    it('getProductType returns the product type', () => {
      expect(component.getProductType()).toBe('on-premise');
    });

    it('getStorageAmount returns storage per user', () => {
      expect(component.getStorageAmount()).toBe(10);
    });

    it('getTotalStorageAmount multiplies storage by user count', () => {
      expect(component.getTotalStorageAmount()).toBe(30); // 10 * 3
    });

    it('getUserCount returns user count', () => {
      expect(component.getUserCount()).toBe(3);
    });

    it('getPricePerMonth returns per-user price', () => {
      expect(component.getPricePerMonth()).toBe(500);
    });

    it('getTotalPricePerMonth multiplies price by user count', () => {
      expect(component.getTotalPricePerMonth()).toBe(1500); // 500 * 3
    });

    it('getCurrency returns uppercased currency code', () => {
      expect(component.getCurrency()).toBe('EUR');
    });

    it('isTrailing returns true when status is trialing', () => {
      expect(component.isTrailing()).toBe(true);
    });

    it('getTrailingEnd returns the trial end timestamp', () => {
      expect(component.getTrailingEnd()).toBe(1_700_000_000);
    });

    it('isCancelAtPeriodEnd returns true when set', () => {
      expect(component.isCancelAtPeriodEnd()).toBe(true);
    });

    it('getCancelAt returns the cancellation timestamp', () => {
      expect(component.getCancelAt()).toBe(1_750_000_000);
    });

    it('getCurrentPeriodEnd returns the renewal timestamp', () => {
      expect(component.getCurrentPeriodEnd()).toBe(1_800_000_000);
    });
  });

  // ── Default / empty-state accessors ───────────────────────────────────────

  describe('accessors return safe defaults before data is loaded', () => {
    beforeEach(async () => {
      // Prevent load from resolving so reply stays undefined
      await setup();
      subscriptionDetailCardClient.getSubscriptionDetail.mockReturnValue(NEVER);
      await stabilize(fixture);
    });

    it('getID returns empty string', () => expect(component.getID()).toBe(''));
    it('isActive returns false', () => expect(component.isActive()).toBe(false));
    it('getProductName returns empty string', () => expect(component.getProductName()).toBe(''));
    it('getStorageAmount returns 0', () => expect(component.getStorageAmount()).toBe(0));
    it('getUserCount returns 0', () => expect(component.getUserCount()).toBe(0));
    it('getPricePerMonth returns 0', () => expect(component.getPricePerMonth()).toBe(0));
    it('getCurrency returns empty string', () => expect(component.getCurrency()).toBe(''));
    it('isTrailing returns false', () => expect(component.isTrailing()).toBe(false));
    it('isCancelAtPeriodEnd returns false', () => expect(component.isCancelAtPeriodEnd()).toBe(false));
  });

  // ── reloadSubscriptionDetail ──────────────────────────────────────────────

  it('reloads subscription data and updates reply on success', async () => {
    const first = makeReply({ product_name: 'Starter' });
    const second = makeReply({ product_name: 'Pro' });

    await setup({ reply: first });
    await stabilize(fixture);

    subscriptionDetailCardClient.getSubscriptionDetail.mockReturnValue(of(second));
    component.reloadSubscriptionDetail();
    await stabilize(fixture);

    expect(component.getProductName()).toBe('Pro');
    expect(component.serviceStatus()).toBe(ServiceStatus.Success);
  });
});