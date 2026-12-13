import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OpenCloudSpaceMembers } from '../opencloud-space-members/opencloud-space-members';
import { OpenCloudSpaces } from './opencloud-spaces';

describe('OpenCloudSpaces', () => {
  let fixture: ComponentFixture<OpenCloudSpaces>;
  let component: OpenCloudSpaces;
  const createAction = vi.fn().mockResolvedValue(undefined);
  const allocationAction = vi.fn().mockResolvedValue(undefined);
  const addMemberAction = vi.fn().mockResolvedValue(undefined);
  const removeMemberAction = vi.fn().mockResolvedValue(undefined);
  const deleteSpaceAction = vi.fn().mockResolvedValue(undefined);

  beforeEach(async () => {
    vi.clearAllMocks();
    await TestBed.configureTestingModule({ imports: [OpenCloudSpaces] }).compileComponents();
    fixture = TestBed.createComponent(OpenCloudSpaces);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('spaces', []);
    fixture.componentRef.setInput('availableQuantity', 3);
    fixture.componentRef.setInput('storageAmount', 1);
    fixture.componentRef.setInput('storageUnit', 'TB');
    fixture.componentRef.setInput('createAction', createAction);
    fixture.componentRef.setInput('allocationAction', allocationAction);
    fixture.componentRef.setInput('addMemberAction', addMemberAction);
    fixture.componentRef.setInput('removeMemberAction', removeMemberAction);
    fixture.componentRef.setInput('deleteSpaceAction', deleteSpaceAction);
    fixture.detectChanges();
  });

  it('creates a space with its initial storage allocation', async () => {
    component.name.set('Design team');
    component.initialQuantity.set(2);

    await component.submitCreateAction();

    expect(createAction).toHaveBeenCalledWith({ name: 'Design team', storageQuantity: 2 });
  });

  it('does not create a space when no quantity is available', async () => {
    component.name.set('Design team');
    fixture.componentRef.setInput('availableQuantity', 0);

    await expect(component.submitCreateAction()).rejects.toThrow('Provide a space name and storage allocation.');

    expect(createAction).not.toHaveBeenCalled();
  });

  it('allows mutations for different spaces concurrently while locking the same space', async () => {
    let releaseFirst!: () => void;
    allocationAction.mockImplementationOnce(() => new Promise<void>((resolve) => {
      releaseFirst = resolve;
    }));
    const firstSpace = { id: 'space-1', name: 'Design', storageQuantity: 2, memberCount: 0, members: [] };
    const secondSpace = { id: 'space-2', name: 'Engineering', storageQuantity: 2, memberCount: 0, members: [] };

    const firstUpdate = component.allocationActionFor(firstSpace, -1)();
    await Promise.resolve();
    expect(component.spaceMutationPending(firstSpace.id)).toBe(true);
    expect(component.spaceMutationPending(secondSpace.id)).toBe(false);
    await expect(component.allocationActionFor(firstSpace, -1)()).rejects.toThrow();

    await component.allocationActionFor(secondSpace, -1)();
    expect(allocationAction).toHaveBeenCalledTimes(2);
    expect(component.spaceMutationPending(secondSpace.id)).toBe(false);

    releaseFirst();
    await firstUpdate;
    expect(component.spaceMutationPending(firstSpace.id)).toBe(false);
  });

  it('renders the space usage and allocation clearly', () => {
    fixture.componentRef.setInput('spaces', [{
      id: 'space-1',
      name: 'Design team',
      memberCount: 3,
      storageQuantity: 2,
      usedQuantity: 0.5,
      members: [],
      dailyUsage: [
        { date: '2026-10-01', usedQuantity: 0.4 },
        { date: '2026-10-02', usedQuantity: 0.5 },
      ],
    }]);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Used 0.5 of 2 TB');
    expect(fixture.nativeElement.textContent).not.toContain('Allocated');
    expect(fixture.nativeElement.querySelector('.space-card app-opencloud-storage-usage')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.space-card app-opencloud-space-members')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.space-identity')?.parentElement?.classList.contains('allocation-identity'))
      .toBe(true);
    const usageActions = fixture.nativeElement.querySelector('app-opencloud-storage-usage .usage-actions');
    expect(usageActions?.querySelector('strong')?.textContent?.trim()).toBe('25 %');
    expect(usageActions?.querySelector('.allocation-control')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('app-opencloud-storage-usage .allocation-value')?.textContent?.trim())
      .toBe('2');
    expect(fixture.nativeElement.querySelector('.allocation-details app-opencloud-space-members')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('mat-progress-bar')?.getAttribute('aria-valuenow')).toBe('25');
    expect(fixture.nativeElement.querySelector('svg[role="img"]')?.getAttribute('aria-label'))
      .toBe('30-day storage usage for Design team');
  });

  it('adds a person by email, removes listed members, and deletes a space', async () => {
    const space = {
      id: 'space-1',
      name: 'Design team',
      memberCount: 1,
      storageQuantity: 2,
      members: [{
        permissionID: 'permission-1',
        uid: 'person-1',
        userID: 'cloud-user-1',
        displayName: 'Existing member',
        email: 'existing@example.com',
      }],
    };
    fixture.componentRef.setInput('spaces', [space]);
    fixture.detectChanges();

    const membersComponent = fixture.debugElement.query(By.directive(OpenCloudSpaceMembers))
      .injector.get(OpenCloudSpaceMembers);
    membersComponent.email.set('new@example.com');
    await membersComponent.submitAddMemberAction();
    await membersComponent.removeMemberActionFor('permission-1')();
    await component.deleteSpaceActionFor(space)();

    expect(removeMemberAction).toHaveBeenCalledWith({ spaceID: 'space-1', permissionID: 'permission-1' });
    expect(addMemberAction).toHaveBeenCalledWith({ spaceID: 'space-1', email: 'new@example.com' });
    expect(deleteSpaceAction).toHaveBeenCalledWith({ spaceID: 'space-1' });
  });

  it('filters spaces and paginates the matching results', () => {
    fixture.componentRef.setInput('spaces', Array.from({ length: 30 }, (_, index) => ({
      id: `space-${index}`,
      name: `Team ${index}`,
      memberCount: 0,
      storageQuantity: 1,
      members: [],
    })));
    fixture.detectChanges();

    expect(component.visibleSpaces()).toHaveLength(25);
    component.onPageChange({ pageIndex: 1, pageSize: 25, length: 30 });
    expect(component.visibleSpaces()).toHaveLength(5);

    fixture.componentRef.setInput('searchQuery', 'TEAM 2');
    fixture.detectChanges();
    expect(component.filteredSpaces()).toHaveLength(11);
    expect(component.pageIndex()).toBe(0);
  });
});