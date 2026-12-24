// Root component of the generated apps. The url picks the scenario: /?scenario=default
import { Component, signal } from '@angular/core'
import { GalleryComponent, ViewerComponent } from 'angular2-image-gallery'

@Component({
  selector: 'app-root',
  imports: [GalleryComponent, ViewerComponent],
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

  protected logViewerChange(visible: boolean) {
    this.viewerChanges.update((changes) => [...changes, visible])
  }
}
