/**
 * Values as canonical JSON. An `Encoded` value is plain JSON, so it can cross a
 * `postMessage` boundary, sit in a gallery file and be compared as text.
 * Pure: no network, no DOM, no Node built-ins, no clock, no randomness.
 */
export { MAX_DEPTH, MAX_NODES, SHOW_ITEMS, canonical, isTagged, same } from './encoded.ts';
export type { BytesType, Encoded, Tagged } from './encoded.ts';
export { decode, encode } from './convert.ts';
export { show, toSource } from './text.ts';
