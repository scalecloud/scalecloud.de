import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Role } from 'src/app/core/permission-store/roles';
import { avatarColorsForUid } from 'src/app/shared/avatar-colors';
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
    const user = { uid: 'user-1', email: 'user@example.com', roles: [], openCloudLinked: true, storageQuantity: 1, isOwner: false };
    await component.allocationActionFor(user, -1)();
    expect(allocationAction).toHaveBeenCalledWith({ uid: 'user-1', storageQuantity: 0, isOwner: false });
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
      storageQuantity: 0, isOwner: false,
    };
    component.setRoleSelected(user, 'Billing', false);
    await component.saveRolesActionFor(user)();

    expect(rolesAction).toHaveBeenCalledWith({ uid: 'user-1', roles: [] });
  });

  it('uses the same two-letter initials as the account header', () => {
    expect(component.initial('sembeth@example.com')).toBe('SE');
    expect(component.initial('mary.jane@example.com')).toBe('MJ');
  });

  it('uses the shared UID-based avatar palette', () => {
    expect(component.avatarColors('authentik-user-1')).toEqual(avatarColorsForUid('authentik-user-1'));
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
      isOwner: false,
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
      isOwner: false,
    }]);
    fixture.detectChanges();

    const allocation = fixture.nativeElement.querySelector('.allocation-control .allocation-value') as HTMLElement;
    expect(allocation.textContent?.trim()).toBe('2');
    expect(fixture.nativeElement.querySelector('.person-info > strong')?.textContent?.trim())
      .toBe('user@example.com');
    expect(fixture.nativeElement.textContent).toContain('Used 0 of 2 TB');
    expect(fixture.nativeElement.querySelector('.usage-actions strong')?.textContent?.trim()).toBe('0 %');
  });

  it('stages role changes and sends them when saved', async () => {
    const user = {
      uid: 'user-1', email: 'user@example.com', roles: [], openCloudLinked: true,
      storageQuantity: 1, isOwner: false,
    };
    component.setRoleSelected(user, 'Billing', true);
    expect(component.rolesChanged(user)).toBe(true);
    await component.saveRolesActionFor(user)();

    expect(rolesAction).toHaveBeenCalledWith({ uid: 'user-1', roles: ['Billing'] });
  });

  it('always shows all editable role chips, including for the owner', () => {
    const user = {
      uid: 'user-1', email: 'user@example.com', roles: [], openCloudLinked: true,
      storageQuantity: 1, isOwner: false,
    };
    const owner = { ...user, uid: 'owner-1', isOwner: true, roles: ['Owner', 'Administrator', 'Billing'] };

    expect(component.roleOptions(user)).toEqual([Role.Administrator, Role.Billing]);
    expect(component.roleOptions(owner)).toEqual([Role.Owner, Role.Administrator, Role.Billing]);
    expect(component.roleOptionDisabled(owner)).toBe(true);
  });

  it('filters users and paginates the matching results', () => {
    fixture.componentRef.setInput('users', Array.from({ length: 30 }, (_, index) => ({
      uid: `user-${index}`,
      email: `person-${index}@example.com`,
      roles: [],
      openCloudLinked: true,
      storageQuantity: 1,
      isOwner: false,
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