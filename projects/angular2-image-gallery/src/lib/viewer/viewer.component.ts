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
  private readonly document = inject(DOCUMENT)
  private history?: ViewerHistory
  private removal?: ReturnType<typeof setTimeout>

  protected readonly images = computed(() => this.gallery().allImages())
  /** the image the viewer shows, and after it was closed the one it showed last */
  protected readonly index = linkedSignal<number | undefined, number>({
    source: () => this.gallery().viewerIndex(),
    computation: (index, previous) => Math.max(0, Math.min(index ?? previous?.value ?? 0, this.images().length - 1)),
  })
  /**
   * The carousel exists from the opening of the dialog until it has faded out. This is the number of the opening it
   * belongs to, 0 if there is none: a viewer that is opened again while it fades out starts with a new carousel.
   */
  protected readonly shown = signal(0)
  private openings = 0
  protected readonly status = computed(() => {
    const images = this.images()
    return this.shown() && images.length ? altText(images[this.index()], this.index(), images.length) : ''
  })

  constructor() {
    const zone = inject(NgZone)
    const window = this.document.defaultView

    afterNextRender(() => {
      const dialog = this.dialog().nativeElement
      this.history = new ViewerHistory(() => dialog.close(), window!)
      // A mouse wheel would scroll the page behind the viewer. Horizontal movements of a trackpad scroll the carousel.
      const onWheel = (event: WheelEvent) => {
        if (!event.ctrlKey && Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
          event.preventDefault()
        }
      }
      zone.runOutsideAngular(() => dialog.addEventListener('wheel', onWheel, { passive: false }))
    })

    afterRenderEffect(() => {
      const open = this.gallery().viewerIndex() !== undefined && this.images().length > 0
      untracked(() => (open ? this.open() : this.dialog().nativeElement.close()))
    })

    inject(DestroyRef).onDestroy(() => {
      this.history?.destroy()
      this.document.removeEventListener('keydown', this.onKeydown)
      clearTimeout(this.removal)
    })
  }

  protected show(index: number): void {
    this.gallery().viewerShows(Math.max(0, Math.min(index, this.images().length - 1)))
  }

  /**
   * Listens on the document while the viewer is open. The keys also have to work when the focus is not in the dialog:
   * on its way through the controls of the browser, as Tab leads there, the events go to the body.
   */
  private readonly onKeydown = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) {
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
    } else if (scrollKeys.includes(event.key) && !(event.key === ' ' && event.target instanceof HTMLButtonElement)) {
      event.preventDefault()
    }
  }

  /** The dialog was closed: by the button, by Escape, by the Back button, or because the gallery asked for it. */
  protected closed(): void {
    const gallery = this.gallery()
    const history = this.history
    const index = this.index()
    this.document.removeEventListener('keydown', this.onKeydown)
    gallery.closeViewer()
    // Unless Back closed the viewer, its entry still has to leave the history. That would undo the scrolling to a
    // thumbnail that is out of sight, so the focus moves after it.
    history?.close(() => gallery.focusThumbnail(index, history.scroll))
    this.removal = setTimeout(() => this.shown.set(0), reducedMotion() ? 0 : fadeOut)
  }

  private open(): void {
    const dialog = this.dialog().nativeElement
    if (dialog.open) {
      return
    }
    clearTimeout(this.removal)
    this.history?.open()
    this.document.addEventListener('keydown', this.onKeydown)
    dialog.showModal()
    // not the first button: Enter would close the viewer right away, and the arrow keys work from here as well
    dialog.focus()
    this.shown.set(++this.openings)
  }
}

const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches
