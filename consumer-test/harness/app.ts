// Root component of the generated apps. The url picks the scenario: /?scenario=default
import { AsyncPipe } from '@angular/common'
import { Component, signal } from '@angular/core'
import { Subject } from 'rxjs'
import { Angular2ImageGalleryModule, GalleryComponent, ImageMetadata, ViewerComponent } from 'angular2-image-gallery'

// heights of the resolutions of the fixture images
const heights: Record<string, number> = {
  preview_xxs: 375,
  preview_xs: 768,
  preview_s: 1080,
  preview_m: 1600,
  preview_l: 2160,
  preview_xl: 2880,
  raw: 3000,
}

/**
 * Metadata of a fixture image like in data.json, but only with the given resolutions. It is frozen: whoever tries to
 * change it gets an error.
 */
function metadata(number: number, ratio: number, resolutions = Object.keys(heights), alt?: string): ImageMetadata {
  const name = `image${String(number).padStart(2, '0')}.png`
  const size = (resolution: string) =>
    Object.freeze({
      path: `assets/img/gallery/${resolution}/${name}`,
      width: Math.round(heights[resolution] * ratio),
      height: heights[resolution],
    })
  return Object.freeze({
    name,
    date: '',
    alt,
    resolutions: Object.freeze(Object.fromEntries(resolutions.map((resolution) => [resolution, size(resolution)]))),
  })
}

/** an app that still imports the module instead of the standalone components */
@Component({
  selector: 'app-module-user',
  imports: [Angular2ImageGalleryModule],
  template: `
    <gallery #gallery [includeViewer]="false" />
    <viewer [gallery]="gallery" />
  `,
})
export class ModuleUser {}

@Component({
  selector: 'app-root',
  imports: [AsyncPipe, GalleryComponent, ViewerComponent, ModuleUser],
  // The padding keeps the corners of the page white as long as no viewer covers them.
  styles: ':host { display: block; padding: 40px }',
  template: `
    @switch (scenario) {
      @case ('default') {
        <gallery [galleryName]="''" (viewerChange)="logViewerChange($event)" />
        <output aria-label="viewerChange log">{{ viewerChanges().join(' ') }}</output>
      }
      @case ('no-inputs') {
        <gallery />
      }
      @case ('paging') {
        <gallery [maxRowsPerPage]="1" />
      }
      @case ('switch-source') {
        <button (click)="galleryName.set('second')">second gallery</button>
        <button (click)="metadataUri.set('assets/img/gallery/custom.json')">custom metadata</button>
        <gallery [galleryName]="galleryName()" [metadataUri]="metadataUri()" />
      }
      @case ('external-viewer') {
        <gallery #gallery [galleryName]="''" [includeViewer]="false" />
        <viewer [gallery]="gallery" />
      }
      @case ('lazy') {
        <gallery [flexImageSize]="40" [lazyLoadGalleryImages]="true" />
      }
      @case ('eager') {
        <gallery [flexImageSize]="40" [lazyLoadGalleryImages]="false" />
      }
      @case ('resize') {
        <button (click)="flexImageSize.set(flexImageSize() + 5)">larger images</button>
        <gallery [flexImageSize]="flexImageSize()" />
      }
      @case ('image-size') {
        <button (click)="flexImageSize.set(40)">large images</button>
        <button (click)="flexImageSize.set(7)">small images</button>
        <gallery [flexImageSize]="flexImageSize()" />
      }
      @case ('images') {
        <gallery [images]="images" />
      }
      @case ('images-async') {
        <button (click)="imagesFromServer.next(images)">deliver images</button>
        <gallery [images]="imagesFromServer | async" />
      }
      @case ('missing-resolutions') {
        <gallery [images]="imagesWithMissingResolutions" />
      }
      @case ('module') {
        <app-module-user />
      }
      @case ('container') {
        <button (click)="containerWidth.set(600)">narrow container</button>
        <div [style.width.px]="containerWidth()"><gallery /></div>
      }
      @case ('text-field') {
        <input aria-label="text field" />
        <gallery [flexImageSize]="40" />
      }
      @case ('two-galleries') {
        <gallery [galleryName]="''" />
        <gallery [galleryName]="'second'" />
      }
    }
  `,
})
export class App {
  protected readonly scenario = new URLSearchParams(location.search).get('scenario')
  protected readonly viewerChanges = signal<boolean[]>([])
  protected readonly galleryName = signal('')
  protected readonly metadataUri = signal('')
  protected readonly flexImageSize = signal(7)
  protected readonly containerWidth = signal<number | undefined>(undefined)
  protected readonly images = [metadata(1, 3 / 2), metadata(2, 2 / 3, undefined, 'A green portrait'), metadata(3, 1), metadata(4, 4 / 3)]
  protected readonly imagesFromServer = new Subject<ImageMetadata[]>()
  protected readonly imagesWithMissingResolutions = [
    metadata(1, 3 / 2, ['raw']),
    metadata(2, 2 / 3, ['preview_xxs', 'raw']),
    metadata(3, 1, ['preview_xs', 'preview_m']),
    metadata(4, 4 / 3),
  ]

  protected logViewerChange(visible: boolean) {
    this.viewerChanges.update((changes) => [...changes, visible])
  }
}
