import { NgModule } from '@angular/core'
import { GalleryComponent } from './gallery/gallery.component'
import { ViewerComponent } from './viewer/viewer.component'

/**
 * @deprecated The components are standalone. Import `GalleryComponent` directly, and `ViewerComponent` if you place
 * the viewer yourself.
 */
@NgModule({
  imports: [GalleryComponent, ViewerComponent],
  exports: [GalleryComponent, ViewerComponent],
})
export class Angular2ImageGalleryModule {}
