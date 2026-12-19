// Test data for the contract: one function, one group, one PR text. Read by tests only.
import type { FunctionBrief, GroupBrief, PrText } from '../index.ts';

export const SHA_A = 'a'.repeat(40);
export const SHA_B = '0123456789abcdef0123456789abcdef01234567';

export const PR = { owner: 'cross-org', repo: 'image', number: 74 };

export const FN: FunctionBrief = {
  id: 'src/utils/image_processing.ts#adjustBrightness',
  name: 'adjustBrightness',
  path: 'src/utils/image_processing.ts',
  params: [
    { name: 'data', typeText: 'Uint8ClampedArray', optional: false, kind: 'bytes' },
    { name: 'amount', typeText: 'number', optional: false, kind: 'number' },
  ],
  oldText: 'export function adjustBrightness(data, amount) {\n  return data;\n}',
  newText: 'export function adjustBrightness(data, amount) {\n  return data.map((v) => v);\n}',
};

export const GROUP: GroupBrief = {
  id: '7c1e0a42',
  functionId: FN.id,
  kind: 'number-changed',
  path: '$[]',
  count: 41,
  minimal: {
    args: [{ $: 'bytes', type: 'Uint8ClampedArray', values: [100, 100, 100, 255] }, 0.25],
    old: { kind: 'return', value: { $: 'bytes', type: 'Uint8ClampedArray', values: [163, 163, 163, 255] } },
    new: { kind: 'return', value: { $: 'bytes', type: 'Uint8ClampedArray', values: [164, 164, 164, 255] } },
    specIds: ['data:type0', 'amount:model0'],
  },
  holds: ['amount is not an integer'],
};

export const TEXT: PrText = {
  title: 'Speed up brightness',
  body: 'Uses a lookup table. No user-facing behavioral changes.',
  commits: [{ sha: SHA_B, message: 'Precompute the brightness table' }],
};
