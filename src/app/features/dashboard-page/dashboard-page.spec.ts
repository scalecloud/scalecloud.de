import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DashboardPage } from './dashboard-page';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { SubscriptionOverviewClient } from './subscription-overview/subscription-overview-client';
import { LastCountStore } from './subscription-overview/last-count/last-count-store';
import { ServiceStatus } from 'src/app/shared/client-status';
import { of, throwError } from 'rxjs';
import { provideRouter } from '@angular/router';
import { Log } from 'src/app/core/logging/log';
import { SnackBar } from 'src/app/core/snackbar/snack-bar';
import { SubscriptionNavigationClient } from 'src/app/core/subscription-navigation/subscription-navigation-client';
import { SubscriptionOverviewModel } from './subscription-overview/subscription-overview-model';

const mockSubscriptions: SubscriptionOverviewModel[] = [
  {
    id: '1',
    active: true,
    subscriptionStatus: 'active',
    cancelAtPeriodEnd: false,
    productName: 'Product A',
    productType: 'Type A',
    canEditCustomName: true,
    storageAmount: 100,
    subscriptionQuantity: 5,
    userCount: 5,
    spaceCount: 0,
  },
  {
    id: '2',
    active: false,
    subscriptionStatus: 'canceled',
    cancelAtPeriodEnd: false,
    productName: 'Product B',
    productType: 'Type B',
    canEditCustomName: false,
    storageAmount: 200,
    subscriptionQuantity: 10,
    userCount: 10,
    spaceCount: 0,
  },
];

const subscriptionOverviewClientMock = {
  getSubscriptionsOverview: vi.fn().mockReturnValue(of(mockSubscriptions)),
};

const logMock = {
  error: vi.fn(),
};

const lastSubscriptionOverviewCount = { value: 2 };
const lastCountStoreMock = {
  get getLastSubscriptionOverviewCount() {
    return lastSubscriptionOverviewCount.value;
  },
  set setLastSubscriptionOverviewCount(value: number) {
    lastSubscriptionOverviewCount.value = value;
  },
};

const snackBarMock = {
  show: vi.fn(),
  info: vi.fn(),
  error: vi.fn(),
};

const subscriptionNavigationMock = {
  updateCustomName: vi.fn().mockReturnValue(of({ success: true })),
};

describe('DashboardPage', () => {
  let component: DashboardPage;
  let fixture: ComponentFixture<DashboardPage>;

  beforeEach(async () => {
    vi.clearAllMocks();
    subscriptionOverviewClientMock.getSubscriptionsOverview.mockReturnValue(of(mockSubscriptions));
    subscriptionNavigationMock.updateCustomName.mockReturnValue(of({ success: true }));

    await TestBed.configureTestingModule({
      imports: [DashboardPage],
      providers: [
        provideRouter([]),
        { provide: SubscriptionOverviewClient, useValue: subscriptionOverviewClientMock },
        { provide: Log, useValue: logMock },
        { provide: LastCountStore, useValue: lastCountStoreMock },
        { provide: SnackBar, useValue: snackBarMock },
        { provide: SubscriptionNavigationClient, useValue: subscriptionNavigationMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(DashboardPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should reach Success status after loading', async () => {
    await fixture.whenStable();
    expect(component.serviceStatus()).toBe(ServiceStatus.Success);
  });

  it('should populate reply with subscriptions', async () => {
    await fixture.whenStable();
    expect(component.reply()).toEqual(mockSubscriptions);
  });

  it('shows an empty state when no visible subscriptions are returned', async () => {
    subscriptionOverviewClientMock.getSubscriptionsOverview.mockReturnValue(of([]));
    fixture = TestBed.createComponent(DashboardPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('No active subscriptions to show.');
  });

  it('should produce the correct number of skeleton items', () => {
    expect(component.skeletonItems().length).toBe(lastCountStoreMock.getLastSubscriptionOverviewCount);
  });

  it('should set Error status when getSubscriptionsOverview fails', async () => {
    subscriptionOverviewClientMock.getSubscriptionsOverview.mockReturnValue(
      throwError(() => new Error('API error'))
    );

    fixture = TestBed.createComponent(DashboardPage);
    component = fixture.componentInstance;
    await fixture.whenStable();

    expect(component.serviceStatus()).toBe(ServiceStatus.Error);
    expect(logMock.error).toHaveBeenCalledWith(
      expect.stringContaining('getSubscriptionsOverview failed')
    );
  });

  it('updates the custom subscription name after saving it', async () => {
    await component.updateSubscriptionCustomName({ subscriptionID: '1', customName: '  Personal  ' });
    await fixture.whenStable();

    expect(subscriptionNavigationMock.updateCustomName).toHaveBeenCalledWith({
      subscriptionID: '1',
      customName: '  Personal  ',
    });
    expect(component.reply()[0].customName).toBe('Personal');
  });

  it('does not submit a custom-name change for a non-admin subscription member', async () => {
    await expect(component.updateSubscriptionCustomName({ subscriptionID: '2', customName: 'Not allowed' }))
      .rejects.toThrow('Custom subscription name cannot be updated.');
    expect(subscriptionNavigationMock.updateCustomName).not.toHaveBeenCalled();
  });
});