import { NgClass, NgFor, NgIf } from '@angular/common'
import { ChangeDetectorRef, Component, effect, inject, input, untracked, ChangeDetectionStrategy } from '@angular/core'
import { animate, state, style, transition, trigger } from '@angular/animations'
import { DomSanitizer } from '@angular/platform-browser'
import { ImageMetadata } from '../data/image-metadata'
import type { GalleryComponent } from '../gallery/gallery.component'

@Component({
  selector: 'viewer',
  imports: [NgClass, NgFor, NgIf],
  templateUrl: './viewer.component.html',
  styleUrls: ['./viewer.component.sass'],
  host: {
    '(document:keydown)': 'onKeydown($event)',
  },
  changeDetection: ChangeDetectionStrategy.Eager,
  animations: [
    trigger('imageTransition', [
      state(
        'enterFromRight',
        style({
          opacity: 1,
          transform: 'translate(0px, 0px)',
        })
      ),
      state(
        'enterFromLeft',
        style({
          opacity: 1,
          transform: 'translate(0px, 0px)',
        })
      ),
      state(
        'leaveToLeft',
        style({
          opacity: 0,
          transform: 'translate(-100px, 0px)',
        })
      ),
      state(
        'leaveToRight',
        style({
          opacity: 0,
          transform: 'translate(100px, 0px)',
        })
      ),
      transition('* => enterFromRight', [
        style({
          opacity: 0,
          transform: 'translate(30px, 0px)',
        }),
        animate('250ms 500ms ease-in'),
      ]),
      transition('* => enterFromLeft', [
        style({
          opacity: 0,
          transform: 'translate(-30px, 0px)',
        }),
        animate('250ms 500ms ease-in'),
      ]),
      transition('* => leaveToLeft', [
        style({
          opacity: 1,
        }),
        animate('250ms ease-out'),
      ]),
      transition('* => leaveToRight', [
        style({
          opacity: 1,
        }),
        animate('250ms ease-out'),
      ]),
    ]),
    trigger('showViewerTransition', [
      state(
        'true',
        style({
          opacity: 1,
        })
      ),
      state(
        'void',
        style({
          opacity: 0,
        })
      ),
      transition('void => *', [
        style({
          opacity: 0,
        }),
        animate('1000ms ease-in'),
      ]),
      transition('* => void', [
        style({
          opacity: 1,
        }),
        animate('500ms ease-out'),
      ]),
    ]),
  ],
})
export class ViewerComponent {
  /** The gallery whose images this viewer shows. */
  readonly gallery = input.required<GalleryComponent>()

  showViewer: boolean
  images: Array<ImageMetadata> = []
  currentIdx: number = 0
  leftArrowVisible: boolean = true
  rightArrowVisible: boolean = true
  categorySelected: string = 'preview_xxs'
  transform: number
  math: Math
  private qualitySelectorShown: boolean = false
  private qualitySelected: string = 'auto'
  private swipeStart: PointerEvent
  private galleryImages: readonly ImageMetadata[]
  private changeDetectorRef = inject(ChangeDetectorRef)

  constructor(private sanitizer: DomSanitizer) {
    effect(() => {
      const gallery = this.gallery()
      const index = gallery.viewerIndex()
      untracked(() => {
        if (index === undefined) {
          this.showViewer = false
        } else {
          this.show(gallery.allImages(), index)
        }
        this.changeDetectorRef.markForCheck()
      })
    })
    this.math = Math
  }

  get leftArrowActive(): boolean {
    return this.currentIdx > 0
  }

  get rightArrowActive(): boolean {
    return this.currentIdx < this.images.length - 1
  }

  // Provisional replacement for HammerJS: the image follows the pointer, a quick horizontal movement navigates.

  onPointerDown(event: PointerEvent): void {
    if (event.isPrimary && event.button === 0) {
      this.swipeStart = event
      // keeps the events coming while the mouse is above the arrows or outside of the window
      ;(event.currentTarget as Element).setPointerCapture(event.pointerId)
    }
  }

  onPointerMove(event: PointerEvent): void {
    if (event.pointerId === this.swipeStart?.pointerId) {
      this.transform = event.clientX - this.swipeStart.clientX
    }
  }

  onPointerUp(event: PointerEvent): void {
    const start = this.swipeStart
    if (event.pointerId !== start?.pointerId) {
      return
    }
    this.swipeStart = undefined

    const deltaX = event.clientX - start.clientX
    const deltaY = event.clientY - start.clientY
    const index = this.currentIdx
    // distance and velocity (px/ms) HammerJS required for a swipe
    if (Math.abs(deltaX) > 10 && Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) / (event.timeStamp - start.timeStamp) > 0.3) {
      this.navigate(deltaX < 0 ? 1 : -1, true)
    }
    if (this.currentIdx === index) {
      this.transform = 0
    }
  }

  /** the browser took over, e.g. to scroll or to zoom */
  onPointerCancel(): void {
    this.swipeStart = undefined
    this.transform = 0
  }

  onResize(): void {
    this.images.forEach((image) => {
      image['viewerImageLoaded'] = false
      image['active'] = false
    })
    this.updateImage()
  }

  showQualitySelector(): void {
    this.qualitySelectorShown = !this.qualitySelectorShown
  }

  qualityChanged(newQuality: any): void {
    this.qualitySelected = newQuality
    this.updateImage()
  }

  imageLoaded(image: any): void {
    image['viewerImageLoaded'] = true
  }

  /**
   * direction (-1: left, 1: right)
   * swipe (user swiped)
   */
  navigate(direction: number, swipe: any): void {
    if ((direction === 1 && this.currentIdx < this.images.length - 1) || (direction === -1 && this.currentIdx > 0)) {
      if (direction == -1) {
        this.images[this.currentIdx]['transition'] = 'leaveToRight'
        this.images[this.currentIdx - 1]['transition'] = 'enterFromLeft'
      } else {
        this.images[this.currentIdx]['transition'] = 'leaveToLeft'
        this.images[this.currentIdx + 1]['transition'] = 'enterFromRight'
      }
      this.currentIdx += direction

      if (swipe) {
        this.hideNavigationArrows()
      } else {
        this.showNavigationArrows()
      }
      this.updateImage()
    }
  }

  showNavigationArrows(): void {
    this.leftArrowVisible = true
    this.rightArrowVisible = true
  }

  closeViewer(): void {
    this.images.forEach((image) => (image['transition'] = undefined))
    this.images.forEach((image) => (image['active'] = false))
    this.gallery().closeViewer()
  }

  onKeydown(event: KeyboardEvent): void {
    if (!this.showViewer) {
      return
    }

    const prevent = [37, 39, 27, 36, 35].find((no) => no === event.keyCode)
    if (prevent) {
      event.preventDefault()
    }

    switch (prevent) {
      case 37:
        // navigate left
        this.navigate(-1, false)
        break
      case 39:
        // navigate right
        this.navigate(1, false)
        break
      case 27:
        // esc
        this.closeViewer()
        break
      case 36:
        // pos 1
        this.images[this.currentIdx]['transition'] = 'leaveToRight'
        this.currentIdx = 0
        this.images[this.currentIdx]['transition'] = 'enterFromLeft'
        this.updateImage()
        break
      case 35:
        // end
        this.images[this.currentIdx]['transition'] = 'leaveToLeft'
        this.currentIdx = this.images.length - 1
        this.images[this.currentIdx]['transition'] = 'enterFromRight'
        this.updateImage()
        break
      default:
        break
    }
  }

  sanitizedImageUrl(img: any, index: number) {
    return this.sanitizer.bypassSecurityTrustStyle(this.rawImageUrl(img, index))
  }

  private show(images: readonly ImageMetadata[], index: number): void {
    if (images !== this.galleryImages) {
      // The viewer keeps its state in the images. It gets copies for that, the images of the gallery stay as they are.
      this.galleryImages = images
      this.images = images.map((image) => ({ ...image }))
    }
    this.currentIdx = index
    this.images.forEach((image) => (image['active'] = false))
    this.images[this.currentIdx]['active'] = true
    this.transform = 0
    this.updateQuality()
    this.showViewer = true
  }

  private rawImageUrl(img: any, index: number) {
    if (img['viewerImageLoaded']) {
      return `url('${img.resolutions[this.categorySelected].path}')`
    } else if (Math.abs(this.currentIdx - index) <= 1) {
      return `url('${img.resolutions['preview_xxs'].path}')`
    }
    return ''
  }

  private hideNavigationArrows(): void {
    this.leftArrowVisible = false
    this.rightArrowVisible = false
  }

  private updateImage(): void {
    // wait for animation to end
    setTimeout(() => {
      this.updateQuality()
      this.images[this.currentIdx]['active'] = true
      this.images.forEach((image) => {
        if (image != this.images[this.currentIdx]) {
          image['active'] = false
          this.transform = 0
        }
      })
      this.changeDetectorRef.markForCheck()
    }, 500)
  }

  private updateQuality(): void {
    const screenWidth = window.innerWidth
    const screenHeight = window.innerHeight

    switch (this.qualitySelected) {
      case 'auto': {
        this.categorySelected = 'preview_xxs'

        if (
          screenWidth > this.images[this.currentIdx].resolutions['preview_xxs'].width &&
          screenHeight > this.images[this.currentIdx].resolutions['preview_xxs'].height
        ) {
          this.categorySelected = 'preview_xs'
        }
        if (
          screenWidth > this.images[this.currentIdx].resolutions['preview_xs'].width &&
          screenHeight > this.images[this.currentIdx].resolutions['preview_xs'].height
        ) {
          this.categorySelected = 'preview_s'
        }
        if (
          screenWidth > this.images[this.currentIdx].resolutions['preview_s'].width &&
          screenHeight > this.images[this.currentIdx].resolutions['preview_s'].height
        ) {
          this.categorySelected = 'preview_m'
        }
        if (
          screenWidth > this.images[this.currentIdx].resolutions['preview_m'].width &&
          screenHeight > this.images[this.currentIdx].resolutions['preview_m'].height
        ) {
          this.categorySelected = 'preview_l'
        }
        if (
          screenWidth > this.images[this.currentIdx].resolutions['preview_l'].width &&
          screenHeight > this.images[this.currentIdx].resolutions['preview_l'].height
        ) {
          this.categorySelected = 'preview_xl'
        }
        if (
          screenWidth > this.images[this.currentIdx].resolutions['preview_xl'].width &&
          screenHeight > this.images[this.currentIdx].resolutions['preview_xl'].height
        ) {
          this.categorySelected = 'raw'
        }
        break
      }
      case 'low': {
        this.categorySelected = 'preview_xxs'
        break
      }
      case 'mid': {
        this.categorySelected = 'preview_m'
        break
      }
      case 'high': {
        this.categorySelected = 'raw'
        break
      }
      default: {
        this.categorySelected = 'preview_m'
      }
    }
  }
}
