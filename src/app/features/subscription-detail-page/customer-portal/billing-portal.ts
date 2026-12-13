import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { MatCard, MatCardHeader, MatCardTitle, MatCardSubtitle, MatCardContent, MatCardActions } from '@angular/material/card';
import { MatDivider } from '@angular/material/divider';
import { MatList, MatListItem, MatListItemIcon } from '@angular/material/list';
import { MatIcon } from '@angular/material/icon';
import { Auth } from 'src/app/core/auth/auth';
import { Log } from 'src/app/core/logging/log';
import { BillingPortalClient } from './billing-portal-client';
import { AsyncButton } from 'src/app/shared/async-button/async-button';
import { firstValueFrom } from 'rxjs';

@Component({
    selector: 'app-billing-portal',
    templateUrl: './billing-portal.html',
    styleUrls: ['./billing-portal.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [MatCard, MatCardHeader, MatCardTitle, MatCardSubtitle, MatDivider, MatCardContent, MatList, MatListItem, MatListItemIcon, MatIcon, MatCardActions, AsyncButton]
})
export class BillingPortal {
  private readonly auth = inject(Auth);
  private readonly billingPortal = inject(BillingPortalClient);
  private readonly log = inject(Log);

  readonly openBillingPortal = async (): Promise<void> => {
    try {
      const billingPortal = await firstValueFrom(this.billingPortal.getBillingPortal());
      if (billingPortal == null) {
        throw new Error('Billing portal URL was not returned.');
      }
      window.open(billingPortal.url, '_blank', 'noopener');
    } catch (error: unknown) {
      this.log.error('BillingPortalComponent.openBillingPortal failed', error);
      throw error;
    }
  };
}
