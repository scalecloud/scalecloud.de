import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, signal } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { MatFormField, MatLabel, MatSuffix } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatChipListbox, MatChipOption } from '@angular/material/chips';
import { MatTooltip } from '@angular/material/tooltip';
import { MatPaginator, PageEvent } from '@angular/material/paginator';
import { MatCard, MatCardContent, MatCardHeader, MatCardTitle } from '@angular/material/card';
import { Role, RoleDescriptions } from 'src/app/core/permission-store/roles';
import { UserAvatar } from 'src/app/shared/user-avatar/user-avatar';
import {
  OpenCloudInviteUserRequest,
  OpenCloudRemoveUserRequest,
  OpenCloudUserAllocation,
  OpenCloudUpdateUserRolesRequest,
} from '../opencloud-management-model';
import { OpenCloudAllocationHeader } from '../opencloud-allocation-header/opencloud-allocation-header';
import { OpenCloudStorageUsage } from '../opencloud-storage-usage/opencloud-storage-usage';
import { AsyncButton } from 'src/app/shared/async-button/async-button';

@Component({
  selector: 'app-opencloud-users',
  templateUrl: './opencloud-users.html',
  styleUrl: './opencloud-users.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIcon, MatPaginator, MatChipListbox, MatChipOption, MatTooltip, MatFormField, MatLabel, MatSuffix, MatInput, MatCard, MatCardContent, MatCardHeader, MatCardTitle, OpenCloudAllocationHeader, OpenCloudStorageUsage, AsyncButton, UserAvatar],
})
export class OpenCloudUsers {
  readonly users = input.required<OpenCloudUserAllocation[]>();
  readonly searchQuery = input('');
  readonly availableQuantity = input.required<number>();
  readonly storageAmount = input.required<number>();
  readonly storageUnit = input.required<string>();
  readonly showInviteForm = input(false);
  readonly inviteAction = input.required<(request: Omit<OpenCloudInviteUserRequest, 'subscriptionID'>) => Promise<void>>();
  readonly allocationAction = input.required<(request: { uid: string; storageQuantity: number }) => Promise<void>>();
  readonly rolesAction = input.required<(request: Omit<OpenCloudUpdateUserRolesRequest, 'subscriptionID'>) => Promise<void>>();
  readonly removeUserAction = input.required<(request: Omit<OpenCloudRemoveUserRequest, 'subscriptionID'>) => Promise<void>>();
  readonly email = signal('');
  readonly inviteQuantity = signal(1);
  readonly inviteRoles = signal<string[]>([]);
  readonly invitePending = signal(false);
  private readonly pendingRoleIDs = signal(new Set<string>());
  private readonly pendingAllocationIDs = signal(new Set<string>());
  private readonly pendingRemovalIDs = signal(new Set<string>());
  readonly pageSize = signal(25);
  readonly pageIndex = linkedSignal(() => {
    this.searchQuery();
    return 0;
  });
  readonly editableRoles = [Role.Administrator, Role.Billing];
  readonly roleDescriptions = RoleDescriptions;
  readonly pendingRoles = linkedSignal<Record<string, string[]>>(() =>
    Object.fromEntries(this.users().map((user) => [user.uid, [...user.roles]])),
  );
  readonly filteredUsers = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    if (!query) return this.users();
    return this.users().filter((user) =>
      user.email.toLowerCase().includes(query)
      || user.roles.some((role) => role.toLowerCase().includes(query)),
    );
  });
  readonly visibleUsers = computed(() => {
    const start = this.pageIndex() * this.pageSize();
    return this.filteredUsers().slice(start, start + this.pageSize());
  });
  onPageChange(event: PageEvent): void {
    this.pageIndex.set(event.pageIndex);
    this.pageSize.set(event.pageSize);
  }

  readonly submitInviteAction = async (): Promise<void> => {
    const email = this.email().trim();
    const storageQuantity = Math.min(this.inviteQuantity(), this.availableQuantity());
    if (this.invitePending()) throw new Error('An invitation is already in progress.');
    if (!email || (storageQuantity === 0 && this.inviteRoles().length === 0)) {
      throw new Error('Provide an email and storage allocation or at least one role.');
    }
    this.invitePending.set(true);
    try {
      await this.inviteAction()({ email, storageQuantity, roles: [...this.inviteRoles()] });
      this.email.set('');
      this.inviteRoles.set([]);
      this.inviteQuantity.set(Math.min(1, this.availableQuantity()));
    } finally {
      this.invitePending.set(false);
    }
  };

  setInviteQuantity(value: string): void {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      this.inviteQuantity.set(Math.min(this.availableQuantity(), Math.max(0, Math.floor(parsed))));
    }
  }

  allocationActionFor(user: OpenCloudUserAllocation, change: number): () => Promise<void> {
    return () => this.withUserMutation(user.uid, 'allocation', async () => {
      const next = user.storageQuantity + change;
      if (next < 0 || next > user.storageQuantity + this.availableQuantity()) {
        throw new Error('Storage allocation is outside the available range.');
      }
      await this.allocationAction()({ uid: user.uid, storageQuantity: next });
    });
  }

  assignFirstUnitActionFor(user: OpenCloudUserAllocation): () => Promise<void> {
    return () => this.withUserMutation(user.uid, 'allocation', async () => {
      if (user.storageQuantity === 0 && this.availableQuantity() >= 1) {
        await this.allocationAction()({ uid: user.uid, storageQuantity: 1 });
      } else {
        throw new Error('No storage unit is available to assign.');
      }
    });
  }

  roleOptions(user: OpenCloudUserAllocation): string[] {
    return this.isOwner(user) ? [Role.Owner, ...this.editableRoles] : this.editableRoles;
  }

  selectedRoles(user: OpenCloudUserAllocation): string[] {
    return this.pendingRoles()[user.uid] ?? user.roles;
  }

  isOwner(user: OpenCloudUserAllocation): boolean {
    return user.roles.includes(Role.Owner);
  }

  roleOptionDisabled(role: string, userID: string): boolean {
    return role === Role.Owner || this.pendingRoleIDs().has(userID) || this.userRemovalPending(userID);
  }

  toggleRoleActionFor(user: OpenCloudUserAllocation, role: string): () => Promise<void> {
    return () => this.withUserMutation(user.uid, 'role', async () => {
      if (role === Role.Owner || !this.editableRoles.includes(role as Role)) {
        throw new Error('This role cannot be changed.');
      }

      const currentRoles = this.selectedRoles(user);
      const selectedRoles = new Set(currentRoles.filter((currentRole) =>
        this.editableRoles.includes(currentRole as Role),
      ));
      if (selectedRoles.has(role)) selectedRoles.delete(role);
      else selectedRoles.add(role);

      const nextRoles = this.editableRoles.filter((editableRole) => selectedRoles.has(editableRole));
      const nextDisplayRoles = this.isOwner(user) ? [Role.Owner, ...nextRoles] : nextRoles;
      await this.rolesAction()({ uid: user.uid, roles: nextRoles });
      this.pendingRoles.update((roles) => ({ ...roles, [user.uid]: nextDisplayRoles }));
    });
  }

  setInviteRoleSelected(role: string, selected: boolean): void {
    if (!this.editableRoles.includes(role as Role) || this.invitePending()) return;
    const current = this.inviteRoles();
    this.inviteRoles.set(selected
      ? [...new Set([...current, role])]
      : current.filter((currentRole) => currentRole !== role));
  }

  canInvite(): boolean {
    return Boolean(this.email().trim())
      && (Math.min(this.inviteQuantity(), this.availableQuantity()) > 0 || this.inviteRoles().length > 0);
  }

  removeUserActionFor(user: OpenCloudUserAllocation): () => Promise<void> {
    return () => this.withUserMutation(user.uid, 'removal', () => this.removeUserAction()({ uid: user.uid }));
  }

  userMutationPending(userID: string): boolean {
    return this.pendingRoleIDs().has(userID)
      || this.pendingAllocationIDs().has(userID)
      || this.userRemovalPending(userID);
  }

  userRemovalPending(userID: string): boolean {
    return this.pendingRemovalIDs().has(userID);
  }

  private async withUserMutation(
    userID: string,
    kind: 'role' | 'allocation' | 'removal',
    action: () => Promise<void>,
  ): Promise<void> {
    const pendingIDs = kind === 'role'
      ? this.pendingRoleIDs
      : kind === 'allocation'
        ? this.pendingAllocationIDs
        : this.pendingRemovalIDs;
    const blocked = kind === 'removal'
      ? this.userMutationPending(userID)
      : pendingIDs().has(userID) || this.userRemovalPending(userID);
    if (blocked) {
      throw new Error('An update for this user is already in progress.');
    }
    pendingIDs.update((ids) => new Set(ids).add(userID));
    try {
      await action();
    } finally {
      pendingIDs.update((ids) => {
        const next = new Set(ids);
        next.delete(userID);
        return next;
      });
    }
  }

  roleDescription(role: string): string {
    return this.roleDescriptions[role as Role] ?? '';
  }

  roleLabel(role: string): string {
    switch (role.toLowerCase()) {
      case 'owner': return 'Owner';
      case 'administrator': return 'Admin';
      case 'billing': return 'Billing';
      default: return role;
    }
  }

}