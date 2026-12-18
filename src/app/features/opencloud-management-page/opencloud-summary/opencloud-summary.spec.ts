import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OpenCloudOverviewReply } from '../opencloud-management-model';
import { OpenCloudSummary } from './opencloud-summary';

const overview: OpenCloudOverviewReply = {
  subscriptionID: 'sub-1',
  totalQuantity: 8,
  storageAmount: 1,
  storageUnit: 'TB',
  users: [{
    uid: 'owner', email: 'owner@example.com', roles: ['Owner', 'Administrator', 'Billing'],
    openCloudLinked: true, storageQuantity: 2,
    dailyUsage: [{ date: '2026-10-01', usedQuantity: 1 }, { date: '2026-10-02', usedQuantity: 1.2 }],
  }, {
    uid: 'user-1', email: 'user@example.com', roles: [], openCloudLinked: true, storageQuantity: 3,
    dailyUsage: [{ date: '2026-10-01', usedQuantity: 0.5 }, { date: '2026-10-02', usedQuantity: 0.6 }],
  }],
  spaces: [{
    id: 'space-1', name: 'Team', storageQuantity: 1, memberCount: 4, members: [],
    dailyUsage: [{ date: '2026-10-01', usedQuantity: 0.2 }, { date: '2026-10-02', usedQuantity: 0.3 }],
  }],
};

describe('OpenCloudSummary', () => {
  let fixture: ComponentFixture<OpenCloudSummary>;
  let component: OpenCloudSummary;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [OpenCloudSummary] }).compileComponents();
    fixture = TestBed.createComponent(OpenCloudSummary);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('overview', overview);
    fixture.componentRef.setInput('manageTotalAction', vi.fn().mockResolvedValue(undefined));
    fixture.detectChanges();
  });

  it('calculates total allocation and remaining quantity', () => {
    expect(component.allocatedQuantity()).toBe(6);
    expect(component.availableQuantity()).toBe(2);
    expect(component.allocationPercent()).toBe(75);
  });

  it('groups owner and user capacity into the Users total', () => {
    expect(component.usersQuantity()).toBe(5);
    expect(component.spacesQuantity()).toBe(1);
    expect(component.availableStorage()).toBe(2);
  });

  it('labels allocation totals as Users and Spaces', () => {
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Users');
    expect(text).toContain('Spaces');
    expect(text).toContain('Unallocated');
    expect(text).not.toContain('People');
    expect(text).not.toContain('Free');
  });

  it('runs the change-total-storage action when clicked', () => {
    const action = vi.fn().mockResolvedValue(undefined);
    fixture.componentRef.setInput('manageTotalAction', action);
    fixture.detectChanges();

    fixture.nativeElement.querySelector('button').click();

    expect(action).toHaveBeenCalledOnce();
  });

  it('omits trailing zeros for whole storage amounts but preserves meaningful decimals', () => {
    let summary = fixture.nativeElement.querySelector('.allocated-total > span').textContent.trim();
    expect(summary).toBe('6 TB allocated of 8 TB total');

    fixture.componentRef.setInput('overview', { ...overview, totalQuantity: 9, storageAmount: 0.5 });
    fixture.detectChanges();
    summary = fixture.nativeElement.querySelector('.allocated-total > span').textContent.trim();
    expect(summary).toBe('3 TB allocated of 4.5 TB total');
  });

  it('aggregates owner, users, and space usage by day', () => {
    expect(component.currentUsage()).toBeCloseTo(2.1);
    expect(component.usageDelta()).toBeCloseTo(0.4);
    expect(component.usageChart().line).toContain('M0.0,');
    expect(component.usageChart().line).toContain('L400.0,');
  });
});