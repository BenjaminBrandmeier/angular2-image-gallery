import { Size } from '../gallery/layout'

/** How an image is shown in its slide: enlarged by `zoom`, its center `x` and `y` px away from the center of the slide. */
export interface View {
  zoom: number
  x: number
  y: number
}

export interface Point {
  x: number
  y: number
}

export const unzoomed: View = { zoom: 1, x: 0, y: 0 }

/** how far the center of an image may be from the center of its slide before an edge of the image comes into sight */
export function reach(zoom: number, fitted: Size, box: Size): Point {
  return { x: Math.max(0, (fitted.width * zoom - box.width) / 2), y: Math.max(0, (fitted.height * zoom - box.height) / 2) }
}

/** the nearest view that is neither smaller than the slide nor larger than `max` and shows no edge of the image inside of the slide */
export function clampView(view: View, fitted: Size, box: Size, max: number): View {
  // a hair above 1 is 1: such an image cannot be moved anyway
  const zoom = view.zoom < 1.02 ? 1 : Math.min(view.zoom, max)
  const limit = reach(zoom, fitted, box)
  return { zoom, x: clamp(view.x, limit.x), y: clamp(view.y, limit.y) }
}

/**
 * The view with another zoom that keeps the point of the image at `point` where it is. `point` is relative to the
 * center of the slide. Not clamped: the fingers may pull the image anywhere while they are down.
 */
export function zoomAround(view: View, zoom: number, point: Point): View {
  const factor = zoom / view.zoom
  return { zoom, x: point.x - (point.x - view.x) * factor, y: point.y - (point.y - view.y) * factor }
}

/** the zoom while the fingers are down: beyond the limits it follows them only reluctantly */
export function rubber(zoom: number, min: number, max: number): number {
  if (zoom < min) {
    return Math.max(min * 0.6, min - (min - zoom) * 0.5)
  }
  return zoom > max ? max + (zoom - max) * 0.3 : zoom
}

/**
 * Where a drag of a zoomed image leads: 1 to the next image, -1 to the previous one, 0 nowhere. `beyond` is how far
 * the finger pulled the image beyond its edge in px, negative to the left. Far enough is enough, a little with speed
 * (px per ms) as well.
 */
export function leaving(beyond: number, velocity: number, far: number): -1 | 0 | 1 {
  if (beyond < -far || (beyond < -10 && velocity < -0.3)) {
    return 1
  }
  return beyond > far || (beyond > 10 && velocity > 0.3) ? -1 : 0
}

const clamp = (value: number, limit: number) => (limit ? Math.max(-limit, Math.min(limit, value)) : 0)
