import { Component, OnInit, ChangeDetectionStrategy, inject, signal, computed, input, output } from '@angular/core';
import { PaymentMethodOverviewReply } from './payment-method-overview-model';
import { PaymentMethodOverviewClient } from './payment-method-overview-client';
import { ServiceStatus } from 'src/app/shared/client-status';
import { MatCard, MatCardHeader, MatCardTitle, MatCardContent, MatCardActions } from '@angular/material/card';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatDivider } from '@angular/material/divider';
import { MatList, MatListItem } from '@angular/material/list';
import { NgxSkeletonLoaderComponent } from 'ngx-skeleton-loader';
import { MatIcon } from '@angular/material/icon';
import { MatButton } from '@angular/material/button';
import { LoadingFailed } from '../../../shared/loading-failed/loading-failed';
import { Log } from 'src/app/core/logging/log';
import { ReturnUrl } from 'src/app/core/redirect/return-url';
import { formatPaymentMethodDisplay } from 'src/app/shared/payment-method-display';
import { getPaymentMethodLogo } from 'src/app/shared/payment-method-logo';

@Component({
  selector: 'app-payment-method-overview',
  templateUrl: './payment-method-overview.html',
  styleUrl: './payment-method-overview.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatCard,
    MatCardHeader,
    MatProgressBar,
    MatCardTitle,
    MatDivider,
    MatCardContent,
    MatList,
    MatListItem,
    NgxSkeletonLoaderComponent,
    MatIcon,
    MatCardActions,
    MatButton,
    LoadingFailed,
  ],
})
export class PaymentMethodOverview implements OnInit {
  private readonly paymentMethodClient = inject(PaymentMethodOverviewClient);
  private readonly log = inject(Log);
  private readonly returnUrl = inject(ReturnUrl);

  readonly ServiceStatus = ServiceStatus;
  readonly reply = signal<PaymentMethodOverviewReply | null>(null);
  readonly serviceStatus = signal<ServiceStatus>(ServiceStatus.Initializing);
  readonly checkoutMode = input(false);
  readonly continueToReview = output<void>();

  readonly hasPaymentMethod = computed(() => this.reply()?.has_valid_payment_method ?? false);
  readonly paymentMethodLogo = computed(() => getPaymentMethodLogo(this.reply()));

  readonly paymentMethodDisplay = computed(() => formatPaymentMethodDisplay(this.reply()) ?? '');

  ngOnInit(): void {
    this.loadPaymentMethodOverview();
  }

  openUrlChangePaymentMethod(): void {
    this.returnUrl.openUrlAddReturnUrl('/dashboard/change-payment');
  }

  private loadPaymentMethodOverview(): void {
    this.serviceStatus.set(ServiceStatus.Loading);

    this.paymentMethodClient.getPaymentMethodOverview().subscribe({
      next: (data) => {
        this.reply.set(data);
        this.serviceStatus.set(ServiceStatus.Success);
      },
      error: (error) => {
        this.serviceStatus.set(ServiceStatus.Error);
        this.log.error(`getPaymentMethodOverview failed: ${error}`);
      },
    });
  }

}