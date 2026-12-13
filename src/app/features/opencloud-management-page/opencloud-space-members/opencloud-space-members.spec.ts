import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OpenCloudSpaceMembers } from './opencloud-space-members';

describe('OpenCloudSpaceMembers', () => {
  let fixture: ComponentFixture<OpenCloudSpaceMembers>;
  let component: OpenCloudSpaceMembers;
  const addMemberAction = vi.fn().mockResolvedValue(undefined);
  const removeMemberAction = vi.fn().mockResolvedValue(undefined);

  beforeEach(async () => {
    vi.clearAllMocks();
    await TestBed.configureTestingModule({ imports: [OpenCloudSpaceMembers] }).compileComponents();
    fixture = TestBed.createComponent(OpenCloudSpaceMembers);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('space', {
      id: 'space-1',
      name: 'Design team',
      storageQuantity: 1,
      memberCount: 1,
      members: [{ permissionID: 'permission-1', uid: 'existing-person' }],
    });
    fixture.componentRef.setInput('addMemberAction', addMemberAction);
    fixture.componentRef.setInput('removeMemberAction', removeMemberAction);
    fixture.detectChanges();
  });

  it('adds an existing OpenCloud user by email', async () => {
    component.email.set(' new@example.com ');

    await component.submitAddMemberAction();

    expect(addMemberAction).toHaveBeenCalledWith({ spaceID: 'space-1', email: 'new@example.com' });
    expect(component.email()).toBe('');
  });

  it('does not add a member while busy', async () => {
    component.email.set('new@example.com');
    fixture.componentRef.setInput('busy', true);
    fixture.detectChanges();

    await expect(component.submitAddMemberAction()).rejects.toThrow('Provide an email address.');

    expect(addMemberAction).not.toHaveBeenCalled();
  });

  it('does not add an empty email', async () => {
    await expect(component.submitAddMemberAction()).rejects.toThrow('Provide an email address.');

    expect(addMemberAction).not.toHaveBeenCalled();
  });

  it('paginates long member lists', () => {
    fixture.componentRef.setInput('space', {
      id: 'space-1',
      name: 'Design team',
      storageQuantity: 1,
      memberCount: 12,
      members: Array.from({ length: 12 }, (_, index) => ({
        permissionID: `permission-${index}`,
        displayName: `Member ${index}`,
      })),
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.member-row')).toHaveLength(5);
    component.onPageChange({ pageIndex: 1, pageSize: 5, length: 12 });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.member-row')).toHaveLength(5);
    expect(fixture.nativeElement.querySelector('.member-info strong')?.textContent).toBe('Member 5');
  });
});
