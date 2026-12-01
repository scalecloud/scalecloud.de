import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { API_URL } from 'src/app/core/config/api-token';
import { CheckoutPreviewRequest } from './checkout-preview-model';
import { CheckoutPreviewClient } from './checkout-preview-client';

describe('CheckoutPreviewClient', () => {
  let client: CheckoutPreviewClient;
  let http: HttpTestingController;
  const apiUrl = 'https://api.example.test';
  const url = `${apiUrl}/checkout-integration/get-checkout-preview`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: API_URL, useValue: apiUrl }],
    });
    client = TestBed.inject(CheckoutPreviewClient);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('posts the product and quantity for a server-calculated preview', () => {
    const request: CheckoutPreviewRequest = { productID: 'prod_123', quantity: 3 };
    client.getCheckoutPreview(request).subscribe();

    const requestMatch = http.expectOne(url);
    expect(requestMatch.request.method).toBe('POST');
    expect(requestMatch.request.body).toEqual(request);
    requestMatch.flush({});
  });
});
