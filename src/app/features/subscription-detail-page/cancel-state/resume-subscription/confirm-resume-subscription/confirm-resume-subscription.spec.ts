import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';

import { ConfirmResumeSubscription } from './confirm-resume-subscription';
import { describe, beforeEach, it, expect, vi } from 'vitest';

describe('ConfirmResumeSubscription', () => {
  let component: ConfirmResumeSubscription;
  let fixture: ComponentFixture<ConfirmResumeSubscription>;

  beforeEach(() => {
    const dialogRef = { close: vi.fn() };
    const confirmAction = vi.fn().mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      imports: [ConfirmResumeSubscription],
      providers: [
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: MAT_DIALOG_DATA, useValue: confirmAction },
      ],
    });
    fixture = TestBed.createComponent(ConfirmResumeSubscription);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
