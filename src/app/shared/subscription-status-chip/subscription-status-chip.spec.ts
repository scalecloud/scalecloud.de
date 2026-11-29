import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { SubscriptionStatusChip } from './subscription-status-chip';

describe('SubscriptionStatusChip', () => {
  let fixture: ComponentFixture<SubscriptionStatusChip>;

  it('renders the active label and style', async () => {
    await TestBed.configureTestingModule({ imports: [SubscriptionStatusChip] }).compileComponents();
    fixture = TestBed.createComponent(SubscriptionStatusChip);
    fixture.componentRef.setInput('status', 'active');
    fixture.detectChanges();

    const chip = fixture.nativeElement.querySelector('mat-chip');
    expect(chip.textContent.trim()).toBe('Active');
    expect(chip.classList.contains('status-chip--success')).toBe(true);
  });

  it('renders distinct colors for common Stripe subscription statuses', async () => {
    await TestBed.configureTestingModule({ imports: [SubscriptionStatusChip] }).compileComponents();
    fixture = TestBed.createComponent(SubscriptionStatusChip);
    const cases = [
      { status: 'trialing', label: 'Trialing', tone: 'info' },
      { status: 'past_due', label: 'Past due', tone: 'warning' },
      { status: 'canceled', label: 'Canceled', tone: 'danger' },
      { status: 'unpaid', label: 'Unpaid', tone: 'danger' },
      { status: 'incomplete', label: 'Incomplete', tone: 'neutral' },
      { status: 'incomplete_expired', label: 'Incomplete expired', tone: 'danger' },
      { status: 'paused', label: 'Paused', tone: 'neutral' },
      { status: 'custom_status', label: 'Custom Status', tone: 'neutral' },
    ];

    for (const { status, label, tone } of cases) {
      fixture.componentRef.setInput('status', status);
      fixture.detectChanges();
      const chip = fixture.nativeElement.querySelector('mat-chip');
      expect(chip.textContent.trim()).toBe(label);
      expect(chip.classList.contains(`status-chip--${tone}`)).toBe(true);
    }
  });

  it('labels an active subscription scheduled to cancel', async () => {
    await TestBed.configureTestingModule({ imports: [SubscriptionStatusChip] }).compileComponents();
    fixture = TestBed.createComponent(SubscriptionStatusChip);
    fixture.componentRef.setInput('status', 'active');
    fixture.componentRef.setInput('cancelAtPeriodEnd', true);
    fixture.detectChanges();

    const chip = fixture.nativeElement.querySelector('mat-chip');
    expect(chip.textContent.trim()).toBe('Canceling');
    expect(chip.classList.contains('status-chip--warning')).toBe(true);
  });
});
