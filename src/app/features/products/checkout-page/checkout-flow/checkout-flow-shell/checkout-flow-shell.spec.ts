import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DefaultUrlSerializer, Router } from '@angular/router';
import { EMPTY } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { Log } from 'src/app/core/logging/log';
import { CheckoutFlowShell } from './checkout-flow-shell';

const serializer = new DefaultUrlSerializer();

async function setup(url: string): Promise<{
  component: CheckoutFlowShell;
  fixture: ComponentFixture<CheckoutFlowShell>;
  router: {
    navigate: ReturnType<typeof vi.fn>;
    parseUrl: (url: string) => ReturnType<DefaultUrlSerializer['parse']>;
  };
}> {
  const router = {
    url,
    events: EMPTY,
    parseUrl: (url: string) => serializer.parse(url),
    createUrlTree: vi.fn((commands: string[], extras: { queryParams: Record<string, string> }) => {
      const query = new URLSearchParams(extras.queryParams).toString();
      return serializer.parse(`/${commands.join('/')}${query ? `?${query}` : ''}`);
    }),
    navigate: vi.fn().mockResolvedValue(true),
  };

  await TestBed.configureTestingModule({
    imports: [CheckoutFlowShell],
    providers: [
      { provide: Router, useValue: router },
      { provide: Log, useValue: { error: vi.fn() } },
    ],
  })
    .overrideComponent(CheckoutFlowShell, { set: { template: '' } })
    .compileComponents();

  const fixture = TestBed.createComponent(CheckoutFlowShell);
  fixture.detectChanges();
  return { component: fixture.componentInstance, fixture, router };
}

describe('CheckoutFlowShell', () => {
  it('derives the active step from the route', async () => {
    const { component } = await setup('/checkout?productID=prod_123&step=review');

    expect(component.currentStep()).toBe('review');
  });

  it('returns from Account to Plan with the current storage allocation', async () => {
    const returnUrl = '/checkout?productID=prod_123&quantity=2&allocationPlan=o1%2Cu1';
    const { component, router } = await setup(`/checkout/account?returnUrl=${encodeURIComponent(returnUrl)}`);

    component.goToStep('plan');

    expect(router.navigate).toHaveBeenCalledWith(['/opencloud'], {
      queryParams: { productID: 'prod_123', quantity: '2', allocationPlan: 'o1,u1' },
    });
  });

  it('navigates backward from Review to Payment or Account', async () => {
    const { component, router } = await setup(
      '/checkout?productID=prod_123&quantity=2&allocationPlan=o1%2Cu1&step=review',
    );

    component.goToStep('payment');
    expect(router.navigate).toHaveBeenCalledWith(['/checkout'], {
      queryParams: {
        productID: 'prod_123',
        quantity: '2',
        allocationPlan: 'o1,u1',
        step: 'payment',
      },
    });

    component.goToStep('account');
    const navigation = vi.mocked(router.navigate).mock.calls[1];
    expect(navigation?.[0]).toEqual(['/checkout/account']);
    const returnUrl = navigation?.[1]?.queryParams?.['returnUrl'];
    expect(typeof returnUrl).toBe('string');
    expect(serializer.parse(returnUrl as string).queryParams).toEqual({
      productID: 'prod_123',
      quantity: '2',
      allocationPlan: 'o1,u1',
    });
  });
});
