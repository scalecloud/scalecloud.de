import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { SubscriptionCancelReply } from './subscription-cancel-request-model';
import { Auth } from 'src/app/core/auth/auth';
import { Log } from 'src/app/core/logging/log';
import { SnackBar } from 'src/app/core/snackbar/snack-bar';
import { CancelSubscription } from './cancel-subscription';
import { CancelSubscriptionClient } from './cancel-subscription-client';

const SUBSCRIPTION_ID = 'sub-abc-123';
const mockActivatedRoute = {
  snapshot: { paramMap: { get: vi.fn().mockReturnValue(SUBSCRIPTION_ID) } },
};
const mockLog = { error: vi.fn(), info: vi.fn() };
const mockSnackBar = { info: vi.fn(), error: vi.fn() };
const mockCancelSubscriptionClient = { cancelSubscription: vi.fn() };
const mockDialog = { open: vi.fn() };
const MOCK_REPLY: SubscriptionCancelReply = {
  subscriptionID: SUBSCRIPTION_ID,
  cancel_at_period_end: true,
  cancel_at: 1893456000,
};

describe('CancelSubscription', () => {
  let component: CancelSubscription;
  let fixture: ComponentFixture<CancelSubscription>;

  beforeEach(async () => {
    vi.clearAllMocks();
    mockCancelSubscriptionClient.cancelSubscription.mockReturnValue(of(MOCK_REPLY));

    await TestBed.configureTestingModule({
      imports: [CancelSubscription],
      providers: [
        { provide: ActivatedRoute, useValue: mockActivatedRoute },
        { provide: Auth, useValue: {} },
        { provide: CancelSubscriptionClient, useValue: mockCancelSubscriptionClient },
        { provide: Log, useValue: mockLog },
        { provide: SnackBar, useValue: mockSnackBar },
        { provide: MatDialog, useValue: mockDialog },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CancelSubscription);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('passes the async cancellation action to the confirmation dialog', async () => {
    component.openConfirmDialog();
    expect(mockDialog.open).toHaveBeenCalled();
    const config = mockDialog.open.mock.calls.at(-1)?.[1] as { data: () => Promise<void> };
    await config.data();
    expect(mockCancelSubscriptionClient.cancelSubscription).toHaveBeenCalledWith({
      subscriptionID: SUBSCRIPTION_ID,
    });
  });

  it('shows the cancellation date and refreshes subscription details', async () => {
    const emit = vi.spyOn(component.reloadSubscriptionDetail, 'emit');
    await component.cancelSubscription();
    expect(mockSnackBar.info).toHaveBeenCalledWith(
      `Your Subscription will cancel at: ${new Date(MOCK_REPLY.cancel_at * 1000)}`,
    );
    expect(emit).toHaveBeenCalledOnce();
  });

  it('rejects when cancellation is not confirmed by the backend', async () => {
    mockCancelSubscriptionClient.cancelSubscription.mockReturnValueOnce(of({
      ...MOCK_REPLY,
      cancel_at_period_end: false,
    }));
    await expect(component.cancelSubscription()).rejects.toThrow('Subscription cancellation was not confirmed.');
    expect(mockSnackBar.error).toHaveBeenCalledWith('Could not cancel your subscription. Please try again.');
  });

  it('rejects and logs when the subscription ID is missing', async () => {
    mockActivatedRoute.snapshot.paramMap.get.mockReturnValueOnce(null);
    await expect(component.cancelSubscription()).rejects.toThrow('Subscription ID is missing.');
    expect(mockLog.error).toHaveBeenCalled();
    expect(mockCancelSubscriptionClient.cancelSubscription).not.toHaveBeenCalled();
  });
});
