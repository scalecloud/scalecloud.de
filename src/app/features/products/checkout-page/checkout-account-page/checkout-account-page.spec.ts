import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { Auth } from 'src/app/core/auth/auth';
import { Log } from 'src/app/core/logging/log';
import { CheckoutAccountPage } from './checkout-account-page';

describe('CheckoutAccountPage', () => {
  let fixture: ComponentFixture<CheckoutAccountPage>;
  let auth: {
    login: ReturnType<typeof vi.fn>;
    register: ReturnType<typeof vi.fn>;
    resolveReturnTarget: ReturnType<typeof vi.fn>;
    resolved: ReturnType<typeof signal<boolean>>;
    isAuthenticated: ReturnType<typeof signal<boolean>>;
    user: ReturnType<typeof signal<{ email: string } | null>>;
  };
  let router: Router;

  beforeEach(async () => {
    auth = {
      login: vi.fn(),
      register: vi.fn(),
      resolveReturnTarget: vi.fn((url: string) => url),
      resolved: signal(true),
      isAuthenticated: signal(false),
      user: signal(null),
    };
    await TestBed.configureTestingModule({
      imports: [CheckoutAccountPage],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: convertToParamMap({
                returnUrl: '/checkout?productID=prod_123&quantity=2&allocationPlan=o1%2Cu2',
              }),
            },
          },
        },
        { provide: Auth, useValue: auth },
        { provide: Log, useValue: { error: vi.fn() } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CheckoutAccountPage);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    fixture.detectChanges();
  });

  it('starts sign-in with the checkout return URL', () => {
    fixture.nativeElement.querySelector('.account-content mat-card-actions button').click();

    expect(auth.login).toHaveBeenCalledWith('/checkout?productID=prod_123&quantity=2&allocationPlan=o1%2Cu2');
  });

  it('starts registration with the checkout return URL', () => {
    fixture.nativeElement.querySelectorAll('.account-content mat-card-actions button')[1].click();

    expect(auth.register).toHaveBeenCalledWith('/checkout?productID=prod_123&quantity=2&allocationPlan=o1%2Cu2');
  });

  it('keeps the signed-in account step and continues to checkout', () => {
    auth.isAuthenticated.set(true);
    auth.user.set({ email: 'person@example.com' });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('person@example.com');
    fixture.nativeElement.querySelector('.account-content mat-card-actions button').click();

    const target = vi.mocked(router.navigateByUrl).mock.calls[0]?.[0];
    expect(typeof target).toBe('string');
    expect(router.parseUrl(target as string).queryParams).toEqual({
      productID: 'prod_123',
      quantity: '2',
      allocationPlan: 'o1,u2',
      step: 'payment',
    });
  });

  it('returns to the selected plan when Plan is clicked', () => {
    fixture.componentInstance.goToStep('plan');

    expect(router.navigate).toHaveBeenCalledWith(['/opencloud'], {
      queryParams: { quantity: '2', allocationPlan: 'o1,u2' },
    });
  });
});
