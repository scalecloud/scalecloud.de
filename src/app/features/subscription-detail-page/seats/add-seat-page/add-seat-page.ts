import {
  Component,
  ChangeDetectionStrategy,
  inject,
  signal,
  computed,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AddSeatReply, AddSeatRequest } from '../seats-model';
import { ActivatedRoute } from '@angular/router';
import { FormControl, Validators, ReactiveFormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { MatCard, MatCardHeader, MatCardTitle, MatCardContent, MatCardActions } from '@angular/material/card';
import { MatFormField, MatLabel, MatError } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatChipListbox, MatChipOption } from '@angular/material/chips';
import { MatTooltip } from '@angular/material/tooltip';
import { Log } from 'src/app/core/logging/log';
import { ReturnUrl } from 'src/app/core/redirect/return-url';
import { SnackBar } from 'src/app/core/snackbar/snack-bar';
import { AddSeatClient } from './add-seat-client';
import { Role, RoleDescriptions } from 'src/app/core/permission-store/roles';
import { AsyncButton } from 'src/app/shared/async-button/async-button';

@Component({
  selector: 'app-add-seat-page',
  templateUrl: './add-seat-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    MatCard, MatCardHeader, MatCardTitle, MatCardContent, MatCardActions,
    MatFormField, MatLabel, MatInput, MatError,
    MatChipListbox, MatChipOption,
    MatTooltip,
    AsyncButton,
  ],
})
export class AddSeatPage {
  private readonly log = inject(Log);
  private readonly snackBar = inject(SnackBar);
  private readonly addSeatClient = inject(AddSeatClient);
  private readonly returnUrl = inject(ReturnUrl);
  private readonly route = inject(ActivatedRoute);

  readonly email = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.email],
  });

  /** All roles available for invitation. Owner is excluded — it cannot be assigned. */
  readonly inviteUserRoles: Role[] = Object.values(Role).filter(
    (role) => role !== Role.Owner,
  );

  readonly roleDescriptions = RoleDescriptions;

  readonly selectedRoles = signal<Role[]>([]);

  private readonly emailStatus = toSignal(this.email.statusChanges, {
    initialValue: this.email.status,
  });

  readonly isEmailInvalid = computed(() => this.emailStatus() !== 'VALID');

  readonly addSeat = async (): Promise<void> => {
    if (this.email.invalid) {
      this.log.warn('Invalid email on invite attempt.');
      this.email.markAsTouched();
      return;
    }

    const subscriptionID = this.route.snapshot.paramMap.get('subscriptionID');

    if (!subscriptionID) {
      this.snackBar.error(
        'Currently not possible to invite a user. Please try again later.',
      );
      this.returnUrl.openReturnURL('/dashboard');
      throw new Error('Subscription ID is missing.');
    }

    const addSeatRequest: AddSeatRequest = {
      subscriptionID,
      email: this.email.value,
      roles: this.selectedRoles(),
    };


    let reply: AddSeatReply;
    try {
      reply = await firstValueFrom(
        this.addSeatClient.addSeat(addSeatRequest),
      );
    } catch (err) {
      this.log.error('addSeat request failed: ' + err);
      this.snackBar.error('An unexpected error occurred. Please try again.');
      throw err;
    }

    if (reply.success) {
      this.snackBar.info(`Invitation sent to ${reply.email}.`);
      this.returnUrl.openReturnURL('/dashboard');
      return;
    }

    this.snackBar.error(`Could not send invitation to ${reply.email}. Please retry.`);
    throw new Error('Invitation could not be sent.');
  };

  getEmailErrorMessage(): string {
    if (this.email.hasError('required')) {
      return 'E-mail address is required';
    }
    return this.email.hasError('email') ? 'Enter a valid e-mail address' : '';
  }

  toggleRoleSelection(role: Role): void {
    this.selectedRoles.update((roles) => {
      const index = roles.indexOf(role);
      return index === -1
        ? [...roles, role]
        : roles.filter((_, i) => i !== index);
    });
  }

  handleKeyDown(event: KeyboardEvent, role: Role): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.toggleRoleSelection(role);
    }
  }
}