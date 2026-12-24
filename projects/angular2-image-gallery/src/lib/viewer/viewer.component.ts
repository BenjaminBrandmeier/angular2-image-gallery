import { DOCUMENT } from '@angular/common'
import {
  afterNextRender,
  afterRenderEffect,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  linkedSignal,
  NgZone,
  signal,
  untracked,
  viewChild,
} from '@angular/core'
import { altText } from '../data/image-metadata'
import type { GalleryComponent } from '../gallery/gallery.component'
import { ViewerCarouselComponent } from './carousel.component'
import { ViewerHistory } from './viewer-history'

/** how long the dialog needs to fade out in ms, as in the stylesheet */
const fadeOut = 200
/** keys that would scroll the page behind the viewer */
const scrollKeys = ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', ' ']
/** keys that zoom the image: in, out, and back to the whole image. On many keyboards + is typed with the key of =. */
const zoomKeys: Record<string, 1 | 0 | -1> = { '+': 1, '=': 1, '-': -1, '0': 0 }
/** The open viewers of the page. The last one is on top of the others and the one the keyboard belongs to. */
const openViewers: ViewerComponent[] = []

/**
 * Shows the images of a gallery one at a time, in a modal dialog above the page.
 *
 * This component is the shell: the dialog with its buttons, the keyboard, the focus and the Back button. How the
 * images are laid out, moved and loaded is up to the carousel inside, which gets the images and the index and nothing
 * else.
 */
@Component({
  selector: 'viewer',
  imports: [ViewerCarouselComponent],
  templateUrl: './viewer.component.html',
  styleUrl: './viewer.component.sass',
})
export class ViewerComponent {
  /** The gallery whose images this viewer shows. */
  readonly gallery = input.required<GalleryComponent>()

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog')
  private readonly carousel = viewChild(ViewerCarouselComponent)
  private readonly document = inject(DOCUMENT)
  private readonly zone = inject(NgZone)
  private history?: ViewerHistory
  private removal?: ReturnType<typeof setTimeout>
  /** whether the viewer is open as far as this component is concerned: the dialog tells about its closing later */
  private isOpen = false
  /** counts how often the user closed the viewer */
  private readonly dismissals = signal(0)

  protected readonly images = computed(() => this.gallery().allImages())
  /** the image the viewer shows, and after it was closed the one it showed last */
  protected readonly index = linkedSignal<number | undefined, number>({
    source: () => this.gallery().shownImage(),
    computation: (index, previous) => Math.max(0, Math.min(index ?? previous?.value ?? 0, this.images().length - 1)),
  })
  /**
   * The carousel exists from the opening of the dialog until it has faded out. This is the number of the opening it
   * belongs to, 0 if there is none: a viewer that is opened again while it fades out starts with a new carousel,
   * because the template has one for odd and one for even numbers.
   */
  protected readonly shown = signal(0)
  private openings = 0
  protected readonly status = computed(() => {
    const images = this.images()
    return this.shown() && images.length ? altText(images[this.index()], this.index(), images.length) : ''
  })

  constructor() {
    const zone = this.zone
    const window = this.document.defaultView

    afterNextRender(() => {
      const dialog = this.dialog().nativeElement
      this.history = new ViewerHistory(() => this.dismiss(), window!)
      // A mouse wheel would scroll the page behind the viewer. Horizontal movements of a trackpad scroll the carousel.
      const onWheel = (event: WheelEvent) => {
        if (!event.ctrlKey && Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
          event.preventDefault()
        }
      }
      zone.runOutsideAngular(() => dialog.addEventListener('wheel', onWheel, { passive: false }))
    })

    afterRenderEffect(() => {
      const open = this.gallery().shownImage() !== undefined
      // Closed by the user and opened again on the same image before this ran: the gallery shows what it showed
      // before, as if nothing had happened, but the dialog is closed.
      this.dismissals()
      untracked(() => (open ? this.open() : this.close()))
    })

    inject(DestroyRef).onDestroy(() => {
      if (this.isOpen) {
        openViewers.splice(openViewers.indexOf(this), 1)
      }
      this.history?.destroy()
      this.document.removeEventListener('keydown', this.onKeydown)
      clearTimeout(this.removal)
    })
  }

  /** The user moves on to another image. */
  protected show(index: number): void {
    // Scrolling is handled outside of the zone of Angular, and this is where it reaches the app.
    this.zone.run(() => this.gallery().viewerShows(Math.max(0, Math.min(index, this.images().length - 1))))
  }

  /** The user closes the viewer: with its button, Escape or Back. */
  protected dismiss(): void {
    this.zone.run(() => {
      this.close()
      this.dismissals.update((count) => count + 1)
      this.gallery().closeViewer()
    })
  }

  /**
   * The dialog tells that it was closed, a moment after that happened. There is nothing left to do, unless it was
   * closed past this component. If the viewer is open again by now, the event is about an earlier opening.
   */
  protected closedByOthers(): void {
    if (this.isOpen && !this.dialog().nativeElement.open) {
      this.dismiss()
    }
  }

  /**
   * Listens on the document while the viewer is open. The keys also have to work when the focus is not in the dialog:
   * on its way through the controls of the browser, as Tab leads there, the events go to the body.
   */
  private readonly onKeydown = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey || openViewers[openViewers.length - 1] !== this) {
      return
    }
    const targets: Record<string, number> = {
      ArrowLeft: this.index() - 1,
      ArrowRight: this.index() + 1,
      Home: 0,
      End: this.images().length - 1,
    }
    if (event.key in targets) {
      event.preventDefault()
      this.show(targets[event.key])
    } else if (event.key in zoomKeys) {
      event.preventDefault()
      this.carousel()?.zoom(zoomKeys[event.key])
    } else if (scrollKeys.includes(event.key) && !(event.key === ' ' && event.target instanceof HTMLButtonElement)) {
      event.preventDefault()
    }
  }

  /**
   * Closes the dialog and does right away what follows from that, whoever wanted it closed. Not left to the `close`
   * event of the dialog: it comes later, and a viewer that is opened again in between must not be closed by it.
   */
  private close(): void {
    const dialog = this.dialog().nativeElement
    if (dialog.open) {
      dialog.close()
    }
    if (!this.isOpen) {
      return
    }
    this.isOpen = false
    openViewers.splice(openViewers.indexOf(this), 1)
    const gallery = this.gallery()
    const history = this.history
    const index = this.index()
    this.document.removeEventListener('keydown', this.onKeydown)
    // Unless Back closed the viewer, its entry still has to leave the history. That would undo the scrolling to a
    // thumbnail that is out of sight, so the focus moves after it.
    history?.close(() => {
      if (!this.isOpen) {
        gallery.focusThumbnail(index, history.scroll)
      }
    })
    this.removal = setTimeout(() => this.shown.set(0), reducedMotion() ? 0 : fadeOut)
  }

  private open(): void {
    const dialog = this.dialog().nativeElement
    if (this.isOpen) {
      return
    }
    this.isOpen = true
    openViewers.push(this)
    clearTimeout(this.removal)
    this.history?.open()
    this.document.addEventListener('keydown', this.onKeydown)
    if (!dialog.open) {
      dialog.showModal()
    }
    // not the first button: Enter would close the viewer right away, and the arrow keys work from here as well
    dialog.focus()
    this.shown.set(++this.openings)
  }
}

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches
