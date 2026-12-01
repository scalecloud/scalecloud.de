import { Routes } from '@angular/router';
import { checkoutGuard } from './guard/checkout-guard';

const loadCheckoutStepper = () =>
  import('./checkout-flow/checkout-stepper/checkout-stepper').then((module) => module.CheckoutStepper);

export const checkoutRoutes: Routes = [
  {
    path: 'checkout',
    loadComponent: loadCheckoutStepper,
    children: [
      { path: 'account', children: [] },
      { path: '', pathMatch: 'full', canActivate: [checkoutGuard], children: [] },
    ],
  },
];
