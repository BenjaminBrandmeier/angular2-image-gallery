import {
  afterNextRender,
  afterRenderEffect,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  model,
  NgZone,
  signal,
  viewChild,
} from '@angular/core'
import { altText, ImageMetadata, resolutionsBySize, srcset } from '../data/image-metadata'
import { Size } from '../gallery/layout'
import { fit, gap, isNear, nearestSlide, slideAfterDrag } from './carousel-math'
import { ZoomGestures } from './zoom-gestures'
/** how long the active slide is defended after the carousel got another width, in ms */
const guardTime = 1500

interface Drag {
  pointer: number
  /** where the mouse and the carousel were when the button went down */
  x: number
  scrollLeft: number
  slide: number
  /** a click is not a drag */
  moved: boolean
  samples: { time: number; x: number }[]
}

/**
 * The images of the viewer side by side. The browser scrolls them and snaps to one image at a time (CSS scroll snap):
 * swiping, momentum and trackpads are its business. This component keeps `index` and the scroll position in step,
 * renders the images near the one in sight and lets a mouse drag the slides.
 *
 * The viewer around it knows nothing but `images` and `index`. Zooming an image and moving the zoomed image are not
 * part of this component but of `ZoomGestures`, which listens on `element` and builds on `size`, `slide()`,
 * `fitted()`, `magnify()` and `index`.
 */
@Component({
  selector: 'viewer-carousel',
  templateUrl: './carousel.component.html',
  styleUrl: './carousel.component.sass',
})
export class ViewerCarouselComponent {
  readonly images = input.required<readonly ImageMetadata[]>()
  /** The image in the middle. Set it to go there, the carousel sets it when the user moved on to another image. */
  readonly index = model.required<number>()

  protected readonly gap = gap
  private readonly scroller = viewChild.required<ElementRef<HTMLElement>>('scroller')
  private readonly zone = inject(NgZone)
  private readonly box = signal<Size>({ width: 0, height: 0 })
  /** The size of the carousel and of every slide in px, 0 until it is rendered. Two slides are `gap` apart. */
  readonly size = this.box.asReadonly()
  /** the slide in the middle right now, which is not `index` while the carousel is on its way there */
  private readonly inSight = signal<number | undefined>(undefined)
  /** the image that is zoomed, and how much */
  private readonly magnified = signal<{ index: number; zoom: number } | undefined>(undefined)
  private gestures?: ZoomGestures
  private shownImages?: readonly ImageMetadata[]

  /** everything about the images that does not depend on the size of the carousel */
  private readonly sources = computed(() =>
    this.images().map((image, index, { length }) => {
      const resolutions = resolutionsBySize(image)
      const largest = resolutions[resolutions.length - 1]
      return {
        alt: altText(image, index, length),
        ratio: largest.width / largest.height,
        src: resolutions[0].path,
        srcset: srcset(image),
        // a quote or a backslash would end the string
        placeholder: `url("${resolutions[0].path.replace(/["\\]/g, '\\$&')}")`,
      }
    })
  )

  /** one entry per image, filled for the images that are in the DOM */
  protected readonly slides = computed(() => {
    const box = this.box()
    const index = this.index()
    const inSight = this.inSight()
    const magnified = this.magnified()
    return this.sources().map((source, slide) => {
      if (!box.width || !isNear(slide, index, inSight ?? index)) {
        return undefined
      }
      const size = fit(source.ratio, box)
      // a zoomed image is larger on screen, the browser picks the file for that
      const zoom = magnified?.index === slide ? magnified.zoom : 1
      return { ...source, ...size, sizes: `${Math.ceil(size.width * zoom)}px` }
    })
  })

  /** the slide the carousel rests on or is on its way to */
  private current = 0
  /** set while the carousel scrolls to a slide by itself: the slides it passes are not the user's choice */
  private target?: number
  private arrival?: ReturnType<typeof setTimeout>
  private ready = false
  private frame = 0
  private guardUntil = 0
  private guardTimer?: ReturnType<typeof setTimeout>
  private lastCorrection = 0
  private drag?: Drag
  /** ends the animation that follows a drag */
  private settle?: () => void

  constructor() {
    const destroyRef = inject(DestroyRef)
    afterNextRender(() => {
      const element = this.element
      const observer = new ResizeObserver(() => this.resized())
      this.current = this.index()
      this.resized()
      this.ready = true
      const stopListening: (() => void)[] = []
      const listen = <Type extends keyof HTMLElementEventMap>(
        type: Type,
        listener: (event: HTMLElementEventMap[Type]) => void,
        options?: AddEventListenerOptions
      ) => {
        element.addEventListener(type, listener, options)
        stopListening.push(() => element.removeEventListener(type, listener, options))
      }
      // these events come with every frame, none of them is a reason to check the app for changes
      this.zone.runOutsideAngular(() => {
        observer.observe(element)
        listen('scroll', this.onScroll, { passive: true })
        // Capturing, to keep them apart from the listeners of the gestures for the same events: zone.js puts all
        // listeners of an event on an element into one, and that one would be passive for the gestures as well.
        listen('touchstart', this.userScrolls, { passive: true, capture: true })
        listen('wheel', this.userScrolls, { passive: true, capture: true })
        listen('pointerdown', this.onPointerDown)
        listen('pointermove', this.onPointerMove)
        listen('pointerup', this.onPointerUp)
        listen('pointercancel', this.onPointerUp)
        this.gestures = new ZoomGestures(this)
      })
      destroyRef.onDestroy(() => {
        // The element still gets events after it has left the page: if the carousel was on its way to another image,
        // a last `scroll` with the scroll position 0. That would look like the user going back to the first image.
        stopListening.forEach((stop) => stop())
        this.gestures?.destroy()
        observer.disconnect()
        cancelAnimationFrame(this.frame)
        clearTimeout(this.guardTimer)
        clearTimeout(this.arrival)
        this.settle?.()
      })
    })

    afterRenderEffect(() => {
      const index = this.index()
      const images = this.images()
      if (this.ready && index !== this.current) {
        this.goTo(index)
      }
      if (images !== this.shownImages) {
        // the elements of the slides stay, a zoomed one would show another image as large as the one before
        this.shownImages = images
        this.gestures?.imagesChanged()
      }
      this.gestures?.indexChanged(index)
    })
  }

  // ---- for the gestures that zoom the image of a slide and move it ----

  /** the element that scrolls, with one child per slide */
  get element(): HTMLElement {
    return this.scroller().nativeElement
  }

  /** the element of a slide, its image is inside as long as the slide is near the one in sight */
  slide(index: number): HTMLElement | undefined {
    return this.element.children[index] as HTMLElement | undefined
  }

  /** the size of an image that fills the carousel, in px */
  fitted(index: number): Size {
    return fit(this.sources()[index].ratio, this.box())
  }

  /** Zooms the image in the middle by a step: in (1), out (-1), or back to the image as it fits (0). */
  zoom(direction: 1 | 0 | -1): void {
    this.gestures?.zoomBy(direction)
  }

  /** The image of a slide is shown `zoom` times as large as it fits. */
  magnify(index: number, zoom: number): void {
    const magnified = this.magnified()
    if (zoom > 1) {
      this.magnified.set({ index, zoom })
    } else if (magnified?.index === index) {
      this.magnified.set(undefined)
    }
  }

  // ---- scroll position and index ----

  /** distance between two slides */
  private get step(): number {
    return this.box().width + gap
  }

  private goTo(index: number): void {
    const next = Math.abs(index - this.current) === 1
    const left = index * this.step
    this.current = index
    this.guardUntil = 0
    if (next && !reducedMotion()) {
      this.target = index
      this.element.scrollTo({ left, behavior: 'smooth' })
      this.expectArrival()
    } else {
      this.target = undefined
      this.element.scrollLeft = left
    }
  }

  private readonly onScroll = () => {
    this.frame ||= requestAnimationFrame(() => {
      this.frame = 0
      this.scrolled()
    })
  }

  private scrolled(): void {
    if (!this.box().width) {
      return
    }
    const nearest = nearestSlide(this.element.scrollLeft, this.step, this.images().length)
    this.inSight.set(nearest)
    if (this.target !== undefined) {
      if (nearest === this.target) {
        // from here on scroll snap takes the carousel to the slide, whatever happens
        this.target = undefined
      } else {
        this.expectArrival()
      }
    } else if (nearest !== this.current) {
      if (performance.now() < this.guardUntil) {
        this.correct()
      } else {
        this.current = nearest
        this.index.set(nearest)
      }
    }
  }

  /**
   * A smooth scroll can end before it is halfway, whoever stopped it, and scroll snap pulls the carousel back then. If
   * the carousel has not moved for a moment and is still on its way, it jumps to where it was going.
   */
  private expectArrival(): void {
    clearTimeout(this.arrival)
    this.arrival = setTimeout(() => {
      if (this.target !== undefined && !this.settle) {
        this.target = undefined
        this.align()
      }
    }, 150)
  }

  /** from here on every movement of the carousel is what the user wants */
  private readonly userScrolls = () => {
    this.guardUntil = 0
    this.target = undefined
  }

  // ---- size ----

  private resized(): void {
    const element = this.element
    const size = { width: element.clientWidth, height: element.clientHeight }
    const widthChanged = size.width !== this.box().width
    if (!widthChanged && size.height === this.box().height) {
      return
    }
    this.box.set(size)
    // If only the height changed, as when the address bar of a phone moves, the slides are where they were.
    if (widthChanged && size.width) {
      // The scroll position in px belongs to another slide now.
      this.target = undefined
      element.scrollLeft = this.current * this.step
      // A snap animation that was still running goes on towards its old position in px and ends on another slide,
      // whatever the scroll position is set to in the meantime. Until that is over the active slide stays ours.
      this.guardUntil = performance.now() + guardTime
      clearTimeout(this.guardTimer)
      this.guardTimer = setTimeout(() => {
        if (this.guardUntil) {
          this.guardUntil = 0
          this.align()
        }
      }, guardTime)
    }
    this.gestures?.resized(widthChanged)
  }

  private correct(): void {
    const now = performance.now()
    // not with every frame: the animation of the browser would answer each time
    if (now - this.lastCorrection >= 100) {
      this.lastCorrection = now
      this.align()
    }
  }

  private align(): void {
    const left = this.current * this.step
    if (Math.abs(this.element.scrollLeft - left) > 1.5) {
      this.element.scrollLeft = left
    }
  }

  // ---- dragging with the mouse: touch and trackpads scroll by themselves ----

  private readonly onPointerDown = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) {
      return
    }
    // no text selection and no dragging of the image file
    event.preventDefault()
    this.settle?.()
    this.userScrolls()
    this.drag = {
      pointer: event.pointerId,
      x: event.clientX,
      scrollLeft: this.element.scrollLeft,
      slide: this.current,
      moved: false,
      samples: [],
    }
  }

  private readonly onPointerMove = (event: PointerEvent) => {
    const drag = this.drag
    if (drag?.pointer !== event.pointerId) {
      return
    }
    const element = this.element
    if (!drag.moved) {
      if (Math.abs(event.clientX - drag.x) < 5) {
        return
      }
      drag.moved = true
      // keeps the events coming while the mouse is above a button or outside of the window
      element.setPointerCapture(event.pointerId)
      // set right here and not by the template: the next line needs it
      element.classList.add('dragging')
    }
    drag.samples = [...drag.samples.filter(({ time }) => event.timeStamp - time < 100), { time: event.timeStamp, x: event.clientX }]
    element.scrollLeft = drag.scrollLeft + drag.x - event.clientX
  }

  private readonly onPointerUp = (event: PointerEvent) => {
    const drag = this.drag
    if (drag?.pointer !== event.pointerId) {
      return
    }
    this.drag = undefined
    if (!drag.moved) {
      return
    }
    const element = this.element
    const [first] = drag.samples
    const last = drag.samples[drag.samples.length - 1]
    const velocity = last.time > first.time ? (first.x - last.x) / (last.time - first.time) : 0
    const canceled = event.type === 'pointercancel'
    const slide = canceled
      ? drag.slide
      : slideAfterDrag(drag.slide, drag.x - event.clientX, velocity, this.box().width, this.images().length)
    const left = slide * this.step
    this.current = slide
    this.index.set(slide)
    // The browser snaps again once the slide is in place, earlier it would jump there.
    const snap = () => {
      this.settle?.()
      element.scrollLeft = left
      element.classList.remove('dragging')
      this.target = undefined
    }
    if (reducedMotion()) {
      snap()
      return
    }
    const arrived = () => {
      if (Math.abs(element.scrollLeft - left) < 1) {
        snap()
      }
    }
    const timer = setTimeout(snap, 600)
    this.settle = () => {
      clearTimeout(timer)
      element.removeEventListener('scroll', arrived)
      this.settle = undefined
    }
    this.target = slide
    element.addEventListener('scroll', arrived, { passive: true })
    element.scrollTo({ left, behavior: 'smooth' })
  }
}

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches
