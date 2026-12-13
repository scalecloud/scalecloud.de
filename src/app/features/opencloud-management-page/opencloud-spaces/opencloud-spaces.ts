import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, signal } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { MatCard, MatCardContent } from '@angular/material/card';
import { MatPaginator, PageEvent } from '@angular/material/paginator';
import { MatFormField, MatLabel, MatSuffix } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { OpenCloudSpaceMembers } from '../opencloud-space-members/opencloud-space-members';
import {
  OpenCloudAddSpaceMemberRequest,
  OpenCloudCreateSpaceRequest,
  OpenCloudDeleteSpaceRequest,
  OpenCloudRemoveSpaceMemberRequest,
  OpenCloudSpaceAllocation,
} from '../opencloud-management-model';
import { OpenCloudAllocationHeader } from '../opencloud-allocation-header/opencloud-allocation-header';
import { OpenCloudStorageUsage } from '../opencloud-storage-usage/opencloud-storage-usage';
import { AsyncButton } from 'src/app/shared/async-button/async-button';

@Component({
  selector: 'app-opencloud-spaces',
  templateUrl: './opencloud-spaces.html',
  styleUrl: './opencloud-spaces.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIcon, MatCard, MatCardContent, MatPaginator, MatFormField, MatLabel, MatSuffix, MatInput, OpenCloudSpaceMembers, OpenCloudAllocationHeader, OpenCloudStorageUsage, AsyncButton],
})
export class OpenCloudSpaces {
  readonly spaces = input.required<OpenCloudSpaceAllocation[]>();
  readonly searchQuery = input('');
  readonly availableQuantity = input.required<number>();
  readonly storageAmount = input.required<number>();
  readonly storageUnit = input.required<string>();
  readonly showCreateForm = input(false);
  readonly createAction = input.required<(request: Omit<OpenCloudCreateSpaceRequest, 'subscriptionID'>) => Promise<void>>();
  readonly allocationAction = input.required<(request: { spaceID: string; storageQuantity: number }) => Promise<void>>();
  readonly addMemberAction = input.required<(request: Omit<OpenCloudAddSpaceMemberRequest, 'subscriptionID'>) => Promise<void>>();
  readonly removeMemberAction = input.required<(request: Omit<OpenCloudRemoveSpaceMemberRequest, 'subscriptionID'>) => Promise<void>>();
  readonly deleteSpaceAction = input.required<(request: Omit<OpenCloudDeleteSpaceRequest, 'subscriptionID'>) => Promise<void>>();
  readonly name = signal('');
  readonly initialQuantity = signal(1);
  readonly createPending = signal(false);
  private readonly pendingSpaceIDs = signal(new Set<string>());
  readonly pageSize = signal(25);
  readonly pageIndex = linkedSignal(() => {
    this.searchQuery();
    return 0;
  });
  readonly filteredSpaces = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    if (!query) return this.spaces();
    return this.spaces().filter((space) =>
      space.name.toLowerCase().includes(query)
      || space.members.some((member) =>
        (member.displayName ?? '').toLowerCase().includes(query)
        || (member.email ?? '').toLowerCase().includes(query),
      ),
    );
  });
  readonly visibleSpaces = computed(() => {
    const start = this.pageIndex() * this.pageSize();
    return this.filteredSpaces().slice(start, start + this.pageSize());
  });
  onPageChange(event: PageEvent): void {
    this.pageIndex.set(event.pageIndex);
    this.pageSize.set(event.pageSize);
  }

  readonly submitCreateAction = async (): Promise<void> => {
    const name = this.name().trim();
    if (this.createPending()) throw new Error('Space creation is already in progress.');
    if (!name || this.availableQuantity() < 1 || this.initialQuantity() < 1) {
      throw new Error('Provide a space name and storage allocation.');
    }
    this.createPending.set(true);
    try {
      await this.createAction()({ name, storageQuantity: this.initialQuantity() });
      this.name.set('');
      this.initialQuantity.set(1);
    } finally {
      this.createPending.set(false);
    }
  };

  setInitialQuantity(value: string): void {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      this.initialQuantity.set(Math.min(this.availableQuantity(), Math.max(1, Math.floor(parsed))));
    }
  }

  allocationActionFor(space: OpenCloudSpaceAllocation, change: number): () => Promise<void> {
    return () => this.withSpaceMutation(space.id, async () => {
      const next = space.storageQuantity + change;
      if (next < 1 || next > space.storageQuantity + this.availableQuantity()) {
        throw new Error('Storage allocation is outside the available range.');
      }
      await this.allocationAction()({ spaceID: space.id, storageQuantity: next });
    });
  }

  assignFirstUnitActionFor(space: OpenCloudSpaceAllocation): () => Promise<void> {
    return () => this.withSpaceMutation(space.id, () =>
      this.allocationAction()({ spaceID: space.id, storageQuantity: 1 }));
  }

  deleteSpaceActionFor(space: OpenCloudSpaceAllocation): () => Promise<void> {
    return () => this.withSpaceMutation(space.id, () =>
      this.deleteSpaceAction()({ spaceID: space.id }));
  }

  addMemberActionFor(space: OpenCloudSpaceAllocation): (request: Omit<OpenCloudAddSpaceMemberRequest, 'subscriptionID'>) => Promise<void> {
    return (request) => this.withSpaceMutation(space.id, () => this.addMemberAction()(request));
  }

  removeMemberActionFor(space: OpenCloudSpaceAllocation): (request: Omit<OpenCloudRemoveSpaceMemberRequest, 'subscriptionID'>) => Promise<void> {
    return (request) => this.withSpaceMutation(space.id, () => this.removeMemberAction()(request));
  }

  spaceMutationPending(spaceID: string): boolean {
    return this.pendingSpaceIDs().has(spaceID);
  }

  private async withSpaceMutation(spaceID: string, action: () => Promise<void>): Promise<void> {
    if (this.spaceMutationPending(spaceID)) {
      throw new Error('An update for this space is already in progress.');
    }
    this.pendingSpaceIDs.update((ids) => new Set(ids).add(spaceID));
    try {
      await action();
    } finally {
      this.pendingSpaceIDs.update((ids) => {
        const next = new Set(ids);
        next.delete(spaceID);
        return next;
      });
    }
  }

}