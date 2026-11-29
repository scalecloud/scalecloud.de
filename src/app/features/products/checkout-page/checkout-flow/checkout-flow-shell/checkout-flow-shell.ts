import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Params, Router, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { Log } from 'src/app/core/logging/log';
import { CheckoutStepper, CheckoutStepId } from '../checkout-stepper/checkout-stepper';

const STEPS: CheckoutStepId[] = ['plan', 'account', 'payment', 'review'];

@Component({
  selector: 'app-checkout-flow-shell',
  templateUrl: './checkout-flow-shell.html',
  styleUrl: './checkout-flow-shell.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CheckoutStepper, RouterOutlet],
})
export class CheckoutFlowShell {
  private readonly router = inject(Router);
  private readonly log = inject(Log);

  readonly currentStep = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map(event => this.stepForUrl(event.urlAfterRedirects)),
    ),
    { initialValue: this.stepForUrl(this.router.url) },
  );

  goToStep(step: CheckoutStepId): void {
    const currentIndex = STEPS.indexOf(this.currentStep());
    const selectedIndex = STEPS.indexOf(step);
    if (selectedIndex < 0 || selectedIndex >= currentIndex) {
      return;
    }

    const queryParams = this.orderQueryParams();
    if (step === 'plan') {
      void this.router.navigate(['/opencloud'], { queryParams }).catch((error: unknown) =>
        this.log.error('Plan navigation failed', error),
      );
      return;
    }

    if (step === 'account') {
      const returnUrl = this.router.createUrlTree(['/checkout'], { queryParams }).toString();
      void this.router.navigate(['/checkout/account'], { queryParams: { returnUrl } }).catch((error: unknown) =>
        this.log.error('Account navigation failed', error),
      );
      return;
    }

    if (step === 'payment') {
      void this.router.navigate(['/checkout'], {
        queryParams: { ...queryParams, step: 'payment' },
      }).catch((error: unknown) => this.log.error('Payment navigation failed', error));
    }
  }

  private stepForUrl(url: string): CheckoutStepId {
    const urlTree = this.router.parseUrl(url);
    const segments = urlTree.root.children['primary']?.segments.map(segment => segment.path) ?? [];

    if (segments[0] === 'opencloud') {
      return 'plan';
    }
    if (segments[0] === 'checkout' && segments[1] === 'account') {
      return 'account';
    }
    if (segments[0] === 'checkout' && urlTree.queryParams['step'] === 'review') {
      return 'review';
    }
    return 'payment';
  }

  private orderQueryParams(): Params {
    const queryParams = this.router.parseUrl(this.router.url).queryParams;
    const returnUrl = queryParams['returnUrl'];
    const orderParams = typeof returnUrl === 'string'
      ? this.router.parseUrl(returnUrl).queryParams
      : queryParams;

    return {
      ...(orderParams['productID'] ? { productID: orderParams['productID'] } : {}),
      ...(orderParams['quantity'] ? { quantity: orderParams['quantity'] } : {}),
      ...(orderParams['allocationPlan'] ? { allocationPlan: orderParams['allocationPlan'] } : {}),
    };
  }
}
