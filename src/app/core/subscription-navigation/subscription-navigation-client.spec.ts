import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { API_URL } from 'src/app/core/config/api-token';
import { SubscriptionNavigationClient } from './subscription-navigation-client';

describe('SubscriptionNavigationClient', () => {
  let client: SubscriptionNavigationClient;
  let http: HttpTestingController;
  const apiUrl = 'https://api.example.com';

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: API_URL, useValue: apiUrl },
      ],
    });
    client = TestBed.inject(SubscriptionNavigationClient);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads all subscriptions for breadcrumb navigation', () => {
    const subscriptions = [{
      id: 'sub-1',
      productName: 'OpenCloud Plan',
      productType: 'OpenCloud',
    }];
    client.getSubscriptions().subscribe((reply) => expect(reply).toEqual(subscriptions));

    const request = http.expectOne(`${apiUrl}/dashboard/subscriptions`);
    expect(request.request.method).toBe('GET');
    request.flush(subscriptions);
  });

  it('loads OpenCloud subscriptions available to the current user', () => {
    const subscriptions = [{ id: 'sub-1', customName: 'Personal' }];
    client.getOpenCloudSubscriptions().subscribe((reply) => expect(reply).toEqual(subscriptions));

    const request = http.expectOne(`${apiUrl}/dashboard/opencloud/subscriptions`);
    expect(request.request.method).toBe('GET');
    request.flush(subscriptions);
  });

  it('saves a subscription custom name and updates the cached switcher choice', () => {
    client.subscriptions.set([{ id: 'sub-1', productName: 'OpenCloud Plan', productType: 'OpenCloud' }]);
    client.openCloudSubscriptions.set([{ id: 'sub-1' }]);
    const body = { subscriptionID: 'sub-1', customName: '  Personal  ' };
    client.updateCustomName(body).subscribe();

    const request = http.expectOne(`${apiUrl}/dashboard/subscription/update-custom-name`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(body);
    request.flush({ success: true });
    expect(client.subscriptions()).toEqual([{
      id: 'sub-1',
      productName: 'OpenCloud Plan',
      productType: 'OpenCloud',
      customName: 'Personal',
    }]);
    expect(client.openCloudSubscriptions()).toEqual([{ id: 'sub-1', customName: 'Personal' }]);
  });
});
