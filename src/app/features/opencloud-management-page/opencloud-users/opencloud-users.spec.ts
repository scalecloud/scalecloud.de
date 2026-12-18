import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Role } from 'src/app/core/permission-store/roles';
import { OpenCloudUsers } from './opencloud-users';

describe('OpenCloudUsers', () => {
  let fixture: ComponentFixture<OpenCloudUsers>;
  let component: OpenCloudUsers;
  const inviteAction = vi.fn().mockResolvedValue(undefined);
  const allocationAction = vi.fn().mockResolvedValue(undefined);
  const rolesAction = vi.fn().mockResolvedValue(undefined);
  const removeUserAction = vi.fn().mockResolvedValue(undefined);

  beforeEach(async () => {
    vi.clearAllMocks();
    await TestBed.configureTestingModule({ imports: [OpenCloudUsers] }).compileComponents();
    fixture = TestBed.createComponent(OpenCloudUsers);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('users', []);
    fixture.componentRef.setInput('availableQuantity', 4);
    fixture.componentRef.setInput('storageAmount', 1);
    fixture.componentRef.setInput('storageUnit', 'TB');
    fixture.componentRef.setInput('inviteAction', inviteAction);
    fixture.componentRef.setInput('allocationAction', allocationAction);
    fixture.componentRef.setInput('rolesAction', rolesAction);
    fixture.componentRef.setInput('removeUserAction', removeUserAction);
    fixture.detectChanges();
  });

  it('invites a storage-only user without a User role', async () => {
    component.email.set('new@example.com');
    component.inviteQuantity.set(2);

    await component.submitInviteAction();

    expect(inviteAction).toHaveBeenCalledWith({ email: 'new@example.com', storageQuantity: 2, roles: [] });
  });

  it('does not invite a user when no quantity is available', async () => {
    component.email.set('new@example.com');
    fixture.componentRef.setInput('availableQuantity', 0);

    await expect(component.submitInviteAction()).rejects.toThrow();

    expect(inviteAction).not.toHaveBeenCalled();
  });

  it('allows reducing an assigned user to zero storage', async () => {
    const user = { uid: 'user-1', email: 'user@example.com', roles: [], openCloudLinked: true, storageQuantity: 1 };
    await component.allocationActionFor(user, -1)();
    expect(allocationAction).toHaveBeenCalledWith({ uid: 'user-1', storageQuantity: 0 });
  });

  it('allows mutations for different users concurrently while locking the same user', async () => {
    let releaseFirst!: () => void;
    allocationAction.mockImplementationOnce(() => new Promise<void>((resolve) => {
      releaseFirst = resolve;
    }));
    const firstUser = {
      uid: 'user-1', email: 'one@example.com', roles: [], openCloudLinked: true, storageQuantity: 2,
    };
    const secondUser = {
      uid: 'user-2', email: 'two@example.com', roles: [], openCloudLinked: true, storageQuantity: 2,
    };

    const firstUpdate = component.allocationActionFor(firstUser, -1)();
    await Promise.resolve();
    expect(component.userMutationPending(firstUser.uid)).toBe(true);
    expect(component.userMutationPending(secondUser.uid)).toBe(false);
    await expect(component.allocationActionFor(firstUser, -1)()).rejects.toThrow();

    await component.allocationActionFor(secondUser, -1)();
    expect(allocationAction).toHaveBeenCalledTimes(2);
    expect(component.userMutationPending(secondUser.uid)).toBe(false);

    releaseFirst();
    await firstUpdate;
    expect(component.userMutationPending(firstUser.uid)).toBe(false);
  });

  it('allows inviting an admin with no storage', async () => {
    component.email.set('admin@example.com');
    component.inviteQuantity.set(0);
    component.setInviteRoleSelected('Administrator', true);

    await component.submitInviteAction();

    expect(inviteAction).toHaveBeenCalledWith({
      email: 'admin@example.com',
      storageQuantity: 0,
      roles: ['Administrator'],
    });
  });

  it('keeps the invite email field enabled when no storage is available', () => {
    fixture.componentRef.setInput('availableQuantity', 0);
    fixture.componentRef.setInput('showInviteForm', true);
    fixture.detectChanges();

    const emailInput = fixture.nativeElement.querySelector('#invite-email') as HTMLInputElement;
    expect(emailInput.disabled).toBe(false);
  });

  it('does not allow a zero-storage invitation without an admin or billing role', async () => {
    component.email.set('person@example.com');
    component.inviteQuantity.set(0);

    await expect(component.submitInviteAction()).rejects.toThrow();

    expect(inviteAction).not.toHaveBeenCalled();
  });

  it('allows clearing all OpenCloud roles', async () => {
    const user = {
      uid: 'user-1', email: 'user@example.com', roles: ['Billing'], openCloudLinked: true,
      storageQuantity: 0,
    };
    await component.toggleRoleActionFor(user, 'Billing')();

    expect(rolesAction).toHaveBeenCalledWith({ uid: 'user-1', roles: [] });
    expect(component.selectedRoles(user)).toEqual([]);
  });

  it('renders the shared avatar component for OpenCloud users', () => {
    fixture.componentRef.setInput('users', [{
      uid: 'authentik-user-1',
      email: 'sembeth@example.com',
      roles: [],
      openCloudLinked: true,
      storageQuantity: 0,
    }]);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-user-avatar .user-avatar')?.textContent?.trim()).toBe('SE');
  });

  it('renders a 30-day usage graph for a user with history', () => {
    fixture.componentRef.setInput('users', [{
      uid: 'user-1',
      email: 'user@example.com',
      roles: [],
      openCloudLinked: true,
      storageQuantity: 2,
      usedQuantity: 0.5,
      dailyUsage: [
        { date: '2026-10-01', usedQuantity: 0.4 },
        { date: '2026-10-02', usedQuantity: 0.5 },
      ],
    }]);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('30-day usage');
    expect(fixture.nativeElement.querySelector('svg[role="img"]')?.getAttribute('aria-label'))
      .toBe('30-day storage usage for user@example.com');
  });

  it('does not show decimal places for whole-number storage allocations', () => {
    fixture.componentRef.setInput('users', [{
      uid: 'user-1',
      email: 'user@example.com',
      roles: [],
      openCloudLinked: true,
      storageQuantity: 2,
    }]);
    fixture.detectChanges();

    const allocation = fixture.nativeElement.querySelector('.allocation-control .allocation-value') as HTMLElement;
    expect(allocation.textContent?.trim()).toBe('2');
    expect(fixture.nativeElement.querySelector('.person-info > strong')?.textContent?.trim())
      .toBe('user@example.com');
    expect(fixture.nativeElement.textContent).toContain('Used 0 of 2 TB');
    expect(fixture.nativeElement.querySelector('.usage-actions strong')?.textContent?.trim()).toBe('0 %');
  });

  it('saves a role change immediately', async () => {
    const user = {
      uid: 'user-1', email: 'user@example.com', roles: [], openCloudLinked: true,
      storageQuantity: 1,
    };
    await component.toggleRoleActionFor(user, 'Billing')();

    expect(rolesAction).toHaveBeenCalledWith({ uid: 'user-1', roles: ['Billing'] });
    expect(component.selectedRoles(user)).toEqual(['Billing']);
  });

  it('allows storage allocation while a role update is pending', async () => {
    let resolveRoleUpdate!: () => void;
    rolesAction.mockImplementationOnce(() => new Promise<void>((resolve) => {
      resolveRoleUpdate = resolve;
    }));
    const user = {
      uid: 'user-1', email: 'user@example.com', roles: [], openCloudLinked: true,
      storageQuantity: 2,
    };
    fixture.componentRef.setInput('users', [user]);
    fixture.detectChanges();

    const roleButton = fixture.nativeElement.querySelector(
      '.role-chip-list[role="group"] app-async-button button',
    ) as HTMLButtonElement;
    roleButton.click();
    fixture.detectChanges();
    await vi.waitFor(() => expect(rolesAction).toHaveBeenCalledWith({
      uid: user.uid,
      roles: [Role.Administrator],
    }));

    const storageButtons = fixture.nativeElement.querySelectorAll(
      '.sc-stepper app-async-button button',
    ) as NodeListOf<HTMLButtonElement>;
    expect(storageButtons[1].disabled).toBe(false);
    storageButtons[1].click();

    expect(allocationAction).toHaveBeenCalledWith({ uid: user.uid, storageQuantity: 3 });

    resolveRoleUpdate();
    await fixture.whenStable();
  });

  it('lets the owner toggle admin and billing while keeping the Owner role locked', async () => {
    const user = {
      uid: 'user-1', email: 'user@example.com', roles: [], openCloudLinked: true,
      storageQuantity: 1,
    };
    const owner = { ...user, uid: 'owner-1', roles: ['Owner', 'Administrator', 'Billing'] };

    expect(component.roleOptions(user)).toEqual([Role.Administrator, Role.Billing]);
    expect(component.roleOptions(owner)).toEqual([Role.Owner, Role.Administrator, Role.Billing]);
    expect(component.roleOptionDisabled(Role.Owner, owner.uid)).toBe(true);
    expect(component.roleOptionDisabled(Role.Administrator, owner.uid)).toBe(false);
    expect(component.roleOptionDisabled(Role.Billing, owner.uid)).toBe(false);

    await component.toggleRoleActionFor(owner, Role.Administrator)();

    expect(rolesAction).toHaveBeenCalledWith({ uid: 'owner-1', roles: ['Billing'] });
    expect(component.selectedRoles(owner)).toEqual(['Owner', 'Billing']);
  });

  it('renders owner roles as async chips and only disables the Owner chip', () => {
    fixture.componentRef.setInput('users', [{
      uid: 'owner-1', email: 'owner@example.com', roles: ['Owner', 'Administrator', 'Billing'],
      openCloudLinked: true, storageQuantity: 1,
    }]);
    fixture.detectChanges();

    const roleButtons = Array.from(
      fixture.nativeElement.querySelectorAll('.role-chip-list[role="group"] app-async-button button'),
    ) as HTMLButtonElement[];

    expect(roleButtons).toHaveLength(3);
    expect(roleButtons.map((button) => button.disabled)).toEqual([true, false, false]);
    expect(roleButtons.every((button) => button.hasAttribute('aria-pressed'))).toBe(true);
  });

  it('locks role chips for a user while a role update is pending', async () => {
    let resolveFirstUpdate!: () => void;
    rolesAction.mockImplementationOnce(() => new Promise<void>((resolve) => {
      resolveFirstUpdate = resolve;
    }));
    const user = {
      uid: 'user-1', email: 'user@example.com', roles: [], openCloudLinked: true,
      storageQuantity: 1,
    };
    fixture.componentRef.setInput('users', [user]);
    fixture.detectChanges();

    const roleButtons = Array.from(
      fixture.nativeElement.querySelectorAll('.role-chip-list[role="group"] app-async-button button'),
    ) as HTMLButtonElement[];
    roleButtons[0].click();
    fixture.detectChanges();
    await vi.waitFor(() => expect(rolesAction).toHaveBeenCalledTimes(1));

    expect(roleButtons[0].disabled).toBe(true);
    expect(roleButtons[1].disabled).toBe(true);

    resolveFirstUpdate();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(roleButtons[1].disabled).toBe(false);
    });
    expect(component.selectedRoles(user)).toEqual([Role.Administrator]);
  });

  it('does not change selected roles when the update fails', async () => {
    const user = {
      uid: 'user-1', email: 'user@example.com', roles: ['Billing'], openCloudLinked: true,
      storageQuantity: 1,
    };
    rolesAction.mockRejectedValueOnce(new Error('update failed'));

    await expect(component.toggleRoleActionFor(user, 'Billing')()).rejects.toThrow('update failed');

    expect(component.selectedRoles(user)).toEqual(['Billing']);
  });

  it('filters users and paginates the matching results', () => {
    fixture.componentRef.setInput('users', Array.from({ length: 30 }, (_, index) => ({
      uid: `user-${index}`,
      email: `person-${index}@example.com`,
      roles: [],
      openCloudLinked: true,
      storageQuantity: 1,
    })));
    fixture.detectChanges();

    expect(component.visibleUsers()).toHaveLength(25);
    component.onPageChange({ pageIndex: 1, pageSize: 25, length: 30 });
    expect(component.visibleUsers()).toHaveLength(5);

    fixture.componentRef.setInput('searchQuery', 'PERSON-2');
    fixture.detectChanges();
    expect(component.filteredUsers()).toHaveLength(11);
    expect(component.pageIndex()).toBe(0);
  });
});