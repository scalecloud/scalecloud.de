import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { of } from 'rxjs';
import { ISubscriptionResumeReply } from './subscription-resume';
import { Log } from 'src/app/core/logging/log';
import { SnackBar } from 'src/app/core/snackbar/snack-bar';
import { ResumeSubscription } from './resume-subscription';
import { ResumeSubscriptionClient } from './resume-subscription-client';

const SUBSCRIPTION_ID = 'sub_123';
const makeReply = (cancel_at_period_end: boolean): ISubscriptionResumeReply => ({
  subscriptionID: SUBSCRIPTION_ID,
  cancel_at_period_end,
});

describe('ResumeSubscription', () => {
  let component: ResumeSubscription;
  let fixture: ComponentFixture<ResumeSubscription>;
  let dialog: { open: ReturnType<typeof vi.fn> };
  let resumeSubscriptionClient: { resumeSubscription: ReturnType<typeof vi.fn> };
  let log: { error: ReturnType<typeof vi.fn> };
  let snackBar: { info: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    vi.clearAllMocks();
    dialog = { open: vi.fn() };
    resumeSubscriptionClient = { resumeSubscription: vi.fn().mockReturnValue(of(makeReply(false))) };
    log = { error: vi.fn() };
    snackBar = { info: vi.fn(), error: vi.fn() };

    TestBed.configureTestingModule({
      imports: [ResumeSubscription],
      providers: [
        { provide: MatDialog, useValue: dialog },
        { provide: ResumeSubscriptionClient, useValue: resumeSubscriptionClient },
        { provide: Log, useValue: log },
        { provide: SnackBar, useValue: snackBar },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: { get: vi.fn().mockReturnValue(SUBSCRIPTION_ID) } } },
        },
      ],
    });

    fixture = TestBed.createComponent(ResumeSubscription);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('passes the async resume action to the confirmation dialog', async () => {
    component.openConfirmDialog();
    const config = dialog.open.mock.calls.at(-1)?.[1] as { data: () => Promise<void> };
    await config.data();
    expect(resumeSubscriptionClient.resumeSubscription).toHaveBeenCalledWith({
      subscriptionID: SUBSCRIPTION_ID,
    });
  });

  it('shows success and refreshes the subscription details after resuming', async () => {
    const emitSpy = vi.spyOn(component.reloadSubscriptionDetail, 'emit');
    await component.resumeSubscription();
    expect(snackBar.info).toHaveBeenCalledWith('Your Subscription has been resumed.');
    expect(emitSpy).toHaveBeenCalledOnce();
  });

  it('rejects when the subscription remains scheduled for cancellation', async () => {
    resumeSubscriptionClient.resumeSubscription.mockReturnValueOnce(of(makeReply(true)));
    const emitSpy = vi.spyOn(component.reloadSubscriptionDetail, 'emit');
    await expect(component.resumeSubscription()).rejects.toThrow('Subscription remains scheduled for cancellation.');
    expect(snackBar.error).toHaveBeenCalledWith('Your Subscription is still canceled.');
    expect(emitSpy).not.toHaveBeenCalled();
  });

  it('rejects when the subscription ID is missing', async () => {
    TestBed.inject(ActivatedRoute).snapshot.paramMap.get = vi.fn().mockReturnValue(null);
    await expect(component.resumeSubscription()).rejects.toThrow('Subscription ID is missing.');
    expect(log.error).toHaveBeenCalled();
    expect(resumeSubscriptionClient.resumeSubscription).not.toHaveBeenCalled();
  });
});
