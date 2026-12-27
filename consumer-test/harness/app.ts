// Root component of the generated apps. The url picks the scenario: /?scenario=default
import { AsyncPipe } from '@angular/common'
import { ChangeDetectionStrategy, Component, inject, NgZone, signal, viewChild, ViewEncapsulation } from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { Router, RouterLink, RouterOutlet } from '@angular/router'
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
 * Metadata of a fixture image with the given resolutions and nothing else that data.json has. It is frozen: whoever
 * tries to change it gets an error.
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
    alt,
    resolutions: Object.freeze(Object.fromEntries(resolutions.map((resolution) => [resolution, size(resolution)]))),
  })
}

// the same order as in fixtures/images.mjs
const ratios = [3 / 2, 2 / 3, 1, 4 / 3, 3, 3 / 2, 3 / 4, 3 / 2, 1, 2 / 3, 5 / 2, 4 / 3]
const fixtures = ratios.map((ratio, index) => metadata(index + 1, ratio))

const parameters = new URLSearchParams(location.search)
/** the value of viewerIndex an app starts with: ?start=4, ?start=NaN, nothing for none */
const startIndex = (name = 'start') => (parameters.has(name) ? Number(parameters.get(name)) : undefined)

/**
 * An app as they were written before signals: it is checked on every change detection, and its template shows plain
 * fields that the gallery writes to.
 */
@Component({
  selector: 'app-plain-fields',
  imports: [GalleryComponent],
  // eslint-disable-next-line @angular-eslint/prefer-on-push-component-change-detection -- the point of this component
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <gallery [(viewerIndex)]="image" (viewerChange)="open = $event; changes = changes + 1" />
    <output aria-label="plain fields">image {{ image }}, open {{ open }}, changes {{ changes }}</output>
  `,
})
export class PlainFields {
  image = startIndex()
  open = false
  changes = 0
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

/** an app whose stylesheet has rules for every button, as the ones of CSS frameworks and themes have */
@Component({
  selector: 'app-button-styles',
  encapsulation: ViewEncapsulation.None,
  host: { style: 'display: none' },
  styles: `
    button {
      min-width: 120px;
      min-height: 60px;
      margin: 8px;
      padding: 12px 24px;
      border: 3px solid crimson;
      border-radius: 12px;
      background: gold;
      box-shadow: 4px 4px 0 black;
      color: navy;
      font: bold 20px serif;
      text-transform: uppercase;
      opacity: 0.9;
      transition: transform 1s;
    }
    button:hover {
      background: orange;
      transform: rotate(3deg);
    }
    button:focus {
      outline: 5px solid magenta;
    }
    button:active {
      transform: scale(0.9);
    }
  `,
  template: '',
})
export class ButtonStyles {}

@Component({
  selector: 'app-root',
  imports: [AsyncPipe, GalleryComponent, ViewerComponent, ModuleUser, ButtonStyles, PlainFields, RouterLink, RouterOutlet],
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
      @case ('dark-page') {
        <!-- light text on a dark background -->
        <div style="background: #222; color: #eee"><gallery [maxRowsPerPage]="1" /></div>
      }
      @case ('app-button-styles') {
        <app-button-styles />
        <gallery [maxRowsPerPage]="1" />
      }
      @case ('router') {
        <nav>
          <a routerLink="/gallery">gallery page</a>
          <a routerLink="/other">other page</a>
        </nav>
        <output aria-label="router log">{{ routerEvents().join(' ') }}</output>
        <router-outlet />
      }
      @case ('switch-source') {
        <button (click)="galleryName.set('second')">second gallery</button>
        <button (click)="metadataUri.set('assets/img/gallery/custom.json')">custom metadata</button>
        <gallery [galleryName]="galleryName()" [metadataUri]="metadataUri()" />
      }
      @case ('close-by-code') {
        <gallery #closing (viewerChange)="logViewerChange($event); $event && closeSoon(closing)" />
        <output aria-label="viewerChange log">{{ viewerChanges().join(' ') }}</output>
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
      @case ('sidebar') {
        <!-- the gallery is in a flex item -->
        <div style="display: flex">
          <nav style="flex: none; width: 200px">sidebar</nav>
          <main style="flex: 1"><gallery /></main>
        </div>
      }
      @case ('grid') {
        <!-- the gallery is a grid item itself, the grid does not say how wide its column is -->
        <div style="display: grid"><gallery /></div>
      }
      @case ('scroll-box') {
        <!-- a box of a fixed height that scrolls what does not fit, as the content area of many apps is -->
        <button (click)="boxHeight.set(box.scrollHeight + 3)">box a bit higher than the gallery</button>
        <div #box style="overflow: auto" [style.height.px]="boxHeight()"><gallery /></div>
      }
      @case ('text-field') {
        <input aria-label="text field" />
        <gallery [flexImageSize]="40" />
      }
      @case ('two-galleries') {
        <gallery [galleryName]="''" />
        <gallery [galleryName]="'second'" />
      }
      @case ('viewer-index') {
        <gallery
          #indexed
          [images]="imageSource === 'file' ? undefined : listed()"
          [includeViewer]="viewerPlace === 'inside'"
          [viewerIndex]="shown()"
          (viewerIndexChange)="shown.set($event); logZone()"
          (viewerChange)="logViewerChange($event); logZone()" />
        @if (viewerPlace === 'external') {
          <viewer [gallery]="indexed" />
        }
        <output aria-label="viewerIndex">{{ '' + shown() }}</output>
        <output aria-label="viewerChange log">{{ viewerChanges().join(' ') }}</output>
        <output aria-label="zone log">{{ zones().join(' ') }}</output>
      }
      @case ('two-viewer-indexes') {
        <gallery [galleryName]="''" [(viewerIndex)]="shown" (viewerChange)="logViewerChange($event)" />
        <gallery [galleryName]="'second'" [(viewerIndex)]="shownSecond" (viewerChange)="logSecondViewerChange($event)" />
        <output aria-label="viewerIndex">{{ '' + shown() }}</output>
        <output aria-label="viewerChange log">{{ viewerChanges().join(' ') }}</output>
        <output aria-label="second viewerIndex">{{ '' + shownSecond() }}</output>
        <output aria-label="second viewerChange log">{{ secondViewerChanges().join(' ') }}</output>
      }
      @case ('plain-fields') {
        <app-plain-fields />
      }
      @case ('removable') {
        @if (galleryThere()) {
          <gallery [(viewerIndex)]="shown" (viewerChange)="logViewerChange($event)" />
        }
        <button (click)="clicks.set(clicks() + 1)">button of the page</button>
        <output aria-label="clicks">{{ clicks() }}</output>
        <output aria-label="viewerIndex">{{ '' + shown() }}</output>
        <output aria-label="viewerChange log">{{ viewerChanges().join(' ') }}</output>
      }
    }
  `,
})
export class App {
  protected readonly scenario = parameters.get('scenario')
  protected readonly viewerChanges = signal<boolean[]>([])
  protected readonly secondViewerChanges = signal<boolean[]>([])
  /** whether the handlers of the app were called inside of the zone of Angular */
  protected readonly zones = signal<boolean[]>([])
  /** the app's value of viewerIndex, for the first and the second gallery */
  protected readonly shown = signal(startIndex())
  protected readonly shownSecond = signal(startIndex('start2'))
  /** ?images=4 passes the first four images to the gallery, ?images=late passes them later, nothing lets it load its file */
  protected readonly imageSource = parameters.get('images') ?? 'file'
  protected readonly listed = signal<ImageMetadata[] | null>(this.imageSource === '4' ? fixtures.slice(0, 4) : null)
  /** ?viewer=external places the viewer next to the gallery, ?viewer=none leaves it out */
  protected readonly viewerPlace = parameters.get('viewer') ?? 'inside'
  private readonly indexed = viewChild<GalleryComponent>('indexed')
  /** the app takes its gallery out of the page, as an @if or a tab of its own would */
  protected readonly galleryThere = signal(true)
  /** counts the clicks on a button of the page, which only get there if no viewer is in the way */
  protected readonly clicks = signal(0)
  private readonly router = inject(Router)
  /** everything the router does, e.g. NavigationStart NavigationEnd Scroll */
  protected readonly routerEvents = signal<string[]>([])
  protected readonly galleryName = signal('')
  protected readonly metadataUri = signal('')
  protected readonly flexImageSize = signal(7)
  protected readonly containerWidth = signal<number | undefined>(undefined)
  protected readonly boxHeight = signal(300)
  protected readonly images = [metadata(1, 3 / 2), metadata(2, 2 / 3, undefined, 'A green portrait'), metadata(3, 1), metadata(4, 4 / 3)]
  protected readonly imagesFromServer = new Subject<ImageMetadata[]>()
  protected readonly imagesWithMissingResolutions = [
    metadata(1, 3 / 2, ['raw']),
    metadata(2, 2 / 3, ['preview_xxs', 'raw']),
    metadata(3, 1, ['preview_xs', 'preview_m']),
    metadata(4, 4 / 3),
  ]

  constructor() {
    this.router.events
      .pipe(takeUntilDestroyed())
      .subscribe((event) => this.routerEvents.update((events) => [...events, event.constructor.name]))

    // What the code of an app does at a time of its own, with no user involved. An open viewer covers the page, so
    // there is nothing to click for a test: it calls these.
    Object.assign(window, {
      harness: {
        show: (index?: number) => this.shown.set(index),
        showSecond: (index?: number) => this.shownSecond.set(index),
        /** numbers of the fixture images, e.g. [4, 3, 2, 1], or null for "not there yet" */
        images: (numbers: number[] | null) => this.listed.set(numbers && numbers.map((number) => fixtures[number - 1])),
        close: () => this.indexed()?.closeViewer(),
        remove: () => this.galleryThere.set(false),
        navigate: (url: string) => void this.router.navigateByUrl(url),
      },
    })
  }

  /** an open viewer covers the page, so nothing on it can be clicked: the app closes it after a moment */
  protected closeSoon(gallery: GalleryComponent) {
    setTimeout(() => gallery.closeViewer(), 1500)
  }

  protected logViewerChange(visible: boolean) {
    this.viewerChanges.update((changes) => [...changes, visible])
  }

  protected logSecondViewerChange(visible: boolean) {
    this.secondViewerChanges.update((changes) => [...changes, visible])
  }

  protected logZone() {
    this.zones.update((zones) => [...zones, NgZone.isInAngularZone()])
  }
}
