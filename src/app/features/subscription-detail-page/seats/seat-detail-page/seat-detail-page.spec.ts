import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { describe, beforeEach, afterEach, it, expect, vi } from 'vitest';
import { of, Subject, throwError } from 'rxjs';

import { SeatDetailPage } from './seat-detail-page';
import { SeatDetailReply } from '../seats-model';
import { Log } from 'src/app/core/logging/log';
import { ReturnUrl } from 'src/app/core/redirect/return-url';
import { SnackBar } from 'src/app/core/snackbar/snack-bar';
import { Role } from 'src/app/core/permission-store/roles';
import { SeatDetailClient } from './seat-detail-client';

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeSeat(overrides = {}) {
  return {
    subscriptionID: 'sub-1',
    uid: 'u1',
    email: 'alice@example.com',
    emailVerified: true,
    roles: [Role.Administrator],
    ...overrides,
  };
}

function makeReply(overrides: Partial<SeatDetailReply> = {}): SeatDetailReply {
  return {
    selectedSeat: makeSeat(),
    mySeat: makeSeat({ uid: 'me', email: 'me@example.com', roles: [Role.Administrator, Role.Owner] }),
    ...overrides,
  };
}

// ── Mocks ─────────────────────────────────────────────────────────────────────

function buildMocks() {
  return {
    seatDetailClient: {
      getSeat: vi.fn(),
      updateSeat: vi.fn(),
      deleteSeat: vi.fn(),
    },
    log: { error: vi.fn() },
    snackBar: { error: vi.fn(), info: vi.fn() },
    returnUrl: { openReturnURL: vi.fn() },
    dialog: { open: vi.fn() },
    route: {
      snapshot: {
        paramMap: { get: vi.fn((key: string) => key === 'subscriptionID' ? 'sub-1' : 'u1') },
      },
    },
  };
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('SeatDetailPage', () => {
  let component: SeatDetailPage;
  let fixture: ComponentFixture<SeatDetailPage>;
  let mocks: ReturnType<typeof buildMocks>;

  beforeEach(async () => {
    mocks = buildMocks();
    mocks.seatDetailClient.getSeat.mockReturnValue(of(makeReply()));

    await TestBed.configureTestingModule({
      imports: [SeatDetailPage],
      providers: [
        { provide: SeatDetailClient, useValue: mocks.seatDetailClient },
        { provide: Log, useValue: mocks.log },
        { provide: SnackBar, useValue: mocks.snackBar },
        { provide: ReturnUrl, useValue: mocks.returnUrl },
        { provide: MatDialog, useValue: mocks.dialog },
        { provide: ActivatedRoute, useValue: mocks.route },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SeatDetailPage);
    component = fixture.componentInstance;
  });

  afterEach(() => vi.clearAllMocks());

  // ── Creation ────────────────────────────────────────────────────────────────
  it('should create', () => {
    expect(component).toBeTruthy();
  });

  // ── loadSeatDetail ──────────────────────────────────────────────────────────
  it('loads seat detail and stores reply', async () => {
    component.loadSeatDetail();
    await fixture.whenStable();
    expect(component.seatDetailReply()).not.toBeNull();
    expect(component.loading()).toBe(false);
  });

  it('sets error to true when subscriptionID is missing', async () => {
    mocks.route.snapshot.paramMap.get.mockReturnValue(null);
    component.loadSeatDetail();
    await fixture.whenStable();
    expect(component.error()).toBe(true);
  });

  it('sets error to true when uid is missing', async () => {
    mocks.route.snapshot.paramMap.get.mockImplementation((key: string) =>
      key === 'subscriptionID' ? 'sub-1' : null
    );
    component.loadSeatDetail();
    await fixture.whenStable();
    expect(component.error()).toBe(true);
  });

  it('logs an HTTP error when loading seat detail fails', () => {
    mocks.seatDetailClient.getSeat.mockReturnValue(
      throwError(() => new Error('API error')),
    );

    component.loadSeatDetail();

    expect(component.error()).toBe(true);
    expect(mocks.log.error).toHaveBeenCalledWith(
      expect.stringContaining('getSeat failed'),
    );
  });

  // ── pendingRoles (linkedSignal) ─────────────────────────────────────────────
  it('pendingRoles initialises from reply', async () => {
    component.loadSeatDetail();
    await fixture.whenStable();
    expect(component.pendingRoles()).toEqual([Role.Administrator]);
  });

  it('pendingRoles resets when reply changes', async () => {
    component.loadSeatDetail();
    await fixture.whenStable();
    component.pendingRoles.set([Role.Owner]);
    // Simulate a reload: new reply → linkedSignal resets
    component.seatDetailReply.set(makeReply());
    expect(component.pendingRoles()).toEqual([Role.Administrator]);
  });

  // ── toggleRoleSelection ─────────────────────────────────────────────────────
  it('adds a role when it is not already selected', async () => {
    mocks.seatDetailClient.getSeat.mockReturnValue(
      of(makeReply({ selectedSeat: makeSeat({ roles: [] }) }))
    );
    component.loadSeatDetail();
    await fixture.whenStable();

    // Administrator is not an Owner toggle so no dialog opens
    component.toggleRoleSelection(Role.Administrator);
    expect(component.pendingRoles()).toContain(Role.Administrator);
  });

  it('removes a role when it is already selected', async () => {
    component.loadSeatDetail();
    await fixture.whenStable();
    component.toggleRoleSelection(Role.Administrator);
    expect(component.pendingRoles()).not.toContain(Role.Administrator);
  });

  it('rolls back Owner role when transfer dialog is rejected', async () => {
    const afterClosedSubject = new Subject<boolean>();
    mocks.dialog.open.mockReturnValue({
      afterClosed: () => afterClosedSubject.asObservable(),
    } as MatDialogRef<unknown>);

    mocks.seatDetailClient.getSeat.mockReturnValue(
      of(makeReply({ selectedSeat: makeSeat({ roles: [] }) }))
    );
    component.loadSeatDetail();
    await fixture.whenStable();

    component.toggleRoleSelection(Role.Owner); // adds Owner → opens dialog
    expect(component.pendingRoles()).toContain(Role.Owner);

    afterClosedSubject.next(false); // user clicks "No"
    afterClosedSubject.complete();

    expect(component.pendingRoles()).not.toContain(Role.Owner);
  });

  it('keeps Owner role when transfer dialog is confirmed', async () => {
    const afterClosedSubject = new Subject<boolean>();
    mocks.dialog.open.mockReturnValue({
      afterClosed: () => afterClosedSubject.asObservable(),
    } as MatDialogRef<unknown>);

    mocks.seatDetailClient.getSeat.mockReturnValue(
      of(makeReply({ selectedSeat: makeSeat({ roles: [] }) }))
    );
    component.loadSeatDetail();
    await fixture.whenStable();

    component.toggleRoleSelection(Role.Owner);
    afterClosedSubject.next(true);
    afterClosedSubject.complete();

    expect(component.pendingRoles()).toContain(Role.Owner);
  });

  // ── rolesChanged / canUpdate ────────────────────────────────────────────────
  it('rolesChanged is false when pending matches original', async () => {
    component.loadSeatDetail();
    await fixture.whenStable();
    expect(component.rolesChanged()).toBe(false);
    expect(component.canUpdate()).toBe(false);
  });

  it('rolesChanged is true after a role is toggled', async () => {
    component.loadSeatDetail();
    await fixture.whenStable();
    component.toggleRoleSelection(Role.Administrator); // remove it
    expect(component.rolesChanged()).toBe(true);
    expect(component.canUpdate()).toBe(true);
  });

  it('rolesChanged is true when role count differs', async () => {
    component.loadSeatDetail();
    await fixture.whenStable();
    component.pendingRoles.set([]);
    expect(component.rolesChanged()).toBe(true);
  });

  // ── canDelete ───────────────────────────────────────────────────────────────
  it('canDelete is true when I am admin and selected is not owner', async () => {
    component.loadSeatDetail();
    await fixture.whenStable();
    expect(component.canDelete()).toBe(true);
  });

  it('canDelete is false when selected seat has Owner role', async () => {
    mocks.seatDetailClient.getSeat.mockReturnValue(
      of(makeReply({ selectedSeat: makeSeat({ roles: [Role.Owner] }) }))
    );
    component.loadSeatDetail();
    await fixture.whenStable();
    expect(component.canDelete()).toBe(false);
  });

  it('canDelete is false when I am not an administrator', async () => {
    mocks.seatDetailClient.getSeat.mockReturnValue(
      of(makeReply({ mySeat: makeSeat({ uid: 'me', roles: [] }) }))
    );
    component.loadSeatDetail();
    await fixture.whenStable();
    expect(component.canDelete()).toBe(false);
  });

  // ── shouldOwnerBeDisabled ───────────────────────────────────────────────────
  it('owner chip is enabled when I am owner and selected is not owner', async () => {
    component.loadSeatDetail();
    await fixture.whenStable();
    expect(component.shouldOwnerBeDisabled(Role.Owner)).toBe(false);
  });

  it('owner chip is disabled when I am not owner', async () => {
    mocks.seatDetailClient.getSeat.mockReturnValue(
      of(makeReply({ mySeat: makeSeat({ uid: 'me', roles: [Role.Administrator] }) }))
    );
    component.loadSeatDetail();
    await fixture.whenStable();
    expect(component.shouldOwnerBeDisabled(Role.Owner)).toBe(true);
  });

  it('owner chip is disabled when selected seat is already owner', async () => {
    mocks.seatDetailClient.getSeat.mockReturnValue(
      of(makeReply({ selectedSeat: makeSeat({ roles: [Role.Owner] }) }))
    );
    component.loadSeatDetail();
    await fixture.whenStable();
    expect(component.shouldOwnerBeDisabled(Role.Owner)).toBe(true);
  });

  it('non-owner roles are never disabled by shouldOwnerBeDisabled', async () => {
    component.loadSeatDetail();
    await fixture.whenStable();
    expect(component.shouldOwnerBeDisabled(Role.Administrator)).toBe(false);
  });

  // ── updateSeat ──────────────────────────────────────────────────────────────
  it('shows info snack when nothing changed', async () => {
    component.loadSeatDetail();
    await fixture.whenStable();
    await component.updateSeat();
    expect(mocks.snackBar.info).toHaveBeenCalledWith('Nothing to update.');
    expect(mocks.seatDetailClient.updateSeat).not.toHaveBeenCalled();
  });

  it('calls updateSeat and redirects on success', async () => {
    mocks.seatDetailClient.updateSeat.mockReturnValue(of({ seat: makeSeat() }));
    component.loadSeatDetail();
    await fixture.whenStable();

    component.pendingRoles.set([]); // change roles so canUpdate = true
    await component.updateSeat();
    await fixture.whenStable();

    expect(mocks.seatDetailClient.updateSeat).toHaveBeenCalledOnce();
    expect(mocks.returnUrl.openReturnURL).toHaveBeenCalledWith('/dashboard');
  });

  it('logs an HTTP error when updating a seat fails', async () => {
    component.loadSeatDetail();
    await fixture.whenStable();
    component.pendingRoles.set([]);
    mocks.seatDetailClient.updateSeat.mockReturnValue(
      throwError(() => new Error('API error')),
    );

    await expect(component.updateSeat()).rejects.toThrow('API error');

    expect(mocks.log.error).toHaveBeenCalledWith(
      'updateSeat failed',
      expect.any(Error),
    );
  });

  // ── deleteSeat ──────────────────────────────────────────────────────────────
  it('calls deleteSeat and redirects on success', async () => {
    const seat = makeSeat();
    mocks.seatDetailClient.deleteSeat.mockReturnValue(of({ success: true, deletedSeat: seat }));
    component.loadSeatDetail();
    await fixture.whenStable();

    await component.deleteSeat(seat);
    await fixture.whenStable();

    expect(mocks.seatDetailClient.deleteSeat).toHaveBeenCalledOnce();
    expect(mocks.returnUrl.openReturnURL).toHaveBeenCalledWith('/dashboard');
  });

  it('shows error when deleteSeat fails (success: false)', async () => {
    const seat = makeSeat();
    mocks.seatDetailClient.deleteSeat.mockReturnValue(of({ success: false, deletedSeat: seat }));
    component.loadSeatDetail();
    await fixture.whenStable();

    await expect(component.deleteSeat(seat)).rejects.toThrow(`Could not remove ${seat.email}.`);
    await fixture.whenStable();

    expect(mocks.snackBar.error).toHaveBeenCalledOnce();
  });

  it('shows error and redirects when subscriptionID is missing on delete', async () => {
    mocks.route.snapshot.paramMap.get.mockReturnValue(null);
    await expect(component.deleteSeat(makeSeat())).rejects.toThrow('Subscription ID is missing.');
    expect(mocks.snackBar.error).toHaveBeenCalledOnce();
    expect(mocks.returnUrl.openReturnURL).toHaveBeenCalledWith('/dashboard');
  });

  it('logs an HTTP error when deleting a seat fails', async () => {
    mocks.seatDetailClient.deleteSeat.mockReturnValue(
      throwError(() => new Error('API error')),
    );

    await expect(component.deleteSeat(makeSeat())).rejects.toThrow('API error');

    expect(mocks.log.error).toHaveBeenCalledWith(
      'deleteSeat failed',
      expect.any(Error),
    );
  });

  // ── cancel ───────────────────────────────────────────────────────────────────
  it('cancel navigates to dashboard', () => {
    component.cancel();
    expect(mocks.returnUrl.openReturnURL).toHaveBeenCalledWith('/dashboard');
  });

  // ── Keyboard accessibility ────────────────────────────────────────────────────
  it('handleKeyDown toggles role on Enter', async () => {
    component.loadSeatDetail();
    await fixture.whenStable();

    const event = new KeyboardEvent('keydown', { key: 'Enter' });
    const preventSpy = vi.spyOn(event, 'preventDefault');
    component.handleKeyDown(event, Role.Administrator);

    expect(preventSpy).toHaveBeenCalled();
    expect(component.pendingRoles()).not.toContain(Role.Administrator);
  });

  it('handleKeyDown toggles role on Space', async () => {
    component.loadSeatDetail();
    await fixture.whenStable();

    const event = new KeyboardEvent('keydown', { key: ' ' });
    component.handleKeyDown(event, Role.Administrator);
    expect(component.pendingRoles()).not.toContain(Role.Administrator);
  });

  it('handleKeyDown does nothing on other keys', async () => {
    component.loadSeatDetail();
    await fixture.whenStable();
    const before = [...component.pendingRoles()];
    component.handleKeyDown(new KeyboardEvent('keydown', { key: 'Tab' }), Role.Administrator);
    expect(component.pendingRoles()).toEqual(before);
  });
});