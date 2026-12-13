import { Component, ChangeDetectionStrategy, inject, output } from '@angular/core';
import { CancelSubscriptionClient } from './cancel-subscription-client';
import { ActivatedRoute } from '@angular/router';
import { SubscriptionCancelReply, SubscriptionCancelRequest } from './subscription-cancel-request-model';
import { MatDialog } from '@angular/material/dialog';
import { ConfirmCancelSubscription } from './confirm-cancel-subscription/confirm-cancel-subscription';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { Auth } from 'src/app/core/auth/auth';
import { Log } from 'src/app/core/logging/log';
import { SnackBar } from 'src/app/core/snackbar/snack-bar';
import { firstValueFrom } from 'rxjs';

@Component({
  selector: 'app-cancel-subscription',
  templateUrl: './cancel-subscription.html',
  styleUrl: './cancel-subscription.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButton, MatIcon],
})
export class CancelSubscription {
  private readonly auth = inject(Auth);
  private readonly cancelSubscriptionClient = inject(CancelSubscriptionClient);
  private readonly log = inject(Log);
  private readonly snackBar = inject(SnackBar);
  private readonly route = inject(ActivatedRoute);
  private readonly dialog = inject(MatDialog);


  readonly reloadSubscriptionDetail = output<void>();

  openConfirmDialog(): void {
    this.dialog.open(ConfirmCancelSubscription, { data: this.cancelSubscription });
  }

  readonly cancelSubscription = async (): Promise<void> => {
    const subscriptionID = this.route.snapshot.paramMap.get('subscriptionID');
    if (!subscriptionID) {
      const error = new Error('Subscription ID is missing.');
      this.log.error('CancelSubscriptionComponent.cancelSubscription: id is null');
      throw error;
    }

    const request: SubscriptionCancelRequest = { subscriptionID };

    try {
      const reply: SubscriptionCancelReply = await firstValueFrom(this.cancelSubscriptionClient.cancelSubscription(request));
      if (!reply) {
        throw new Error('Cancellation response was empty.');
      }
      if (!reply.cancel_at_period_end) {
        throw new Error('Subscription cancellation was not confirmed.');
      }
      const date = new Date(reply.cancel_at * 1000);
      this.snackBar.info(`Your Subscription will cancel at: ${date}`);
      this.reloadSubscriptionDetail.emit();
    } catch (error: unknown) {
      this.log.error('CancelSubscriptionComponent.cancelSubscription failed', error);
      this.snackBar.error('Could not cancel your subscription. Please try again.');
      throw error;
    }
  };
}