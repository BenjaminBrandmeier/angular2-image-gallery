import { afterNextRender, DestroyRef, ElementRef, inject, signal, Signal } from '@angular/core'

/** scrollbars are 15 to 17px wide, and twice as wide in a window that is zoomed out to 50% */
const widestScrollbar = 40

/**
 * The width of an element in px, 0 until it is rendered. Has to be called in an injection context.
 *
 * One kind of change is left out. A gallery about as high as the window needs a scrollbar in its wider layout and none
 * in the narrower one, so it would switch between both forever. If the element gets exactly as wide again as it was
 * before, by no more than a scrollbar and without the window being resized, a scrollbar went away. The width then
 * stays the narrower one.
 */
export function elementWidth(element: Signal<ElementRef<HTMLElement>>): Signal<number> {
  const width = signal(0)
  const destroyRef = inject(DestroyRef)

  afterNextRender(() => {
    const { nativeElement } = element()
    let widthBefore = 0
    let windowResized = false
    const onWindowResize = () => (windowResized = true)

    const observer = new ResizeObserver(() => {
      const current = width()
      const next = nativeElement.clientWidth
      const scrollbarWentAway = !windowResized && next === widthBefore && next > current && next - current <= widestScrollbar
      windowResized = false
      if (next !== current && !scrollbarWentAway) {
        widthBefore = current
        width.set(next)
      }
    })
    observer.observe(nativeElement)
    window.addEventListener('resize', onWindowResize)
    destroyRef.onDestroy(() => {
      observer.disconnect()
      window.removeEventListener('resize', onWindowResize)
    })
  })

  return width.asReadonly()
}
