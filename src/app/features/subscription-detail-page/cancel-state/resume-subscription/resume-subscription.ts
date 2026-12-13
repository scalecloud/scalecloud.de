import { ChangeDetectionStrategy, Component, DestroyRef, inject, output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { ActivatedRoute } from '@angular/router';
import { ConfirmResumeSubscription } from './confirm-resume-subscription/confirm-resume-subscription';
import { ISubscriptionResumeReply, ISubscriptionResumeRequest } from './subscription-resume';
import { Log } from 'src/app/core/logging/log';
import { SnackBar } from 'src/app/core/snackbar/snack-bar';
import { ResumeSubscriptionClient } from './resume-subscription-client';
import { firstValueFrom } from 'rxjs';

@Component({
  selector: 'app-resume-subscription',
  templateUrl: './resume-subscription.html',
  styleUrls: ['./resume-subscription.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButton, MatIcon],
})
export class ResumeSubscription {
  private readonly resumeSubscriptionClient = inject(ResumeSubscriptionClient);
  private readonly log = inject(Log);
  private readonly snackBar = inject(SnackBar);
  private readonly route = inject(ActivatedRoute);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);

  readonly reloadSubscriptionDetail = output<void>();

  openConfirmDialog(): void {
    this.dialog.open(ConfirmResumeSubscription, { data: this.resumeSubscription });
  }

  readonly resumeSubscription = async (): Promise<void> => {
    const subscriptionID = this.route.snapshot.paramMap.get('subscriptionID');

    if (subscriptionID == null) {
      this.log.error('ResumeSubscriptionComponent.resumeSubscription: id is null');
      throw new Error('Subscription ID is missing.');
    }

    const request: ISubscriptionResumeRequest = { subscriptionID };

    try {
      const reply: ISubscriptionResumeReply = await firstValueFrom(
        this.resumeSubscriptionClient.resumeSubscription(request).pipe(takeUntilDestroyed(this.destroyRef)),
      );
      if (reply == null) {
        throw new Error('Resume response was empty.');
      }
      if (reply.cancel_at_period_end) {
        this.snackBar.error('Your Subscription is still canceled.');
        throw new Error('Subscription remains scheduled for cancellation.');
      }
      this.snackBar.info('Your Subscription has been resumed.');
      this.reloadSubscriptionDetail.emit();
    } catch (error: unknown) {
      this.log.error('ResumeSubscriptionComponent.resumeSubscription failed', error);
      throw error;
    }
  };
}