import { Size } from '../gallery/layout'

/** space between two slides in px */
export const gap = 24

/** the largest size of an image with the given ratio (width / height) that fits into a box */
export function fit(ratio: number, box: Size): Size {
  const width = Math.min(box.width, box.height * ratio)
  return { width, height: width / ratio }
}

/** the slide that is closest to the middle of a carousel scrolled to `scrollLeft`, `step` is the distance between two slides */
export function nearestSlide(scrollLeft: number, step: number, count: number): number {
  return Math.max(0, Math.min(count - 1, Math.round(scrollLeft / step)))
}

/** which slides have their image in the DOM: the given slides and their direct neighbours */
export function isNear(index: number, ...slides: number[]): boolean {
  return slides.some((slide) => Math.abs(index - slide) <= 1)
}

/**
 * The slide a drag with the mouse ends on: the next one in the direction of the drag after a quarter of the width or
 * after a quick flick, otherwise the one it started on. `distance` is positive when the content was dragged to the left,
 * `velocity` is in px per ms.
 */
export function slideAfterDrag(start: number, distance: number, velocity: number, width: number, count: number): number {
  const far = Math.abs(distance) > width / 4
  const quick = Math.abs(distance) > 10 && Math.abs(velocity) > 0.3 && Math.sign(velocity) === Math.sign(distance)
  const target = far || quick ? start + Math.sign(distance) : start
  return Math.max(0, Math.min(count - 1, target))
}
