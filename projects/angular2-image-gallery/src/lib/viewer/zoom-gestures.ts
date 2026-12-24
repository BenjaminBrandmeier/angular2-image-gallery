import { Size } from '../gallery/layout'
import { gap } from './carousel-math'
import { clampView, leaving, Point, reach, rubber, unzoomed, View, zoomAround } from './zoom-math'

/** an image is at most this many times as large as it fits into the viewer */
const maxZoom = 6
const doubleTapZoom = 2.5
/** one step of the keyboard makes the image this many times as large or as small */
const keyZoom = 1.5
/** how far beyond its edge a zoomed image has to be pulled to move on to its neighbour, in px */
const leaveAfter = 60
/** a tap moves less than this many px and takes less than this many ms, the second tap of two follows within as many */
const tapDistance = 12
const tapTime = 350
/** the second tap is at most this many px away from the first */
const doubleTapDistance = 40

/** What the gestures need from the carousel. */
export interface ZoomStage {
  /** the element that scrolls, with one child per slide */
  readonly element: HTMLElement
  /** the image in the middle, set it to move on to another one */
  readonly index: { (): number; set(index: number): void }
  readonly images: () => readonly unknown[]
  /** size of the carousel and of every slide in px */
  readonly size: () => Size
  slide(index: number): HTMLElement | undefined
  /** size of an image that fills its slide */
  fitted(index: number): Size
  /** an image is shown `zoom` times as large as it fits */
  magnify(index: number, zoom: number): void
}

interface Tap extends Point {
  time: number
}

type Gesture =
  /** two fingers: `anchor` is the point of the image between them, measured from its center at zoom 1 */
  | { kind: 'pinch'; zoom: number; distance: number; anchor: Point; middle: Point }
  /** one finger or the mouse on a zoomed image */
  | { kind: 'pan'; pointer?: number; start: Point; view: Point; beyond: number; samples: Tap[] }
  /** what is left of a pinch after one finger was lifted */
  | { kind: 'rest' }

/**
 * Zooming an image of the viewer and moving the zoomed image: pinch and double tap, the mouse wheel with ctrl, the
 * double click and steps for the keyboard.
 *
 * The carousel keeps scrolling natively as long as no image is zoomed. Two fingers on the image in the middle start a
 * pinch: from the second finger on the browser is kept from scrolling. The zoom is a `transform` of the image. While
 * an image is zoomed its slide has `touch-action: none`, so every finger on it comes here: one finger moves the
 * image, a pull beyond its left or right edge moves on to the neighbour once it is let go.
 *
 * Nothing but zooming depends on this file. Swiping an image that is not zoomed, the keyboard, the buttons and Back
 * work without it. A zoom ends as soon as the viewer shows another image, and an error in here unzooms everything.
 */
export class ZoomGestures {
  /** the slide `view` belongs to */
  private owner: number
  private view = unzoomed
  /** the image `view` was applied to: if the slide gets another one, the zoom is gone */
  private img?: HTMLImageElement
  /** slides that were left zoomed. They stay as they are until they are out of sight. */
  private readonly left = new Set<number>()
  private leftTimer?: ReturnType<typeof setTimeout>
  private gesture?: Gesture
  private momentum = 0
  private transition?: ReturnType<typeof setTimeout>
  private wheelTimer?: ReturnType<typeof setTimeout>
  /** where the finger of a possible tap went down, the tap before it, and the same for clicks */
  private touchDown?: Tap
  private lastTap?: Tap
  private mouseDown?: Point
  private lastClick?: Tap
  private lastToggle = -Infinity
  private readonly cleanup: (() => void)[] = []

  constructor(private readonly stage: ZoomStage) {
    this.owner = stage.index()
    // The touch listeners are not passive: the second finger has to be able to keep the browser from scrolling.
    this.listen('touchstart', this.onTouchStart, { passive: false })
    this.listen('touchmove', this.onTouchMove, { passive: false })
    this.listen('touchend', this.onTouchEnd, { passive: false })
    this.listen('touchcancel', this.onTouchEnd, { passive: false })
    // Safari: keeps the page from zooming where touch-action is not enough
    this.listen('gesturestart', (event) => event.preventDefault())
    // before the carousel, which lets the mouse drag its slides
    this.listen('pointerdown', this.onPointerDown, { capture: true })
    this.listen('pointermove', this.onPointerMove)
    this.listen('pointerup', this.onPointerUp)
    this.listen('pointercancel', this.onPointerUp)
    this.listen('lostpointercapture', this.onPointerUp)
    this.listen('click', this.onClick)
    this.listen('wheel', this.onWheel, { passive: false })
    this.listen('scroll', this.resetOutOfSight, { passive: true })
  }

  destroy(): void {
    this.cleanup.forEach((remove) => remove())
    this.stop()
    clearTimeout(this.leftTimer)
    clearTimeout(this.wheelTimer)
  }

  /** The viewer shows another image, however it got there. */
  indexChanged(index: number): void {
    this.safely(() => {
      if (index === this.owner) {
        return
      }
      this.stop()
      if (this.view.zoom > 1) {
        // it is still in sight while the carousel moves away from it
        this.left.add(this.owner)
        clearTimeout(this.leftTimer)
        // in case no scroll event tells when it is out of sight
        this.leftTimer = setTimeout(() => this.safely(() => this.left.forEach((slide) => this.unzoom(slide))), 1000)
      }
      this.owner = index
      this.view = unzoomed
      this.img = undefined
      // back on a slide that was left zoomed a moment ago
      this.unzoom(index)
    })
  }

  /** A step of the keyboard: in (1) or out (-1) around the middle of the screen, or back to the image as it fits (0). */
  zoomBy(direction: 1 | 0 | -1): void {
    this.safely(() => {
      if (!this.ready()) {
        return
      }
      this.zoomed()
      const zoom = direction ? Math.max(1, Math.min(this.view.zoom * keyZoom ** direction, maxZoom)) : 1
      this.animate(this.clamped(zoomAround(this.view, zoom, { x: 0, y: 0 })), 150)
    })
  }

  /** The slides show other images than before. */
  imagesChanged(): void {
    this.safely(() => this.reset())
  }

  /** The carousel has another size. */
  resized(widthChanged: boolean): void {
    this.safely(() => {
      this.stop()
      if (widthChanged) {
        // the slides are somewhere else, as after a rotation
        this.reset()
      } else if (this.zoomed()) {
        this.view = this.clamped(this.view)
        this.render()
      }
    })
  }

  // ---- state ----

  /**
   * Runs a piece of the gestures. Whatever goes wrong in it, the viewer is not left with an image that is zoomed and
   * stuck, and the caller goes on: the carousel has its own work to do, and Angular ends a render hook that throws
   * for good. The error is thrown a moment later, where it stops nobody and is still an error like any other.
   */
  private safely(action: () => void): void {
    try {
      action()
    } catch (error) {
      try {
        this.reset()
      } catch {
        // the error below is the one that tells why
      }
      setTimeout(() => {
        throw error
      })
    }
  }

  private listen<K extends keyof HTMLElementEventMap>(
    type: K | 'gesturestart',
    listener: (event: HTMLElementEventMap[K]) => void,
    options?: AddEventListenerOptions
  ): void {
    const { element } = this.stage
    const safe = (event: Event) => this.safely(() => listener(event as HTMLElementEventMap[K]))
    element.addEventListener(type, safe, options)
    this.cleanup.push(() => element.removeEventListener(type, safe, options))
  }

  private image(index = this.owner): HTMLImageElement | undefined {
    return this.stage.slide(index)?.querySelector('img') ?? undefined
  }

  /**
   * Whether the image in the middle can be zoomed right now: it is there, and the carousel is not on its way to
   * another slide. The last few px of its way do not count, they take the browser a while.
   */
  private ready(): boolean {
    const { width } = this.stage.size()
    const away = Math.abs(this.stage.element.scrollLeft - this.owner * (width + gap))
    return this.owner === this.stage.index() && !!this.image() && away < width / 10
  }

  /** whether the image in the middle is zoomed. A zoom whose image is gone, is gone as well. */
  private zoomed(): boolean {
    if (this.view.zoom > 1 && this.img !== this.image()) {
      this.unzoom(this.owner)
      this.view = unzoomed
    }
    return this.view.zoom > 1
  }

  private clamped(view: View): View {
    return clampView(view, this.stage.fitted(this.owner), this.stage.size(), maxZoom)
  }

  /** a position on the screen, measured from the center of the slide in the middle */
  private fromCenter(x: number, y: number): Point {
    const rect = this.stage.slide(this.owner)!.getBoundingClientRect()
    return { x: x - rect.left - rect.width / 2, y: y - rect.top - rect.height / 2 }
  }

  private render(): void {
    const img = this.image()
    if (!img) {
      return
    }
    const { zoom, x, y } = this.view
    this.img = img
    img.style.transform = zoom === 1 && !x && !y ? '' : `translate3d(${x}px, ${y}px, 0) scale(${zoom})`
    // decides who gets the next finger: the browser, to scroll the carousel, or this file, to move the image
    this.stage.slide(this.owner)!.classList.toggle('zoomed', zoom > 1)
  }

  /** ends whatever is going on, the image stays where it is */
  private stop(): void {
    cancelAnimationFrame(this.momentum)
    clearTimeout(this.transition)
    this.momentum = 0
    this.gesture = undefined
    const img = this.image()
    if (img) {
      img.style.transition = ''
    }
  }

  /** shows the image of a slide as it fits, with or without this slide being the one in the middle */
  private unzoom(index: number): void {
    const slide = this.stage.slide(index)
    const img = this.image(index)
    this.left.delete(index)
    slide?.classList.remove('zoomed')
    if (img) {
      img.style.transition = ''
      img.style.transform = ''
    }
    this.stage.magnify(index, 1)
  }

  /** back to no zoom at all, whatever the state was */
  private reset(): void {
    this.stop()
    this.view = unzoomed
    this.img = undefined
    this.left.clear()
    for (let index = 0; index < this.stage.element.children.length; index++) {
      if (this.stage.slide(index)?.classList.contains('zoomed') || index === this.owner) {
        this.unzoom(index)
      }
    }
  }

  private readonly resetOutOfSight = () => {
    const { scrollLeft } = this.stage.element
    const { width } = this.stage.size()
    this.left.forEach((slide) => {
      if (Math.abs(scrollLeft - slide * (width + gap)) >= width) {
        this.unzoom(slide)
      }
    })
  }

  // ---- changing the view ----

  /** moves and zooms the image to `view` within `duration` ms */
  private animate(view: View, duration: number): void {
    this.stop()
    const img = this.image()
    if (!img) {
      return
    }
    this.view = view
    if (duration && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      img.style.transition = `transform ${duration}ms ease-out`
      this.transition = setTimeout(() => (img.style.transition = ''), duration + 50)
    }
    this.render()
    // a larger image may need a larger file
    this.stage.magnify(this.owner, view.zoom)
  }

  /** zooms in on a point of the screen, or out again */
  private toggle(point: Point): void {
    if (!this.ready()) {
      return
    }
    this.lastToggle = performance.now()
    this.animate(this.zoomed() ? unzoomed : this.clamped(zoomAround(this.view, doubleTapZoom, this.fromCenter(point.x, point.y))), 250)
  }

  /** lets the image go on with the speed it was let go with, until an edge stops it */
  private glide(velocity: Point): void {
    let last = performance.now()
    const frame = (now: number) =>
      this.safely(() => {
        const elapsed = Math.min(32, now - last)
        const limit = reach(this.view.zoom, this.stage.fitted(this.owner), this.stage.size())
        last = now
        const x = this.view.x + velocity.x * elapsed
        const y = this.view.y + velocity.y * elapsed
        this.view = this.clamped({ ...this.view, x, y })
        if (Math.abs(x) > limit.x) {
          velocity.x = 0
        }
        if (Math.abs(y) > limit.y) {
          velocity.y = 0
        }
        // loses half of its speed about every 230 ms
        velocity.x *= Math.pow(0.997, elapsed)
        velocity.y *= Math.pow(0.997, elapsed)
        this.render()
        this.momentum = Math.hypot(velocity.x, velocity.y) > 0.02 ? requestAnimationFrame(frame) : 0
      })
    this.momentum = requestAnimationFrame(frame)
  }

  // ---- pinch: two fingers ----

  private startPinch(a: Touch, b: Touch): void {
    this.stop()
    const middle = this.fromCenter((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2)
    const { zoom, x, y } = this.view
    this.gesture = {
      kind: 'pinch',
      zoom,
      distance: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
      anchor: { x: (middle.x - x) / zoom, y: (middle.y - y) / zoom },
      middle,
    }
  }

  private movePinch(pinch: Extract<Gesture, { kind: 'pinch' }>, a: Touch, b: Touch): void {
    const middle = this.fromCenter((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2)
    const zoom = rubber((pinch.zoom * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)) / pinch.distance, 1, maxZoom)
    // the point of the image that was between the fingers stays between them
    this.view = { zoom, x: middle.x - pinch.anchor.x * zoom, y: middle.y - pinch.anchor.y * zoom }
    pinch.middle = middle
    this.render()
  }

  private endPinch(pinch: Extract<Gesture, { kind: 'pinch' }>): void {
    const zoom = Math.max(1, Math.min(this.view.zoom, maxZoom))
    this.animate(this.clamped({ zoom, x: pinch.middle.x - pinch.anchor.x * zoom, y: pinch.middle.y - pinch.anchor.y * zoom }), 200)
  }

  // ---- pan: one finger or the mouse on a zoomed image ----

  private startPan(x: number, y: number, time: number, pointer?: number): void {
    this.stop()
    this.gesture = { kind: 'pan', pointer, start: { x, y }, view: { x: this.view.x, y: this.view.y }, beyond: 0, samples: [{ x, y, time }] }
  }

  private movePan(pan: Extract<Gesture, { kind: 'pan' }>, x: number, y: number, time: number): void {
    const limit = reach(this.view.zoom, this.stage.fitted(this.owner), this.stage.size())
    const wanted = { x: pan.view.x + x - pan.start.x, y: pan.view.y + y - pan.start.y }
    const inside = this.clamped({ ...this.view, ...wanted })
    // beyond its edges the image follows only reluctantly
    pan.beyond = Math.abs(wanted.x) > limit.x ? wanted.x - inside.x : 0
    this.view = { zoom: this.view.zoom, x: inside.x + pan.beyond * 0.35, y: inside.y + (wanted.y - inside.y) * 0.3 }
    pan.samples = [...pan.samples.filter((sample) => time - sample.time < 100), { x, y, time }]
    this.render()
  }

  private endPan(pan: Extract<Gesture, { kind: 'pan' }>, time: number, canceled: boolean): void {
    // the speed of the last 100 ms: an image that was held still before it was let go has none
    const [first] = pan.samples.filter((sample) => time - sample.time < 100)
    const last = pan.samples[pan.samples.length - 1]
    const elapsed = first ? last.time - first.time : 0
    const velocity = canceled || !elapsed ? { x: 0, y: 0 } : { x: (last.x - first.x) / elapsed, y: (last.y - first.y) / elapsed }
    const target = this.owner + (canceled ? 0 : leaving(pan.beyond, velocity.x, leaveAfter))
    const settled = this.clamped(this.view)
    if (target !== this.owner && target >= 0 && target < this.stage.images().length) {
      // The image stays zoomed while the carousel moves on, and is unzoomed once it is out of sight.
      this.animate(settled, 200)
      this.stage.index.set(target)
    } else if (settled.x !== this.view.x || settled.y !== this.view.y) {
      this.animate(settled, 200)
    } else {
      this.stop()
      this.glide(velocity)
    }
  }

  // ---- touch ----

  private readonly onTouchStart = (event: TouchEvent) => {
    const { touches } = event
    const slide = this.stage.slide(this.owner)
    if (touches.length === 1) {
      const { clientX: x, clientY: y } = touches[0]
      // A first finger: what two fingers began is over, also if the browser never said that they were lifted.
      if (this.gesture?.kind === 'pinch') {
        this.endPinch(this.gesture)
      } else if (this.gesture?.kind === 'rest') {
        this.gesture = undefined
      }
      this.touchDown = { x, y, time: event.timeStamp }
      if (this.zoomed() && this.ready() && slide?.contains(touches[0].target as Node)) {
        this.startPan(x, y, event.timeStamp)
      }
      return
    }
    this.touchDown = undefined
    if (this.gesture?.kind === 'pinch') {
      // a third finger changes nothing
      this.prevent(event)
    } else if (
      touches.length === 2 &&
      // Once the browser scrolls, it does not hand the fingers over any more. The image is not zoomed then, that is all.
      event.cancelable &&
      this.ready() &&
      slide?.contains(touches[0].target as Node) &&
      slide.contains(touches[1].target as Node)
    ) {
      event.preventDefault()
      this.zoomed()
      this.startPinch(touches[0], touches[1])
    }
  }

  private readonly onTouchMove = (event: TouchEvent) => {
    const gesture = this.gesture
    if (!gesture) {
      return
    }
    this.prevent(event)
    if (gesture.kind === 'pinch' && event.touches.length >= 2) {
      this.movePinch(gesture, event.touches[0], event.touches[1])
    } else if (gesture.kind === 'pan' && gesture.pointer === undefined && event.touches.length === 1) {
      this.movePan(gesture, event.touches[0].clientX, event.touches[0].clientY, event.timeStamp)
    }
  }

  /** a finger was lifted, or the browser took the fingers away (touchcancel) */
  private readonly onTouchEnd = (event: TouchEvent) => {
    const gesture = this.gesture
    const canceled = event.type === 'touchcancel'
    const down = this.touchDown
    this.touchDown = undefined
    if (gesture?.kind === 'pinch') {
      this.prevent(event)
      if (event.touches.length < 2) {
        this.endPinch(gesture)
        // a finger that stays down does nothing until it is lifted
        this.gesture = event.touches.length ? { kind: 'rest' } : undefined
      }
      return
    }
    if (gesture && !event.touches.length) {
      if (gesture.kind === 'pan' && gesture.pointer === undefined) {
        this.endPan(gesture, event.timeStamp, canceled)
      } else if (gesture.kind === 'rest') {
        this.gesture = undefined
      }
    }
    const [touch] = event.changedTouches
    if (canceled || !down || !touch || event.touches.length) {
      return
    }
    // a tap, and the second one of two is a double tap
    const tap = { x: touch.clientX, y: touch.clientY, time: event.timeStamp }
    if (Math.hypot(tap.x - down.x, tap.y - down.y) > tapDistance || tap.time - down.time > tapTime) {
      this.lastTap = undefined
    } else if (
      this.lastTap &&
      tap.time - this.lastTap.time < tapTime &&
      Math.hypot(tap.x - this.lastTap.x, tap.y - this.lastTap.y) < doubleTapDistance
    ) {
      this.lastTap = undefined
      // no click for the second tap, and no zoom of the page
      this.prevent(event)
      this.toggle(tap)
    } else {
      this.lastTap = tap
    }
  }

  private prevent(event: Event): void {
    if (event.cancelable) {
      event.preventDefault()
    }
  }

  // ---- mouse ----

  private readonly onPointerDown = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) {
      return
    }
    this.mouseDown = { x: event.clientX, y: event.clientY }
    if (this.zoomed() && this.ready() && this.stage.slide(this.owner)?.contains(event.target as Node)) {
      // the mouse moves the zoomed image and not the carousel, without selecting anything
      event.stopPropagation()
      event.preventDefault()
      this.stage.element.setPointerCapture(event.pointerId)
      this.startPan(event.clientX, event.clientY, event.timeStamp, event.pointerId)
    }
  }

  private readonly onPointerMove = (event: PointerEvent) => {
    const gesture = this.gesture
    if (gesture?.kind === 'pan' && gesture.pointer === event.pointerId) {
      this.movePan(gesture, event.clientX, event.clientY, event.timeStamp)
    }
  }

  private readonly onPointerUp = (event: PointerEvent) => {
    const gesture = this.gesture
    if (gesture?.kind === 'pan' && gesture.pointer === event.pointerId) {
      this.endPan(gesture, event.timeStamp, event.type !== 'pointerup')
    }
  }

  /**
   * Two clicks at the same place are a double click. They also are the second way to a double tap: where the taps
   * above are not recognised, the browser still turns them into clicks.
   */
  private readonly onClick = (event: MouseEvent) => {
    const click = { x: event.clientX, y: event.clientY, time: event.timeStamp }
    const moved = this.mouseDown && Math.hypot(click.x - this.mouseDown.x, click.y - this.mouseDown.y) > tapDistance
    const last = this.lastClick
    this.mouseDown = undefined
    this.lastClick = undefined
    if (moved || performance.now() - this.lastToggle < 2 * tapTime) {
      // the end of a drag, or the clicks of a double tap that was recognised already
    } else if (last && click.time - last.time < tapTime && Math.hypot(click.x - last.x, click.y - last.y) < doubleTapDistance) {
      this.toggle(click)
    } else {
      this.lastClick = click
    }
  }

  /** with ctrl the wheel zooms, which is also what a pinch on a trackpad arrives as. On a zoomed image it moves the image. */
  private readonly onWheel = (event: WheelEvent) => {
    if (!this.ready()) {
      return
    }
    const zoomed = this.zoomed()
    if (!event.ctrlKey && !zoomed) {
      // the carousel scrolls
      return
    }
    event.preventDefault()
    this.stop()
    if (event.ctrlKey) {
      const zoom = Math.max(1, Math.min(this.view.zoom * Math.exp(-event.deltaY * 0.01), maxZoom))
      this.view = this.clamped(zoomAround(this.view, zoom, this.fromCenter(event.clientX, event.clientY)))
      // the wheel turns in many small steps, the file for the new size is picked after the last one
      clearTimeout(this.wheelTimer)
      this.wheelTimer = setTimeout(() => this.safely(() => this.stage.magnify(this.owner, this.view.zoom)), 200)
    } else {
      this.view = this.clamped({ ...this.view, x: this.view.x - event.deltaX, y: this.view.y - event.deltaY })
    }
    this.render()
  }
}
