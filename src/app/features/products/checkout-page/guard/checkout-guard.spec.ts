import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, convertToParamMap, provideRouter } from '@angular/router';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { Auth } from 'src/app/core/auth/auth';
import { checkoutGuard } from './checkout-guard';

const authMock = {
  ensureAuthenticated: vi.fn(),
};

const MOCK_URL = '/checkout/summary';

function runGuard(url = MOCK_URL): Promise<boolean | UrlTree> {
  return TestBed.runInInjectionContext(() => {
    const router = TestBed.inject(Router);
    const route = { queryParamMap: convertToParamMap(router.parseUrl(url).queryParams) };
    return checkoutGuard(route as ActivatedRouteSnapshot, { url } as RouterStateSnapshot) as Promise<boolean | UrlTree>;
  });
}

describe('checkoutGuard', () => {
  let router: Router;

  beforeEach(() => {
    vi.clearAllMocks();
    authMock.ensureAuthenticated.mockResolvedValue(false);

    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: Auth, useValue: authMock }],
    });
    router = TestBed.inject(Router);
  });

  it('sends an unauthenticated user to the account choice step with the attempted URL', async () => {
    const result = await runGuard();

    expect(result).toBeInstanceOf(UrlTree);
    expect(router.serializeUrl(result as UrlTree)).toBe(`/checkout/account?returnUrl=${encodeURIComponent(MOCK_URL)}`);
  });

  it('sends an authenticated user to Account before checkout', async () => {
    authMock.ensureAuthenticated.mockResolvedValue(true);

    const result = await runGuard();

    expect(result).toBeInstanceOf(UrlTree);
    expect(router.serializeUrl(result as UrlTree)).toBe(`/checkout/account?returnUrl=${encodeURIComponent(MOCK_URL)}`);
  });

  it('allows an authenticated user to continue after completing the Account step', async () => {
    authMock.ensureAuthenticated.mockResolvedValue(true);

    expect(await runGuard('/checkout?productID=prod_123&quantity=2&step=payment')).toBe(true);
    expect(await runGuard('/checkout?productID=prod_123&quantity=2&step=review')).toBe(true);
  });

  it('preserves query parameters in the attempted checkout URL', async () => {
    const target = '/checkout?productID=prod_123&quantity=2';
    const result = await runGuard(target);

    expect(router.serializeUrl(result as UrlTree)).toBe(`/checkout/account?returnUrl=${encodeURIComponent(target)}`);
  });
});