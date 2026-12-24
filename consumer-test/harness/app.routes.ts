// Routes of the generated apps, used by the scenario "router". Every other scenario stays on the empty path.
import { Component } from '@angular/core'
import { Routes } from '@angular/router'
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

export const routes: Routes = [
  { path: 'gallery', component: GalleryPage },
  { path: 'other', component: OtherPage },
]
