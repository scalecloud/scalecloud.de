import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, beforeEach, it, expect } from 'vitest';
import { CheckoutStepper } from './checkout-stepper';

describe('CheckoutStepper', () => {
  let fixture: ComponentFixture<CheckoutStepper>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CheckoutStepper],
    }).compileComponents();

    fixture = TestBed.createComponent(CheckoutStepper);
    fixture.componentRef.setInput('currentStep', 'payment');
    fixture.detectChanges();
  });

  it('keeps Account visible and marks it complete after checkout begins', () => {
    const component = fixture.componentInstance;

    expect(component.steps.map(step => step.id)).toEqual(['plan', 'account', 'payment', 'review']);
    expect(component.selectedIndex()).toBe(2);

    fixture.componentRef.setInput('currentStep', 'review');
    fixture.detectChanges();

    expect(component.steps.map(step => step.id)).toContain('account');
    expect(component.selectedIndex()).toBe(3);
  });

  it('emits earlier steps for backward navigation only', () => {
    const component = fixture.componentInstance;
    const selectedSteps: string[] = [];
    component.stepSelected.subscribe(step => selectedSteps.push(step));

    component.onSelectionChange(0);
    component.onSelectionChange(3);

    expect(selectedSteps).toEqual(['plan']);
  });
});
