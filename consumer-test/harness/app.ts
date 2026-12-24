// Root component of the generated apps. The url picks the scenario: /?scenario=default
import { AsyncPipe } from '@angular/common'
import { Component, inject, signal, ViewEncapsulation } from '@angular/core'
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
  imports: [AsyncPipe, GalleryComponent, ViewerComponent, ModuleUser, ButtonStyles, RouterLink, RouterOutlet],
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
  /** everything the router does, e.g. NavigationStart NavigationEnd Scroll */
  protected readonly routerEvents = signal<string[]>([])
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

  constructor() {
    inject(Router)
      .events.pipe(takeUntilDestroyed())
      .subscribe((event) => this.routerEvents.update((events) => [...events, event.constructor.name]))
  }

  /** an open viewer covers the page, so nothing on it can be clicked: the app closes it after a moment */
  protected closeSoon(gallery: GalleryComponent) {
    setTimeout(() => gallery.closeViewer(), 1500)
  }

  protected logViewerChange(visible: boolean) {
    this.viewerChanges.update((changes) => [...changes, visible])
  }
}
