import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from 'src/app/core/config/api-token';
import {
  OpenCloudCreateSpaceRequest,
  OpenCloudAddSpaceMemberRequest,
  OpenCloudDeleteSpaceRequest,
  OpenCloudInviteUserRequest,
  OpenCloudOverviewReply,
  OpenCloudOverviewRequest,
  OpenCloudRemoveSpaceMemberRequest,
  OpenCloudUpdateSpaceStorageRequest,
  OpenCloudUpdateUserRolesRequest,
  OpenCloudUpdateUserStorageRequest,
  OpenCloudRemoveUserRequest,
  OpenCloudSubscriptionQuantityPreview,
  OpenCloudSubscriptionQuantityRequest,
  OpenCloudSubscriptionQuantityStatus,
  OpenCloudSubscriptionQuantityUpdateReply,
} from './opencloud-management-model';

@Injectable({ providedIn: 'root' })
export class OpenCloudManagementClient {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);
  private readonly baseUrl = `${this.apiUrl}/dashboard/opencloud`;

  getOverview(request: OpenCloudOverviewRequest): Observable<OpenCloudOverviewReply> {
    return this.http.post<OpenCloudOverviewReply>(`${this.baseUrl}/overview`, request);
  }

  previewSubscriptionQuantity(request: OpenCloudSubscriptionQuantityRequest): Observable<OpenCloudSubscriptionQuantityPreview> {
    return this.http.post<OpenCloudSubscriptionQuantityPreview>(`${this.baseUrl}/subscription-quantity/preview`, request);
  }

  updateSubscriptionQuantity(request: OpenCloudSubscriptionQuantityRequest): Observable<OpenCloudSubscriptionQuantityUpdateReply> {
    return this.http.post<OpenCloudSubscriptionQuantityUpdateReply>(`${this.baseUrl}/subscription-quantity/update`, request);
  }

  getSubscriptionQuantityStatus(request: OpenCloudOverviewRequest): Observable<OpenCloudSubscriptionQuantityStatus> {
    return this.http.post<OpenCloudSubscriptionQuantityStatus>(`${this.baseUrl}/subscription-quantity/status`, request);
  }

  inviteUser(request: OpenCloudInviteUserRequest): Observable<unknown> {
    return this.http.post(`${this.baseUrl}/invite-user`, request);
  }

  updateUserStorage(request: OpenCloudUpdateUserStorageRequest): Observable<unknown> {
    return this.http.post(`${this.baseUrl}/update-user-storage`, request);
  }

  updateUserRoles(request: OpenCloudUpdateUserRolesRequest): Observable<unknown> {
    return this.http.post(`${this.baseUrl}/update-user-roles`, request);
  }

  removeUser(request: OpenCloudRemoveUserRequest): Observable<unknown> {
    return this.http.post(`${this.baseUrl}/remove-user`, request);
  }

  createSpace(request: OpenCloudCreateSpaceRequest): Observable<unknown> {
    return this.http.post(`${this.baseUrl}/create-space`, request);
  }

  updateSpaceStorage(request: OpenCloudUpdateSpaceStorageRequest): Observable<unknown> {
    return this.http.post(`${this.baseUrl}/update-space-storage`, request);
  }

  deleteSpace(request: OpenCloudDeleteSpaceRequest): Observable<unknown> {
    return this.http.post(`${this.baseUrl}/delete-space`, request);
  }

  addSpaceMember(request: OpenCloudAddSpaceMemberRequest): Observable<unknown> {
    return this.http.post(`${this.baseUrl}/add-space-member`, request);
  }

  removeSpaceMember(request: OpenCloudRemoveSpaceMemberRequest): Observable<unknown> {
    return this.http.post(`${this.baseUrl}/remove-space-member`, request);
  }

}