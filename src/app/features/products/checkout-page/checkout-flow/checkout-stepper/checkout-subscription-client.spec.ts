import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, beforeEach, afterEach, it, expect } from 'vitest';
import { CheckoutCreateSubscriptionReply, CheckoutCreateSubscriptionRequest } from '../../models/checkout-create-subscription';
import { API_URL } from 'src/app/core/config/api-token';
import { CheckoutSubscriptionClient } from './checkout-subscription-client';

describe('CheckoutSubscriptionClient', () => {
  let checkoutSubscriptionClient: CheckoutSubscriptionClient;
  let httpMock: HttpTestingController;

  const fakeApiUrl = 'https://api.example.test';
  const expectedUrl = `${fakeApiUrl}/checkout-integration/create-checkout-subscription`;
  const statusUrl = `${fakeApiUrl}/checkout-integration/get-checkout-subscription-status`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_URL, useValue: fakeApiUrl },
      ]
    });

    checkoutSubscriptionClient = TestBed.inject(CheckoutSubscriptionClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created', () => {
    expect(checkoutSubscriptionClient).toBeTruthy();
  });

  it('should POST to the correct checkout-subscription endpoint', () => {
    const request: CheckoutCreateSubscriptionRequest = {
      productID: 'prod_123',
      quantity: 1,
      checkoutID: '123e4567-e89b-42d3-a456-426614174000'
    };

    checkoutSubscriptionClient.createCheckoutSubscription(request).subscribe();

    const req = httpMock.expectOne(expectedUrl);
    expect(req.request.method).toBe('POST');
    req.flush({
      status: 'active',
      subscriptionID: 'sub_123',
      productName: 'Pro Plan',
      email: 'user@example.test',
      trialEnd: 0
    });
  });

  it('loads status using only the subscription ID', () => {
    checkoutSubscriptionClient.getCheckoutSubscriptionStatus('sub_123').subscribe();
    const req = httpMock.expectOne(statusUrl);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ subscriptionID: 'sub_123' });
    req.flush({ status: 'active', subscriptionID: 'sub_123', productName: 'OpenCloud', trialEnd: 0 });
  });

  it('should send the request body unchanged', () => {
    const request: CheckoutCreateSubscriptionRequest = {
      productID: 'prod_123',
      quantity: 3,
      checkoutID: '123e4567-e89b-42d3-a456-426614174000'
    };

    checkoutSubscriptionClient.createCheckoutSubscription(request).subscribe();

    const req = httpMock.expectOne(expectedUrl);
    expect(req.request.body).toEqual(request);
    req.flush({
      status: 'active',
      subscriptionID: 'sub_123',
      productName: 'Pro Plan',
      email: 'user@example.test',
      trialEnd: 0
    });
  });

  it('should emit the reply returned by the API', async () => {
    const request: CheckoutCreateSubscriptionRequest = {
      productID: 'prod_123',
      quantity: 2,
      checkoutID: '123e4567-e89b-42d3-a456-426614174000'
    };
    const mockReply: CheckoutCreateSubscriptionReply = {
      status: 'trialing',
      subscriptionID: 'sub_456',
      productName: 'Team Plan',
      email: 'team@example.test',
      trialEnd: 1735689600
    };

    const resultPromise = new Promise<CheckoutCreateSubscriptionReply>((resolve) => {
      checkoutSubscriptionClient.createCheckoutSubscription(request).subscribe((reply) => resolve(reply));
    });

    const req = httpMock.expectOne(expectedUrl);
    req.flush(mockReply);

    const result = await resultPromise;
    expect(result).toEqual(mockReply);
  });

  it('should propagate an error response', async () => {
    const request: CheckoutCreateSubscriptionRequest = {
      productID: 'prod_123',
      quantity: 1,
      checkoutID: '123e4567-e89b-42d3-a456-426614174000'
    };

    const errorPromise = new Promise<unknown>((resolve) => {
      checkoutSubscriptionClient.createCheckoutSubscription(request).subscribe({
        next: () => resolve(undefined),
        error: (err) => resolve(err)
      });
    });

    const req = httpMock.expectOne(expectedUrl);
    req.flush('Server error', { status: 500, statusText: 'Internal Server Error' });

    const error = await errorPromise;
    expect(error).toBeDefined();
    expect((error as { status: number }).status).toBe(500);
  });
});