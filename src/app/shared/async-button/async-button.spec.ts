import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AsyncButton } from './async-button';

describe('AsyncButton', () => {
  let fixture: ComponentFixture<AsyncButton>;

  function button(): HTMLButtonElement {
    return fixture.nativeElement.querySelector('button');
  }

  function label(): string {
    return button().querySelector('[aria-live="polite"]')?.textContent?.trim() ?? '';
  }

  async function create(action: () => Promise<unknown>, resetAfter = 2000): Promise<void> {
    fixture = TestBed.createComponent(AsyncButton);
    fixture.componentRef.setInput('action', action);
    fixture.componentRef.setInput('resetAfter', resetAfter);
    fixture.detectChanges();
    await fixture.whenStable();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [AsyncButton] });
  });

  it('disables while the action is pending and reports its result', async () => {
    let resolveAction!: (result: string) => void;
    const action = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveAction = resolve;
        }),
    );
    await create(action);
    fixture.componentRef.setInput('chip', true);
    fixture.detectChanges();
    expect(button().querySelector('.mat-mdc-button-progress-indicator-container')).toBeNull();
    const succeeded = vi.fn();
    fixture.componentInstance.succeeded.subscribe(succeeded);

    button().click();
    fixture.detectChanges();

    expect(button().querySelector('.mat-mdc-button-progress-indicator-container mat-progress-spinner'))
      .not.toBeNull();
    expect(button().querySelector('.mdc-button__label mat-progress-spinner')).toBeNull();
    expect(button().disabled).toBe(true);
    expect(button().getAttribute('aria-busy')).toBe('true');
    expect(fixture.nativeElement.getAttribute('data-status')).toBe('loading');
    expect(button().textContent).toContain('Saving…');
    button().click();
    expect(action).toHaveBeenCalledTimes(1);

    resolveAction('saved');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(button().disabled).toBe(false);
    expect(button().getAttribute('aria-busy')).toBe('false');
    expect(fixture.nativeElement.getAttribute('data-status')).toBe('success');
    expect(label()).toBe('Saved');
    expect(button().querySelector('mat-icon')?.textContent?.trim()).toBe('check_circle');
    expect(succeeded).toHaveBeenCalledWith('saved');
  });

  it('shows an error and allows retry when the action rejects', async () => {
    const action = vi.fn().mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce('saved');
    await create(action, 0);
    fixture.componentRef.setInput('chip', true);
    fixture.detectChanges();
    const failed = vi.fn();
    fixture.componentInstance.failed.subscribe(failed);

    button().click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.getAttribute('data-status')).toBe('error');
    expect(label()).toBe('Try again');
    expect(button().querySelector('mat-icon')?.textContent?.trim()).toBe('error');
    expect(button().disabled).toBe(false);
    expect(failed).toHaveBeenCalledWith(expect.objectContaining({ message: 'network' }));

    button().click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(action).toHaveBeenCalledTimes(2);
    expect(fixture.nativeElement.getAttribute('data-status')).toBe('success');
    expect(label()).toBe('Saved');
    expect(button().disabled).toBe(true);
  });

  it('respects native form validation before running a submit action', async () => {
    const action = vi.fn().mockResolvedValue('saved');
    await create(action);
    fixture.componentRef.setInput('type', 'submit');
    fixture.detectChanges();

    const form = document.createElement('form');
    const requiredInput = document.createElement('input');
    requiredInput.required = true;
    form.append(requiredInput, fixture.nativeElement);
    document.body.append(form);

    button().click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(action).not.toHaveBeenCalled();
    expect(fixture.nativeElement.getAttribute('data-status')).toBe('idle');
    form.remove();
  });

  it('uses Angular Material icon buttons and keeps the async progress indicator', async () => {
    let resolveAction!: (result: string) => void;
    const action = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveAction = resolve;
        }),
    );
    await create(action);
    fixture.componentRef.setInput('iconButton', true);
    fixture.detectChanges();

    expect(button().querySelector('.mat-mdc-button-progress-indicator-container')).toBeNull();
    button().click();
    fixture.detectChanges();

    expect(button().classList.contains('mat-mdc-icon-button')).toBe(true);
    expect(button().querySelector('.mat-mdc-button-progress-indicator-container mat-progress-spinner'))
      .not.toBeNull();
    expect(button().querySelector('.mdc-button__label mat-progress-spinner')).toBeNull();

    resolveAction('saved');
    await fixture.whenStable();
  });
});
