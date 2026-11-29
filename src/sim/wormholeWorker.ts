/// <reference lib="webworker" />
/**
 * Ray tables for the wormhole view (sim/wormhole.ts), off the main thread: each takes tens of
 * milliseconds, too long to compute every frame while flying.
 */
import { rayTable, type WormholeShape } from './wormhole';

self.onmessage = (e: MessageEvent<{ id: number; l: number; shape: WormholeShape; n: number }>) => {
  const { id, l, shape, n } = e.data;
  const table = rayTable(l, shape, n);
  (self as unknown as Worker).postMessage({ id, l, table }, [table.buffer]);
};
