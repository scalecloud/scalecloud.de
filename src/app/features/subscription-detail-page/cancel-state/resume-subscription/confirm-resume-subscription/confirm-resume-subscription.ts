import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { CdkScrollable } from '@angular/cdk/scrolling';
import { MAT_DIALOG_DATA, MatDialogContent, MatDialogActions, MatDialogClose, MatDialogRef } from '@angular/material/dialog';
import { MatButton } from '@angular/material/button';
import { AsyncButton } from 'src/app/shared/async-button/async-button';

@Component({
    selector: 'app-confirm-resume-subscription',
    templateUrl: './confirm-resume-subscription.html',
    styleUrls: ['./confirm-resume-subscription.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [CdkScrollable, MatDialogContent, MatDialogActions, MatButton, MatDialogClose, AsyncButton]
})

export class ConfirmResumeSubscription {
  private readonly confirmAction = inject<() => Promise<void>>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<ConfirmResumeSubscription>);

  readonly confirm = async (): Promise<void> => {
    await this.confirmAction();
    this.dialogRef.close(true);
  };
}
