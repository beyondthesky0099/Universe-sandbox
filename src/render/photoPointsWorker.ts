/// <reference lib="webworker" />
import { makePointCloud, type PointOptions } from './photoPoints';

/** Builds nebula point clouds off the main thread (photoPoints.ts), one request at a time. */
self.onmessage = (e: MessageEvent<{ id: number; pixels: ArrayBuffer; size: number; opts: PointOptions }>) => {
  const { id, pixels, size, opts } = e.data;
  const cloud = makePointCloud(new Uint8ClampedArray(pixels), size, opts);
  self.postMessage({ id, cloud }, [cloud.positions.buffer, cloud.colors.buffer, cloud.stars.positions.buffer, cloud.stars.colors.buffer]);
};
