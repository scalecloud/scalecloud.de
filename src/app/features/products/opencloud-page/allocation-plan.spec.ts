import { describe, expect, it } from 'vitest';
import { decodeAllocationPlan, encodeAllocationPlan } from './allocation-plan';

describe('allocation plan URL state', () => {
  it('round-trips owner, person, and space allocations', () => {
    const allocations = [
      { id: 0, kind: 'owner' as const, label: 'You', units: 2 },
      { id: 1, kind: 'user' as const, label: 'Person 1', units: 1 },
      { id: 2, kind: 'space' as const, label: 'Space 1', units: 3 },
    ];

    const encoded = encodeAllocationPlan(allocations);

    expect(encoded).toBe('o2,u1,s3');
    expect(decodeAllocationPlan(encoded)).toEqual(allocations);
  });

  it('rejects invalid plans and quantities over the checkout limit', () => {
    expect(decodeAllocationPlan('u1,s1')).toBeUndefined();
    expect(decodeAllocationPlan('o1,o1')).toBeUndefined();
    expect(decodeAllocationPlan('o600,u400')).toBeUndefined();
    expect(decodeAllocationPlan('o0')).toBeUndefined();
  });
});
