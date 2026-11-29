import { BreakpointObserver } from '@angular/cdk/layout';
import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatStepperModule } from '@angular/material/stepper';
import { map } from 'rxjs';

type StepperOrientation = 'horizontal' | 'vertical';
export type CheckoutStepId = 'plan' | 'account' | 'payment' | 'review';

interface CheckoutStep {
  id: CheckoutStepId;
  label: string;
}

@Component({
  selector: 'app-checkout-stepper',
  templateUrl: './checkout-stepper.html',
  styleUrl: './checkout-stepper.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatStepperModule],
})
export class CheckoutStepper {
  private readonly breakpointObserver = inject(BreakpointObserver);

  readonly currentStep = input.required<CheckoutStepId>();
  readonly stepSelected = output<CheckoutStepId>();
  readonly steps: CheckoutStep[] = [
    { id: 'plan', label: 'Plan' },
    { id: 'account', label: 'Account' },
    { id: 'payment', label: 'Payment' },
    { id: 'review', label: 'Review' },
  ];
  readonly selectedIndex = computed(() => {
    const index = this.steps.findIndex(step => step.id === this.currentStep());
    return Math.max(index, 0);
  });
  readonly orientation = toSignal(
    this.breakpointObserver.observe('(max-width: 36rem)').pipe(
      map(({ matches }): StepperOrientation => matches ? 'vertical' : 'horizontal'),
    ),
    { initialValue: 'horizontal' },
  );

  onSelectionChange(selectedIndex: number): void {
    if (selectedIndex < this.selectedIndex()) {
      const step = this.steps[selectedIndex];
      if (step) {
        this.stepSelected.emit(step.id);
      }
    }
  }
}
