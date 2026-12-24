// Routes of the generated apps, used by the scenario "router". Every other scenario stays on the empty path.
import { Component, input, linkedSignal } from '@angular/core'
import { RouterLink, Routes } from '@angular/router'
import { GalleryComponent } from 'angular2-image-gallery'

let galleryPages = 0

@Component({
  selector: 'app-gallery-page',
  imports: [GalleryComponent],
  template: `
    <p>gallery page number {{ number }}</p>
    <!-- space above the gallery, so the page has to be scrolled to reach it -->
    <div style="height: 900px"></div>
    <gallery [flexImageSize]="40" />
  `,
})
export class GalleryPage {
  /** counts up if the router creates the page again */
  protected readonly number = ++galleryPages
}

@Component({
  selector: 'app-other-page',
  template: '<p>other page</p>',
})
export class OtherPage {}

/** The recipe of the README for links that lead straight into the viewer: /deep?image=4 */
@Component({
  selector: 'app-deep-link-page',
  imports: [GalleryComponent, RouterLink],
  template: `
    <a routerLink="." [queryParams]="{ image: 7 }" queryParamsHandling="merge">link to the eighth image</a>
    <gallery [(viewerIndex)]="shown" />
    <output aria-label="shown image">{{ '' + shown() }}</output>
  `,
})
export class DeepLinkPage {
  /** the query parameter, set by the router */
  readonly image = input(undefined, { transform: (value: string | undefined) => (value === undefined ? undefined : Number(value)) })
  protected readonly shown = linkedSignal(() => this.image())
}

export const routes: Routes = [
  { path: 'gallery', component: GalleryPage },
  { path: 'other', component: OtherPage },
  { path: 'deep', component: DeepLinkPage },
]
