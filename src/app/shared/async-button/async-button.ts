import { Component, DestroyRef, booleanAttribute, computed, effect, inject, input, output, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatProgressSpinner } from '@angular/material/progress-spinner';

type Status = 'idle' | 'loading' | 'success' | 'error';

@Component({
  selector: 'app-async-button',
  templateUrl: './async-button.html',
  styleUrl: './async-button.scss',
  imports: [MatButton, MatIcon, MatProgressSpinner],
  host: {
    '[attr.data-status]': 'status()',
    '[attr.data-compact]': 'compact()',
    '[attr.data-danger]': 'danger()',
    '(window:pageshow)': 'onPageShow($event)',
  },
})
export class AsyncButton {
  readonly action = input.required<() => Promise<unknown>>();
  readonly label = input('Save');
  readonly loadingLabel = input('Saving…');
  readonly successLabel = input('Saved');
  readonly errorLabel = input('Try again');
  readonly icon = input('save');
  readonly svgIcon = input('');
  readonly appearance = input<'filled' | 'tonal'>('filled');
  readonly type = input<'button' | 'submit'>('button');
  readonly form = input('');
  readonly compact = input(false, { transform: booleanAttribute });
  readonly danger = input(false, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly resetAfter = input(2000);

  readonly succeeded = output<unknown>();
  readonly failed = output<unknown>();

  protected readonly status = signal<Status>('idle');
  protected readonly locked = computed(
    () => this.status() === 'loading' || (this.status() === 'success' && this.resetAfter() <= 0),
  );
  protected readonly view = computed(() => {
    switch (this.status()) {
      case 'loading':
        return { label: this.loadingLabel(), icon: '', svgIcon: '' };
      case 'success':
        return { label: this.successLabel(), icon: 'check', svgIcon: '' };
      case 'error':
        return { label: this.errorLabel(), icon: 'error', svgIcon: '' };
      default:
        return { label: this.label(), icon: this.icon(), svgIcon: this.svgIcon() };
    }
  });

  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    effect((onCleanup) => {
      const currentStatus = this.status();
      const resetAfter = this.resetAfter();
      if ((currentStatus !== 'success' && currentStatus !== 'error') || resetAfter <= 0) {
        return;
      }

      const timer = setTimeout(() => this.status.set('idle'), resetAfter);
      onCleanup(() => clearTimeout(timer));
    });
  }

  protected onPageShow(event: PageTransitionEvent): void {
    if (event.persisted) {
      this.status.set('idle');
    }
  }

  protected async run(event: MouseEvent): Promise<void> {
    if (this.locked() || this.disabled()) {
      return;
    }

    const form = (event.currentTarget as HTMLButtonElement).form;
    if (form && !form.reportValidity()) {
      return;
    }

    this.status.set('loading');
    try {
      const result = await this.action()();
      if (this.destroyRef.destroyed) {
        return;
      }
      this.status.set('success');
      this.succeeded.emit(result);
    } catch (error) {
      if (this.destroyRef.destroyed) {
        return;
      }
      this.status.set('error');
      this.failed.emit(error);
    }
  }
}
