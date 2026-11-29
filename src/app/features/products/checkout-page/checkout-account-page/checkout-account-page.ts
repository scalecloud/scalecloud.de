import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButton } from '@angular/material/button';
import { MatCard, MatCardActions, MatCardContent, MatCardHeader, MatCardTitle } from '@angular/material/card';
import { MatProgressBar } from '@angular/material/progress-bar';
import { Auth } from 'src/app/core/auth/auth';
import { Log } from 'src/app/core/logging/log';
import { CheckoutStepper, type CheckoutStepId } from '../checkout-stepper/checkout-stepper';

@Component({
  selector: 'app-checkout-account-page',
  templateUrl: './checkout-account-page.html',
  styleUrl: './checkout-account-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CheckoutStepper,
    MatButton,
    MatCard,
    MatCardActions,
    MatCardContent,
    MatCardHeader,
    MatCardTitle,
    MatProgressBar,
  ],
})
export class CheckoutAccountPage {
  private readonly auth = inject(Auth);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly log = inject(Log);

  readonly authResolved = this.auth.resolved;
  readonly isAuthenticated = this.auth.isAuthenticated;
  readonly user = this.auth.user;
  readonly continueLabel = computed(() => this.returnTo.startsWith('/checkout')
    ? 'Continue to payment'
    : 'Continue');

  private readonly returnTo = this.auth.resolveReturnTarget(
    this.route.snapshot.queryParamMap.get('returnUrl') ?? '/opencloud',
  );

  signIn(): void {
    this.auth.login(this.returnTo);
  }

  createAccount(): void {
    this.auth.register(this.returnTo);
  }

  continueToPayment(): void {
    const target = this.router.parseUrl(this.returnTo);
    if (this.returnTo.startsWith('/checkout')) {
      target.queryParams['step'] = 'payment';
    }

    void this.router.navigateByUrl(this.router.serializeUrl(target)).catch((error: unknown) =>
      this.log.error('Checkout continuation failed', error),
    );
  }

  goToStep(step: CheckoutStepId): void {
    if (step !== 'plan') {
      return;
    }

    const checkoutUrl = this.router.parseUrl(this.returnTo);
    const { quantity, allocationPlan } = checkoutUrl.queryParams;
    void this.router.navigate(['/opencloud'], {
      queryParams: {
        ...(typeof quantity === 'string' ? { quantity } : {}),
        ...(typeof allocationPlan === 'string' ? { allocationPlan } : {}),
      },
    }).catch((error: unknown) => this.log.error('Plan navigation failed', error));
  }
}
