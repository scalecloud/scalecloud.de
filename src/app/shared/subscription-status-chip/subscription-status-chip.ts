import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatChip } from '@angular/material/chips';

type StatusTone = 'success' | 'info' | 'warning' | 'danger' | 'neutral';

const SUBSCRIPTION_STATUSES: Record<string, { label: string; tone: StatusTone }> = {
  active: { label: 'Active', tone: 'success' },
  trialing: { label: 'Trialing', tone: 'info' },
  past_due: { label: 'Past due', tone: 'warning' },
  canceled: { label: 'Canceled', tone: 'danger' },
  unpaid: { label: 'Unpaid', tone: 'danger' },
  incomplete: { label: 'Incomplete', tone: 'neutral' },
  incomplete_expired: { label: 'Incomplete expired', tone: 'danger' },
  paused: { label: 'Paused', tone: 'neutral' },
};

@Component({
  selector: 'app-subscription-status-chip',
  templateUrl: './subscription-status-chip.html',
  styleUrl: './subscription-status-chip.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatChip],
})
export class SubscriptionStatusChip {
  readonly status = input.required<string>();
  readonly cancelAtPeriodEnd = input(false);
  readonly presentation = computed(() => {
    const status = this.status().toLowerCase();
    if (this.cancelAtPeriodEnd() && (status === 'active' || status === 'trialing')) {
      return { label: 'Canceling', tone: 'warning' as const };
    }

    return SUBSCRIPTION_STATUSES[status] ?? {
      label: status.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()) || 'Unknown',
      tone: 'neutral' as const,
    };
  });
}
