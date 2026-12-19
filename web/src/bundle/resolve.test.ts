import { describe, expect, it } from 'vitest';
import { EXACT, candidates, dependency, exactVersion, nodeBuiltin, npmFile, npmUrl, readTsconfig, splitPackage } from './resolve.ts';

describe('exactVersion (INV-9)', () => {
  it('takes the lowest version a range allows', () => {
    const cases: [string, string | null][] = [
      ['^4.17.21', '4.17.21'],
      ['~1.2.3', '1.2.3'],
      ['4.1.0', '4.1.0'],
      ['=v2.0.1', '2.0.1'],
      ['>=1.2.3 <2.0.0', '1.2.3'],
      ['^1.2', '1.2.0'],
      ['1.x', '1.0.0'],
      ['~0', '0.0.0'],
      ['1.0.0 - 2.0.0', '1.0.0'],
      ['1.x || 2.x', '1.0.0'],
      ['^1.0.0-beta.2', '1.0.0-beta.2'],
      ['1.2.3+build.7', '1.2.3'],
      ['*', null],
      ['', null],
      ['latest', null],
      ['>1.2.3', null],
      ['<2', null],
      ['workspace:^1.0.0', null],
      ['github:o/r#main', null],
      ['file:../x', null],
    ];
    for (const [range, version] of cases) expect([range, exactVersion(range)]).toStrictEqual([range, version]);
  });

  it('never emits a range, whatever it is given', () => {
    const parts = ['^', '~', '>=', '>', '<', '=', 'v', '1', '2.', '3', '.x', '*', '-', ' ', '||', 'beta', '.0', '+b'];
    let state = 7;
    for (let i = 0; i < 5000; i += 1) {
      let range = '';
      for (let n = 0; n < 1 + (i % 7); n += 1) {
        state = (state * 1103515245 + 12345) & 0x7fffffff;
        range += parts[state % parts.length];
      }
      const version = exactVersion(range);
      if (version !== null) expect(version).toMatch(EXACT);
    }
  });

  it('builds only exact jsDelivr URLs', () => {
    expect(npmUrl('date-fns', '4.1.0', 'locale/en-GB')).toBe('https://cdn.jsdelivr.net/npm/date-fns@4.1.0/locale/en-GB/+esm');
    expect(npmUrl('@scope/pkg', '1.0.0', '')).toBe('https://cdn.jsdelivr.net/npm/@scope/pkg@1.0.0/+esm');
    expect(() => npmUrl('lodash-es', '^4.17.21', '')).toThrow(/not an exact npm module/);
  });

  it('accepts only exact jsDelivr +esm URLs, also for imports inside npm modules', () => {
    expect(npmFile('https://cdn.jsdelivr.net/npm/@scope/pkg@1.2.3/a/b/+esm')).toStrictEqual({ pkg: '@scope/pkg', version: '1.2.3' });
    for (const url of [
      'https://cdn.jsdelivr.net/npm/pkg@^1.2.3/+esm',
      'https://cdn.jsdelivr.net/npm/pkg@1.2.3/../../gh/o/r@main/x/+esm',
      'https://cdn.jsdelivr.net/npm/pkg@1.2.3/%2e%2e/+esm',
      'https://cdn.jsdelivr.net/npm/pkg@1.2.3/+esm?x=1',
      'https://cdn.jsdelivr.net/npm/pkg@1.2.3/index.js',
      'https://cdn.jsdelivr.net/gh/o/r@main/x.js',
      'https://esm.sh/pkg@1.2.3/+esm',
      'http://cdn.jsdelivr.net/npm/pkg@1.2.3/+esm',
    ]) {
      expect([url, npmFile(url)]).toStrictEqual([url, null]);
    }
  });
});

describe('specifiers', () => {
  it('splits npm names and refuses what is not one', () => {
    expect(splitPackage('lodash-es')).toStrictEqual({ name: 'lodash-es', subpath: '' });
    expect(splitPackage('@scope/pkg/a/b.js')).toStrictEqual({ name: '@scope/pkg', subpath: 'a/b.js' });
    for (const bad of ['@/lib/format', 'Upper', '../x', 'a/../../b?c', 'a/../b', 'a/./b', '@s/p/..', 'https://x.y/z']) expect(splitPackage(bad)).toBeNull();
  });

  it('knows Node built-ins', () => {
    expect([nodeBuiltin('node:fs/promises'), nodeBuiltin('path'), nodeBuiltin('lodash')]).toStrictEqual(['fs', 'path', null]);
  });

  it('follows npm aliases in package.json', () => {
    const manifest = { dependencies: { a: '^1.0.0' }, devDependencies: { b: 'npm:@x/real@~2.1' } };
    expect([dependency(manifest, 'a'), dependency(manifest, 'b'), dependency(manifest, 'c')]).toStrictEqual([
      { name: 'a', range: '^1.0.0' },
      { name: '@x/real', range: '~2.1' },
      null,
    ]);
  });

  it('maps ./x.js to ./x.ts first and tries extensions and index files for a bare path', () => {
    expect(candidates('src/expressions.js')).toStrictEqual(['src/expressions.ts', 'src/expressions.tsx', 'src/expressions.js']);
    expect(candidates('lib/format').slice(0, 2)).toStrictEqual(['lib/format.ts', 'lib/format.tsx']);
    expect(candidates('lib/format')).toContain('lib/format/index.ts');
    expect(candidates('a/b.service')[0]).toBe('a/b.service');
  });
});

describe('readTsconfig', () => {
  it('reads paths and baseUrl through comments and trailing commas', () => {
    const config = readTsconfig(`{
      // comment
      "compilerOptions": { "baseUrl": ".", /* block */ "paths": { "@/*": ["./*",], "~lib": ["src/lib/index.ts"] }, "jsx": "react-jsx", "strict": true, },
    }`);
    expect(config.aliases('@/lib/format')).toStrictEqual(['lib/format']);
    expect(config.aliases('~lib')).toStrictEqual(['src/lib/index.ts']);
    expect(config.aliases('lodash')).toStrictEqual([]);
    expect([config.baseUrl, config.compilerOptions]).toStrictEqual(['', { jsx: 'react-jsx' }]);
  });

  it('treats a missing or unreadable config as none', () => {
    for (const text of [null, '{ nope']) expect(readTsconfig(text).aliases('@/x')).toStrictEqual([]);
  });
});
