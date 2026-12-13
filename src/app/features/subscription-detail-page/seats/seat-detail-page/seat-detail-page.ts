import {
  Component,
  ChangeDetectionStrategy,
  inject,
  OnInit,
  signal,
  computed,
  linkedSignal,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import {
  DeleteSeatRequest,
  Seat,
  SeatDetailReply,
  SeatDetailRequest,
  UpdateSeatDetailRequest,
} from '../seats-model';
import { MatDialog } from '@angular/material/dialog';
import { ConfirmOwnerTransfer } from './confirm-owner-transfer/confirm-owner-transfer';
import {
  MatCard,
  MatCardHeader,
  MatCardTitle,
  MatCardSubtitle,
  MatCardContent,
} from '@angular/material/card';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatIcon } from '@angular/material/icon';
import { NgxSkeletonLoaderComponent } from 'ngx-skeleton-loader';
import { MatTooltip } from '@angular/material/tooltip';
import { MatLabel } from '@angular/material/form-field';
import { MatChipListbox, MatChipOption } from '@angular/material/chips';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { Log } from 'src/app/core/logging/log';
import { ReturnUrl } from 'src/app/core/redirect/return-url';
import { SnackBar } from 'src/app/core/snackbar/snack-bar';
import { SeatDetailClient } from './seat-detail-client';
import { Role, RoleDescriptions } from 'src/app/core/permission-store/roles';
import { AsyncButton } from 'src/app/shared/async-button/async-button';
import { firstValueFrom } from 'rxjs';

@Component({
  selector: 'app-seat-detail-page',
  templateUrl: './seat-detail-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './seat-detail-page.scss',
  imports: [
    MatCard,
    MatCardHeader,
    MatProgressBar,
    MatCardTitle,
    MatIcon,
    MatCardSubtitle,
    NgxSkeletonLoaderComponent,
    MatTooltip,
    MatCardContent,
    MatLabel,
    MatChipListbox,
    FormsModule,
    ReactiveFormsModule,
    MatChipOption,
    MatButton,
    AsyncButton,
  ],
})
export class SeatDetailPage implements OnInit {
  private readonly log = inject(Log);
  private readonly snackBar = inject(SnackBar);
  private readonly seatDetail = inject(SeatDetailClient);
  private readonly returnUrl = inject(ReturnUrl);
  private readonly route = inject(ActivatedRoute);
  private readonly dialog = inject(MatDialog);

  // ── State ─────────────────────────────────────────────────────────────────
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal(false);
  readonly seatDetailReply = signal<SeatDetailReply | null>(null);

  /**
   * Editable copy of the selected seat's roles.
   * `linkedSignal` resets automatically when `seatDetailReply` changes,
   * so navigating away and back always starts with a fresh copy.
   */
  readonly pendingRoles = linkedSignal<Role[]>(() =>
    structuredClone(this.seatDetailReply()?.selectedSeat?.roles ?? [])
  );

  // ── Derived ───────────────────────────────────────────────────────────────
  readonly allRoles = Object.values(Role);
  readonly roleDescriptions = RoleDescriptions;

  readonly rolesChanged = computed(() => {
    const original = this.seatDetailReply()?.selectedSeat?.roles ?? [];
    const pending = this.pendingRoles();
    if (original.length !== pending.length) return true;
    const originalSet = new Set(original);
    return pending.some((r) => !originalSet.has(r));
  });

  readonly canUpdate = computed(() => !this.loading() && !this.saving() && this.rolesChanged());

  readonly canDelete = computed(
    () => !this.loading() && !this.saving() && this.amIAdministrator() && !this.isSelectedOwner()
  );

  readonly isOwnerToggleDisabled = computed(
    () => !this.amIOwner() || this.isSelectedOwner()
  );

  // ── Lifecycle ─────────────────────────────────────────────────────────────
  ngOnInit(): void {
    this.loadSeatDetail();
  }

  // ── Role management ───────────────────────────────────────────────────────
  toggleRoleSelection(role: Role): void {
    const current = this.pendingRoles();
    const hasRole = current.includes(role);

    this.pendingRoles.set(
      hasRole ? current.filter((r) => r !== role) : [...current, role]
    );

    // If the Owner role was just added, confirm the transfer.
    if (role === Role.Owner && !hasRole) {
      this.confirmOwnerTransfer(role);
    }
  }

  private confirmOwnerTransfer(role: Role): void {
    const dialogRef = this.dialog.open(ConfirmOwnerTransfer, {
      data: { email: this.seatDetailReply()?.selectedSeat?.email },
    });

    dialogRef.afterClosed().subscribe((confirmed: boolean) => {
      if (!confirmed) {
        // Roll back — remove Owner from pending roles.
        this.pendingRoles.update((roles) => roles.filter((r) => r !== role));
      }
    });
  }

  shouldOwnerBeDisabled(role: Role): boolean {
    return role === Role.Owner && this.isOwnerToggleDisabled();
  }

  // ── Data loading ──────────────────────────────────────────────────────────
  loadSeatDetail(): void {
    const subscriptionID = this.route.snapshot.paramMap.get('subscriptionID');
    const uid = this.route.snapshot.paramMap.get('uid');

    if (!subscriptionID) {
      this.log.error('SeatDetailComponent: subscriptionID is null');
      this.error.set(true);
      return;
    }
    if (!uid) {
      this.log.error('SeatDetailComponent: uid is null');
      this.error.set(true);
      return;
    }

    const request: SeatDetailRequest = { subscriptionID, uid };
    this.loading.set(true);

    this.seatDetail.getSeat(request).subscribe({
      next: (reply) => {
        this.seatDetailReply.set(reply);
        this.loading.set(false);
        this.error.set(false);
      },
      error: (err) => {
        this.log.error('getSeat failed: ' + err);
        this.loading.set(false);
        this.error.set(true);
      },
    });
  }

  // ── Actions ───────────────────────────────────────────────────────────────
  readonly updateSeat = async (): Promise<void> => {
    if (!this.canUpdate()) {
      this.snackBar.info('Nothing to update.');
      return;
    }

    const selectedSeat = this.seatDetailReply()?.selectedSeat;
    if (!selectedSeat) throw new Error('No user is selected for update.');

    const request: UpdateSeatDetailRequest = {
      seatUpdated: { ...selectedSeat, roles: [...this.pendingRoles()] },
    };

    this.saving.set(true);
    try {
      const reply = await firstValueFrom(this.seatDetail.updateSeat(request));
      if (!reply.seat) {
        throw new Error('Could not update user.');
      }
      this.snackBar.info('User updated.');
      this.returnUrl.openReturnURL('/dashboard');
    } catch (error: unknown) {
      this.log.error('updateSeat failed', error);
      this.snackBar.error('Could not update user. Please try again later.');
      throw error;
    } finally {
      this.saving.set(false);
    }
  };

  cancel(): void {
    this.returnUrl.openReturnURL('/dashboard');
  }

  readonly deleteSelectedSeat = async (): Promise<void> => {
    const seatToDelete = this.seatDetailReply()?.selectedSeat;
    if (!seatToDelete) throw new Error('No user is selected for deletion.');
    await this.deleteSeat(seatToDelete);
  };

  async deleteSeat(seatToDelete: Seat): Promise<void> {
    const subscriptionID = this.route.snapshot.paramMap.get('subscriptionID');

    if (!subscriptionID) {
      this.log.error('SeatDetailComponent.deleteSeat: subscriptionID is null');
      this.snackBar.error('Currently not possible to delete a user. Please try again later.');
      this.returnUrl.openReturnURL('/dashboard');
      throw new Error('Subscription ID is missing.');
    }

    const request: DeleteSeatRequest = { seatToDelete };

    this.saving.set(true);
    try {
      const reply = await firstValueFrom(this.seatDetail.deleteSeat(request));
      if (!reply?.success) {
        throw new Error(`Could not remove ${seatToDelete.email}.`);
      }
      this.snackBar.info(`Removed ${reply.deletedSeat.email}.`);
      this.returnUrl.openReturnURL('/dashboard');
    } catch (error: unknown) {
      this.log.error('deleteSeat failed', error);
      this.snackBar.error(`Could not remove ${seatToDelete.email}. Please retry.`);
      throw error;
    } finally {
      this.saving.set(false);
    }
  }

  // ── Keyboard accessibility ────────────────────────────────────────────────
  handleKeyDown(event: KeyboardEvent, role: Role): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.toggleRoleSelection(role);
    }
  }

  // ── Seat helpers ──────────────────────────────────────────────────────────
  isSelectedOwner(): boolean {
    return this.seatDetailReply()?.selectedSeat?.roles.includes(Role.Owner) ?? false;
  }

  amIOwner(): boolean {
    return this.seatDetailReply()?.mySeat?.roles?.includes(Role.Owner) ?? false;
  }

  amIAdministrator(): boolean {
    return this.seatDetailReply()?.mySeat?.roles?.includes(Role.Administrator) ?? false;
  }
}