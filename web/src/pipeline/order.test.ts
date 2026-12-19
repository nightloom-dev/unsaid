import { describe, expect, it } from 'vitest';
import type { FunctionPair } from '@unsaid/core';
import { runOrder } from './order.ts';

const pair = (id: string, tier: 1 | 2 = 1): FunctionPair => {
  const [path = '', name = ''] = id.split('#');
  const site = { path, exportName: name };
  return { id, name, old: site, new: site, tier, async: false, params: [], oldText: '', newText: '', literals: { numbers: [], strings: [] } };
};

describe('runOrder', () => {
  it('puts plain utilities first, components and hooks next, request handlers last, whatever the path order', () => {
    const ids = [
      'app/api/apply/route.ts#POST',
      'app/apps/GrantsApp.tsx#GrantsApp',
      'app/hooks/useCart.ts#useCart',
      'app/pages/api/hook.ts#default',
      'lib/admin/import.ts#validateUser',
      'lib/payments/plan.ts#formatCurrency',
      'lib/payments/plan.ts#formatDate',
      'lib/ui/Card.tsx#cardClass',
    ];
    expect(runOrder(ids.map((id) => pair(id))).map((p) => p.id)).toEqual([
      'lib/admin/import.ts#validateUser',
      'lib/payments/plan.ts#formatCurrency',
      'lib/payments/plan.ts#formatDate',
      'lib/ui/Card.tsx#cardClass',
      'app/apps/GrantsApp.tsx#GrantsApp',
      'app/hooks/useCart.ts#useCart',
      'app/api/apply/route.ts#POST',
      'app/pages/api/hook.ts#default',
    ]);
  });

  it('runs a function whose own text changed before one that only uses a changed helper', () => {
    expect(runOrder([pair('a.ts#helped', 2), pair('b.ts#edited', 1)]).map((p) => p.id)).toEqual(['b.ts#edited', 'a.ts#helped']);
  });
});
