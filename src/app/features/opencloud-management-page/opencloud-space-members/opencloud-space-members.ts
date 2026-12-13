import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, signal } from '@angular/core';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatPaginator, PageEvent } from '@angular/material/paginator';
import { OpenCloudAddSpaceMemberRequest, OpenCloudRemoveSpaceMemberRequest, OpenCloudSpaceAllocation } from '../opencloud-management-model';
import { AsyncButton } from 'src/app/shared/async-button/async-button';

@Component({
  selector: 'app-opencloud-space-members',
  templateUrl: './opencloud-space-members.html',
  styleUrl: './opencloud-space-members.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatFormField, MatLabel, MatInput, MatPaginator, AsyncButton],
})
export class OpenCloudSpaceMembers {
  readonly space = input.required<OpenCloudSpaceAllocation>();
  readonly busy = input(false);
  readonly addMemberAction = input.required<(request: Omit<OpenCloudAddSpaceMemberRequest, 'subscriptionID'>) => Promise<void>>();
  readonly removeMemberAction = input.required<(request: Omit<OpenCloudRemoveSpaceMemberRequest, 'subscriptionID'>) => Promise<void>>();
  readonly email = signal('');
  readonly pageSize = signal(5);
  readonly pageIndex = linkedSignal({
    source: () => this.space().members,
    computation: () => 0,
  });
  readonly visibleMembers = computed(() => {
    const start = this.pageIndex() * this.pageSize();
    return this.space().members.slice(start, start + this.pageSize());
  });

  onPageChange(event: PageEvent): void {
    this.pageIndex.set(event.pageIndex);
    this.pageSize.set(event.pageSize);
  }

  readonly submitAddMemberAction = async (): Promise<void> => {
    const email = this.email().trim();
    if (this.busy() || !email) throw new Error('Provide an email address.');
    await this.addMemberAction()({ spaceID: this.space().id, email });
    this.email.set('');
  };

  removeMemberActionFor(permissionID: string): () => Promise<void> {
    return () => this.removeMemberAction()({ spaceID: this.space().id, permissionID });
  }
}
