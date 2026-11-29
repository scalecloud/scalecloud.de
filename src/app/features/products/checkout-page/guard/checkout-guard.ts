import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Auth } from '../../../../core/auth/auth';

export const checkoutGuard: CanActivateFn = async (route, state) => {
  const auth = inject(Auth);
  const router = inject(Router);
  const step = route.queryParamMap.get('step');
  const accountStepCompleted = step === 'payment' || step === 'review';

  if (await auth.ensureAuthenticated() && accountStepCompleted) {
    return true;
  }

  return router.createUrlTree(['/checkout/account'], {
    queryParams: { returnUrl: state.url },
  });
};