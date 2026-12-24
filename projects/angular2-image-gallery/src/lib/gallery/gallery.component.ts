import { HttpClient } from '@angular/common/http'
import { Component, computed, effect, ElementRef, inject, input, InputSignal, output, signal, viewChild } from '@angular/core'
import { ImageMetadata, resolutionsBySize, srcset } from '../data/image-metadata'
import { ViewerComponent } from '../viewer/viewer.component'
import { elementWidth } from './element-width'
import { layoutRows } from './layout'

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
  // the type is spelled out because the library is not compiled with strictNullChecks yet, which would drop null from it
  readonly images: InputSignal<readonly ImageMetadata[] | null | undefined> = input<readonly ImageMetadata[] | null>()

  readonly viewerChange = output<boolean>()

  private readonly http = inject(HttpClient)
  private readonly container = viewChild.required<ElementRef<HTMLElement>>('container')
  private readonly width = elementWidth(this.container)
  private readonly loadedImages = signal<readonly ImageMetadata[]>([])
  private readonly shownImage = signal<number | undefined>(undefined)
  /** the page the user asked for */
  protected readonly page = signal(0)

  /** All images of this gallery, given by `[images]` or loaded from the metadata file. */
  readonly allImages = computed(() => {
    const images = this.images()
    return images === undefined ? this.loadedImages() : images ?? []
  })
  /** Index of the image the viewer shows, `undefined` while the viewer is closed. */
  readonly viewerIndex = this.shownImage.asReadonly()

  private readonly metadataUrl = computed(() => {
    const name = this.galleryName()
    return this.metadataUri() || `assets/img/gallery/${name ? `${name}/` : ''}data.json`
  })

  /** everything about the images that does not depend on the width of the gallery */
  private readonly thumbnails = computed(() =>
    this.allImages().map((image, index, { length }) => ({
      alt: image.alt || `Image ${index + 1} of ${length}`,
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
  }

  /** Closes the viewer of this gallery. */
  closeViewer(): void {
    this.shownImage.set(undefined)
    this.viewerChange.emit(false)
  }

  protected openViewer(index: number): void {
    this.shownImage.set(index)
    this.viewerChange.emit(true)
  }
}
