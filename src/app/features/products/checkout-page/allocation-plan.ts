export type AllocationKind = 'owner' | 'user' | 'space';

export interface AllocationPlanItem {
  id: number;
  kind: AllocationKind;
  label: string;
  units: number;
}

export function encodeAllocationPlan(allocations: AllocationPlanItem[]): string {
  const kindCode: Record<AllocationKind, string> = { owner: 'o', user: 'u', space: 's' };
  return allocations.map(allocation => `${kindCode[allocation.kind]}${allocation.units.toString(36)}`).join(',');
}

export function decodeAllocationPlan(value: string): AllocationPlanItem[] | undefined {
  const entries = value.split(',');
  if (entries.length === 0 || entries.length > 999) {
    return undefined;
  }

  const allocations: AllocationPlanItem[] = [];
  let totalUnits = 0;
  let ownerCount = 0;
  let userCount = 0;
  let spaceCount = 0;

  for (const [id, entry] of entries.entries()) {
    const match = /^([ous])([1-9a-z][0-9a-z]*)$/i.exec(entry);
    if (!match) {
      return undefined;
    }

    const units = Number.parseInt(match[2], 36);
    if (!Number.isInteger(units) || units < 1 || units > 999) {
      return undefined;
    }
    totalUnits += units;
    if (totalUnits > 999) {
      return undefined;
    }

    const code = match[1].toLowerCase();
    const kind: AllocationKind = code === 'o' ? 'owner' : code === 'u' ? 'user' : 'space';
    if (kind === 'owner') {
      ownerCount++;
      if (id !== 0 || ownerCount > 1) {
        return undefined;
      }
      allocations.push({ id, kind, label: 'You', units });
    } else {
      const count = kind === 'user' ? ++userCount : ++spaceCount;
      const prefix = kind === 'user' ? 'Person' : 'Space';
      allocations.push({ id, kind, label: `${prefix} ${count}`, units });
    }
  }

  return ownerCount === 1 ? allocations : undefined;
}
