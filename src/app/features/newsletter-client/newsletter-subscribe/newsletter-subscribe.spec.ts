import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, beforeEach, it, expect, vi } from 'vitest';
import { NewsletterSubscribe } from './newsletter-subscribe';
import { NewsletterSubscribeReplyStatus } from '../newsletter-model';
import { SnackBar } from 'src/app/core/snackbar/snack-bar';
import { NewsletterClient } from '../newsletter-client';

describe('NewsletterSubscribe', () => {
  let component: NewsletterSubscribe;
  let fixture: ComponentFixture<NewsletterSubscribe>;

  const newsletter = { subscribeToNewsletter: vi.fn() };
  const snackBar = { info: vi.fn(), infoDuration: vi.fn(), warn: vi.fn(), warnDuration: vi.fn(), error: vi.fn(), errorDuration: vi.fn() };

  beforeEach(async () => {
    vi.clearAllMocks();

    await TestBed.configureTestingModule({
      imports: [NewsletterSubscribe],
      providers: [
        provideRouter([]),
        { provide: NewsletterClient, useValue: newsletter },
        { provide: SnackBar, useValue: snackBar },
      ],
    })
      .compileComponents();

    fixture = TestBed.createComponent(NewsletterSubscribe);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should show a required error once a value is entered and then cleared', () => {
    component.email.setValue('a');
    component.email.setValue('');

    expect(component.errorMessage()).toBe('You must enter a value');
  });

  it('should show an invalid-email error for a malformed address', () => {
    component.email.setValue('not-an-email');

    expect(component.errorMessage()).toBe('Not a valid E-Mail address.');
  });

  it('should clear the error message once a valid E-Mail is entered', () => {
    component.email.setValue('not-an-email');
    component.email.setValue('user@example.com');

    expect(component.errorMessage()).toBe('');
  });

  it('should not call the service when the form is invalid', async () => {
    component.email.setValue('not-an-email');

    await component.subscribeToNewsletter();

    expect(newsletter.subscribeToNewsletter).not.toHaveBeenCalled();
  });

  it('should subscribe, notify, and disable the field on success', async () => {
    newsletter.subscribeToNewsletter.mockReturnValue(
      of({ newsletterSubscribeReplyStatus: NewsletterSubscribeReplyStatus.SUCCESS, email: 'user@example.com' }),
    );
    component.email.setValue('user@example.com');

    await component.subscribeToNewsletter();

    expect(newsletter.subscribeToNewsletter).toHaveBeenCalledWith({ email: 'user@example.com' });
    expect(snackBar.info).toHaveBeenCalledWith('Please check your E-Mail to confirm your newsletter subscription.');
    expect(component.email.disabled).toBe(true);
  });

  it('should show a rate-limit warning without disabling the field', async () => {
    newsletter.subscribeToNewsletter.mockReturnValue(
      of({ newsletterSubscribeReplyStatus: NewsletterSubscribeReplyStatus.RATE_LIMIT, email: 'user@example.com' }),
    );
    component.email.setValue('user@example.com');

    await expect(component.subscribeToNewsletter()).rejects.toThrow('Newsletter subscription rate limit reached.');

    expect(snackBar.warn).toHaveBeenCalledWith('You have made too many requests. Please wait and try again later.');
    expect(component.email.disabled).toBe(false);
  });

  it('should show an error snackbar when the request fails', async () => {
    newsletter.subscribeToNewsletter.mockReturnValue(throwError(() => new Error('network error')));
    component.email.setValue('user@example.com');

    await expect(component.subscribeToNewsletter()).rejects.toThrow('network error');

    expect(snackBar.error).toHaveBeenCalledWith('An error occurred while subscribing to the newsletter.');
  });

  it('resetEMail should clear, re-enable, and clear the error message', () => {
    component.email.setValue('not-an-email');
    component.email.disable();

    component.resetEMail();

    expect(component.email.value).toBeNull();
    expect(component.email.enabled).toBe(true);
    expect(component.errorMessage()).toBe('');
  });
});