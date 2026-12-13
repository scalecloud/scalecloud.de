import { ChangeDetectionStrategy, Component, DestroyRef, signal, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, Validators, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { firstValueFrom, merge } from 'rxjs';
import { NewsletterSubscribeReply, NewsletterSubscribeReplyStatus, NewsletterSubscribeRequest } from '../newsletter-model';
import { MatCard, MatCardHeader, MatCardTitle, MatCardSubtitle, MatCardContent } from '@angular/material/card';
import { MatIcon } from '@angular/material/icon';
import { MatFormField, MatLabel, MatError, MatSuffix } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatIconButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { SnackBar } from 'src/app/core/snackbar/snack-bar';
import { NewsletterClient } from '../newsletter-client';
import { AsyncButton } from 'src/app/shared/async-button/async-button';

@Component({
    selector: 'app-newsletter-subscribe',
    templateUrl: './newsletter-subscribe.html',
    styleUrl: './newsletter-subscribe.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        MatCard,
        MatCardHeader,
        MatCardTitle,
        MatIcon,
        MatCardSubtitle,
        MatCardContent,
        FormsModule,
        MatFormField,
        MatLabel,
        MatInput,
        ReactiveFormsModule,
        MatError,
        MatIconButton,
        MatSuffix,
        AsyncButton,
        RouterLink,
    ],
})
export class NewsletterSubscribe {
  private readonly snackBar = inject(SnackBar);
  private readonly newsletter = inject(NewsletterClient);
  private readonly destroyRef = inject(DestroyRef);

  readonly email = new FormControl('', [Validators.required, Validators.email]);
  errorMessage = signal('');

  constructor() {
    merge(this.email.statusChanges, this.email.valueChanges)
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.updateErrorMessage());
  }

  updateErrorMessage() {
    if (this.email.hasError('required')) {
      this.errorMessage.set('You must enter a value');
    } else if (this.email.hasError('email')) {
      this.errorMessage.set('Not a valid E-Mail address.');
    } else {
      this.errorMessage.set('');
    }
  }

  readonly subscribeToNewsletter = async (): Promise<void> => {
    if (this.email.invalid) return;
    const request: NewsletterSubscribeRequest = {
      email: this.email.value ?? '',
    };
    let reply: NewsletterSubscribeReply;
    try {
      reply = await firstValueFrom(
        this.newsletter.subscribeToNewsletter(request).pipe(takeUntilDestroyed(this.destroyRef)),
      );
    } catch (error: unknown) {
      this.snackBar.error('An error occurred while subscribing to the newsletter.');
      throw error;
    }

    if (reply.newsletterSubscribeReplyStatus === NewsletterSubscribeReplyStatus.SUCCESS) {
      this.snackBar.info('Please check your E-Mail to confirm your newsletter subscription.');
      this.email.disable();
    } else if (reply.newsletterSubscribeReplyStatus === NewsletterSubscribeReplyStatus.INVALID_EMAIL) {
      this.snackBar.error('The E-Mail address is invalid.');
      this.errorMessage.set('Not a valid E-Mail address.');
      throw new Error('The newsletter email address was rejected.');
    } else if (reply.newsletterSubscribeReplyStatus === NewsletterSubscribeReplyStatus.RATE_LIMIT) {
      this.snackBar.warn('You have made too many requests. Please wait and try again later.');
      throw new Error('Newsletter subscription rate limit reached.');
    }
  };

  resetEMail() {
    this.email.reset();
    this.email.enable();
    this.errorMessage.set('');
  }
}