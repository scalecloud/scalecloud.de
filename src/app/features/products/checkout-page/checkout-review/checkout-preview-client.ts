import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from 'src/app/core/config/api-token';
import { CheckoutPreviewReply, CheckoutPreviewRequest } from './checkout-preview-model';

@Injectable({ providedIn: 'root' })
export class CheckoutPreviewClient {
  private readonly http = inject(HttpClient);
  private readonly url = `${inject(API_URL)}/checkout-integration/get-checkout-preview`;

  getCheckoutPreview(request: CheckoutPreviewRequest): Observable<CheckoutPreviewReply> {
    return this.http.post<CheckoutPreviewReply>(this.url, request);
  }
}
