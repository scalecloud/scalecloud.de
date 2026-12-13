import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { By } from '@angular/platform-browser';
import { describe, beforeEach, it, expect, vi } from 'vitest';

import { ConfirmCancelSubscription } from './confirm-cancel-subscription';

const mockDialogRef = { close: vi.fn() };
const confirmAction = vi.fn().mockResolvedValue(undefined);

describe('ConfirmCancelSubscription', () => {
  let component: ConfirmCancelSubscription;
  let fixture:   ComponentFixture<ConfirmCancelSubscription>;

  beforeEach(async () => {
    vi.clearAllMocks();

    await TestBed.configureTestingModule({
      imports: [ConfirmCancelSubscription],
      providers: [
        { provide: MatDialogRef, useValue: mockDialogRef },
        { provide: MAT_DIALOG_DATA, useValue: confirmAction },
      ],
    }).compileComponents();

    fixture   = TestBed.createComponent(ConfirmCancelSubscription);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  // ── Creation ───────────────────────────────────────────────────────────

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  // ── Content ────────────────────────────────────────────────────────────

  it('displays the confirmation question', () => {
    const paragraph = fixture.debugElement.query(By.css('mat-dialog-content p'));
    expect(paragraph.nativeElement.textContent.trim()).toBe(
      'Are you sure you want to cancel your subscription?'
    );
  });

  // ── Confirm button ─────────────────────────────────────────────────────

  describe('Cancel Subscription button', () => {
    it('closes the dialog with true when clicked', async () => {
      const button = fixture.debugElement.query(By.css('[data-testid="confirm-cancel-btn"] button'));
      button.nativeElement.click();
      await fixture.whenStable();
      expect(mockDialogRef.close).toHaveBeenCalledWith(true);
    });

    it('has the correct label', () => {
      const button = fixture.debugElement.query(By.css('[data-testid="confirm-cancel-btn"] button'));
      expect(button.nativeElement.querySelector('[aria-live="polite"]')?.textContent.trim())
        .toBe('Cancel Subscription');
    });
  });

  // ── Dismiss button ─────────────────────────────────────────────────────

  describe('Cancel button', () => {
    it('closes the dialog without a value when clicked', async () => {
      const button = fixture.debugElement.query(By.css('[data-testid="dismiss-btn"]'));
      button.nativeElement.click();
      await fixture.whenStable();
      expect(mockDialogRef.close).toHaveBeenCalled();
    });

    it('has the correct label', () => {
      const button = fixture.debugElement.query(By.css('[data-testid="dismiss-btn"]'));
      expect(button.nativeElement.textContent.trim()).toBe('Cancel');
    });
  });
});