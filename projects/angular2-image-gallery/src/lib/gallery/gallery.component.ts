import { HttpClient } from '@angular/common/http'
import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  EnvironmentInjector,
  inject,
  Injector,
  input,
  linkedSignal,
  model,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core'
import { altText, ImageMetadata, resolutionsBySize, srcset } from '../data/image-metadata'
import { ViewerComponent } from '../viewer/viewer.component'
import { elementWidth } from './element-width'
import { imagesAbove, Layout, layoutRows } from './layout'
import { shownIndex } from './viewer-index'

@Component({
  selector: 'gallery',
  imports: [ViewerComponent],
  templateUrl: './gallery.component.html',
  styleUrl: './gallery.component.sass',
})
export class GalleryComponent {
  readonly flexBorderSize = input(3)
  readonly flexImageSize = input(7)
  readonly galleryName = input('')
  readonly metadataUri = input<string>()
  readonly maxRowsPerPage = input(200)
  readonly includeViewer = input(true)
  readonly lazyLoadGalleryImages = input(true)
  /**
   * The images to show. `null` means that they are not there yet, as with the async pipe: the gallery stays empty.
   * Without this input the gallery loads the metadata file written by the convert script.
   */
  readonly images = input<readonly ImageMetadata[] | null>()
  /**
   * Index of the image the viewer shows, `undefined` while the viewer is closed. With `[(viewerIndex)]` an app can
   * follow it and set it: a number opens the viewer on that image or moves it there, `undefined` closes it. A value
   * that is set before the images are there opens the viewer as soon as they are. The gallery writes it when the user
   * opens the viewer, moves on to another image or closes it, and at no other time.
   */
  readonly viewerIndex = model<number | undefined>(undefined)

  /** Tells that the viewer was opened (`true`) or closed (`false`), whoever did that. */
  readonly viewerChange = output<boolean>()

  private readonly http = inject(HttpClient)
  private readonly injector = inject(Injector)
  private readonly container = viewChild.required<ElementRef<HTMLElement>>('container')
  private readonly width = elementWidth(this.container)
  private readonly loadedImages = signal<readonly ImageMetadata[]>([])
  private viewerOpen = false
  /** the page the user asked for */
  protected readonly page = signal(0)

  /** All images of this gallery, given by `[images]` or loaded from the metadata file. */
  readonly allImages = computed(() => {
    const images = this.images()
    return images === undefined ? this.loadedImages() : images ?? []
  })
  /**
   * The image the viewer shows, `undefined` while it is closed. This and not `viewerIndex` is what the viewer goes by:
   * an app can set `viewerIndex` to anything.
   * @internal
   */
  readonly shownImage = computed(() => shownIndex(this.viewerIndex(), this.allImages().length))

  private readonly metadataUrl = computed(() => {
    const name = this.galleryName()
    return this.metadataUri() || `assets/img/gallery/${name ? `${name}/` : ''}data.json`
  })

  /** everything about the images that does not depend on the width of the gallery */
  private readonly thumbnails = computed(() =>
    this.allImages().map((image, index, { length }) => ({
      alt: altText(image, index, length),
      background: image.dominantColor,
      smallest: resolutionsBySize(image)[0],
      srcset: srcset(image),
    }))
  )

  private readonly layout = computed(() => {
    const thumbnails = this.thumbnails()
    const sizes = thumbnails.map(({ smallest }) => smallest)
    // as long as the width is unknown: without one all images would be in sight at once, and lazy loading would load them all
    const { margin, rows } = this.width()
      ? layoutRows(sizes, this.width(), this.flexBorderSize(), this.flexImageSize())
      : { margin: 0, rows: [] }
    return { margin, rows: rows.map((row) => row.map((size) => ({ ...size, image: thumbnails[size.index] }))) }
  })

  protected readonly margin = computed(() => this.layout().margin)
  protected readonly pages = computed(() => Math.ceil(this.layout().rows.length / this.maxRowsPerPage()))
  /** the last page, if the gallery has fewer pages than when the user turned them */
  protected readonly currentPage = computed(() => Math.max(0, Math.min(this.page(), this.pages() - 1)))
  protected readonly rows = computed(() => {
    const first = this.currentPage() * this.maxRowsPerPage()
    return this.layout().rows.slice(first, first + this.maxRowsPerPage())
  })

  /**
   * The number of images that are in sight when the gallery shows its first images: the ones of the rows that begin
   * above the lower edge of the window. It is counted once and stays, so no image changes the way it is loaded.
   */
  private readonly inSightAtFirst = linkedSignal<Layout, number | undefined>({
    source: () => ({ margin: this.margin(), rows: this.rows() }),
    computation: (firstPage, counted) =>
      counted?.value ??
      (firstPage.rows.length
        ? imagesAbove(firstPage, window.innerHeight - this.container().nativeElement.getBoundingClientRect().top)
        : undefined),
  })
  /** Images before this index are loaded right away. Leaving the ones in sight to lazy loading would only delay them. */
  protected readonly eagerUntil = computed(() => (this.lazyLoadGalleryImages() ? this.inSightAtFirst() ?? 0 : Infinity))

  constructor() {
    effect((onCleanup) => {
      if (this.images() !== undefined) {
        return
      }
      const request = this.http.get<ImageMetadata[]>(this.metadataUrl()).subscribe({
        next: (images) => this.loadedImages.set(images),
        error: (error) =>
          console.error(
            this.metadataUri()
              ? `Provided endpoint '${this.metadataUri()}' did not serve metadata correctly or in the expected format. ` +
                  'See here for more information: ' +
                  'https://github.com/BenjaminBrandmeier/angular2-image-gallery/blob/master/docs/externalDataSource.md'
              : 'Did you run the convert script from angular2-image-gallery for your images first?',
            error
          ),
      })
      onCleanup(() => request.unsubscribe())
    })

    // The one place that tells about the viewer being opened and closed, whichever way that happened. Not an effect
    // of this component: those run while Angular checks the templates, after the one of the app. What a handler of
    // the app changes then needs another round to show, and is an error for apps that have Angular look for that.
    const announce = effect(
      () => {
        const open = this.shownImage() !== undefined
        if (open !== this.viewerOpen) {
          this.viewerOpen = open
          untracked(() => this.viewerChange.emit(open))
        }
      },
      { injector: inject(EnvironmentInjector), manualCleanup: true }
    )
    inject(DestroyRef).onDestroy(() => announce.destroy())
  }

  /** Closes the viewer of this gallery. */
  closeViewer(): void {
    this.viewerIndex.set(undefined)
  }

  /**
   * The user moved on to another image in the viewer.
   * @internal
   */
  viewerShows(index: number): void {
    if (this.shownImage() !== undefined) {
      this.viewerIndex.set(index)
    }
  }

  /**
   * Moves the focus to the thumbnail of an image, on whichever page of the gallery it is. That may scroll the page,
   * so it happens inside of `scroll`.
   * @internal
   */
  focusThumbnail(index: number, scroll: (action: () => void) => void): void {
    const row = this.layout().rows.findIndex((thumbnails) => thumbnails.some((thumbnail) => thumbnail.index === index))
    if (row === -1) {
      return
    }
    this.page.set(Math.floor(row / this.maxRowsPerPage()))
    afterNextRender(
      () => {
        const first = this.rows()[0][0].index
        const thumbnail = this.container().nativeElement.querySelectorAll<HTMLElement>('.thumbnail')[index - first]
        scroll(() => {
          // Not left to focus(): some browsers scroll for it later, when it cannot be told from someone else's scrolling.
          thumbnail?.focus({ preventScroll: true })
          thumbnail?.scrollIntoView({ block: 'nearest' })
        })
      },
      { injector: this.injector }
    )
  }

  protected openViewer(index: number): void {
    this.viewerIndex.set(index)
  }
}
