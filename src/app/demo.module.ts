import { NgModule, provideZoneChangeDetection } from '@angular/core'
import { DemoComponent } from './demo.component'
import { CommonModule } from '@angular/common'
import { BrowserModule } from '@angular/platform-browser'
import { FormsModule } from '@angular/forms'
import { Angular2ImageGalleryModule } from 'angular2-image-gallery'
import { HttpClientModule } from '@angular/common/http'
import { NgxSliderModule } from '@angular-slider/ngx-slider'

@NgModule({
  declarations: [DemoComponent],
  imports: [BrowserModule, CommonModule, FormsModule, HttpClientModule, Angular2ImageGalleryModule, NgxSliderModule],
  providers: [provideZoneChangeDetection({ eventCoalescing: true })],
  bootstrap: [DemoComponent],
  exports: [],
})
export class GalleryDemoModule {}
