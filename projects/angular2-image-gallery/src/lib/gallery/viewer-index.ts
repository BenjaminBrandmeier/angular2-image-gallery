/**
 * The index of the image the viewer shows for a value of `viewerIndex`, `undefined` if the viewer is closed.
 *
 * An app can set `viewerIndex` to anything, at any time. The viewer is open if the value is a number and there are
 * images. A number beyond the list stands for the nearest image, a fraction for the image it lies in. Everything
 * else, `NaN` included, means closed.
 */
export function shownIndex(value: unknown, count: number): number | undefined {
  if (typeof value !== 'number' || Number.isNaN(value) || count < 1) {
    return undefined
  }
  return Math.max(0, Math.min(Math.floor(value), count - 1))
}
