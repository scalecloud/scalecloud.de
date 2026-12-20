import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { API_URL } from 'src/app/core/config/api-token';
import { OpenCloudManagementClient } from './opencloud-management-client';

describe('OpenCloudManagementClient', () => {
  let client: OpenCloudManagementClient;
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
    client = TestBed.inject(OpenCloudManagementClient);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads the OpenCloud overview through its dedicated endpoint', () => {
    const request = { subscriptionID: 'sub-1' };
    client.getOverview(request).subscribe();

    const req = http.expectOne(`${apiUrl}/dashboard/opencloud/overview`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(request);
    req.flush({
      subscriptionID: 'sub-1', totalQuantity: 1, storageAmount: 1, storageUnit: 'TB',
      users: [], spaces: [],
    });
  });

  it('previews, updates, and checks the status of an OpenCloud quantity change', () => {
    const request = { subscriptionID: 'sub-1', quantity: 3, prorationDate: 1_800_000_000 };
    client.previewSubscriptionQuantity(request).subscribe();
    const preview = http.expectOne(`${apiUrl}/dashboard/opencloud/subscription-quantity/preview`);
    expect(preview.request.method).toBe('POST');
    expect(preview.request.body).toEqual(request);
    preview.flush({
      subscriptionID: 'sub-1', currentQuantity: 2, quantity: 3, minimumQuantity: 1,
      storageAmount: 1, storageUnit: 'TB', currency: 'EUR', interval: 'month', intervalCount: 1,
      isTrialing: false, dueToday: 500, currentRecurringTotal: 2000, recurringTotal: 3000, recurringTax: 500, currentPeriodEnd: 1_800_000_000,
      prorationDate: 1_800_000_000,
    });

    client.updateSubscriptionQuantity(request).subscribe();
    const update = http.expectOne(`${apiUrl}/dashboard/opencloud/subscription-quantity/update`);
    expect(update.request.method).toBe('POST');
    expect(update.request.body).toEqual(request);
    update.flush({
      subscriptionID: 'sub-1', currentQuantity: 2, pendingQuantity: 3,
      applied: false, requiresPaymentConfirmation: true, clientSecret: 'pi_secret',
    });

    client.getSubscriptionQuantityStatus({ subscriptionID: 'sub-1' }).subscribe();
    const status = http.expectOne(`${apiUrl}/dashboard/opencloud/subscription-quantity/status`);
    expect(status.request.method).toBe('POST');
    expect(status.request.body).toEqual({ subscriptionID: 'sub-1' });
    status.flush({
      subscriptionID: 'sub-1', currentQuantity: 2, minimumQuantity: 1, pendingQuantity: 3,
      pending: true, clientSecret: 'pi_secret',
    });
  });

  it('adds an OpenCloud user to a space by email', () => {
    const request = { subscriptionID: 'sub-1', spaceID: 'space-1', email: 'user@example.com' };
    client.addSpaceMember(request).subscribe();

    const req = http.expectOne(`${apiUrl}/dashboard/opencloud/add-space-member`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(request);
    req.flush({ success: true });
  });

  it('deletes a managed space', () => {
    const request = { subscriptionID: 'sub-1', spaceID: 'space-1' };
    client.deleteSpace(request).subscribe();

    const req = http.expectOne(`${apiUrl}/dashboard/opencloud/delete-space`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(request);
    req.flush({ success: true });
  });

  it('removes a person from a subscription without deleting their OpenCloud account', () => {
    const request = { subscriptionID: 'sub-1', uid: 'user-1' };
    client.removeUser(request).subscribe();

    const req = http.expectOne(`${apiUrl}/dashboard/opencloud/remove-user`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(request);
    req.flush({ success: true });
  });

  it('removes a permission from a space', () => {
    const request = { subscriptionID: 'sub-1', spaceID: 'space-1', permissionID: 'permission-1' };
    client.removeSpaceMember(request).subscribe();

    const req = http.expectOne(`${apiUrl}/dashboard/opencloud/remove-space-member`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(request);
    req.flush({ success: true });
  });

  it('updates a subscription member\'s roles', () => {
    const request = { subscriptionID: 'sub-1', uid: 'user-1', roles: ['Billing'] };
    client.updateUserRoles(request).subscribe();

    const req = http.expectOne(`${apiUrl}/dashboard/opencloud/update-user-roles`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(request);
    req.flush({ success: true });
  });
});