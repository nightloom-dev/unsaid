import { describe, expect, it } from 'vitest';
import type { FunctionPair } from '@unsaid/core';
import { filesToRead, MAX_FILES, runOrder } from './order.ts';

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

describe('filesToRead', () => {
  it('leaves out test files and every source file past the limit, plain modules first, each with its reason', () => {
    const file = (path: string) => ({ path, status: 'modified' as const });
    const plain = Array.from({ length: MAX_FILES }, (_, i) => file(`src/lib/m${i}.ts`));
    const files = [file('src/App.tsx'), file('src/__tests__/a.test.tsx'), file('src/b.spec.ts'), ...plain, file('package-lock.json'), file('src/types.d.ts')];
    const { read, skipped } = filesToRead(files);
    expect(read).toStrictEqual(plain);
    expect(skipped).toStrictEqual([
      { path: 'src/__tests__/a.test.tsx', reason: 'test file' },
      { path: 'src/b.spec.ts', reason: 'test file' },
      { path: 'src/App.tsx', reason: `over the limit of ${MAX_FILES} changed source files` },
    ]);
  });
});
