import { ImageMetadata } from '../data/image-metadata'
import { ImageService } from './image.service'

describe('ImageService', () => {
  const images: ImageMetadata[] = [{ name: 'image01.png', date: '', resolutions: {} }]

  it('publishes images, selected index and viewer visibility to subscribers', () => {
    const service = new ImageService()
    const received: unknown[] = []
    service.imagesUpdated$.subscribe((value) => received.push(value))
    service.imageSelectedIndexUpdated$.subscribe((value) => received.push(value))
    service.showImageViewerChanged$.subscribe((value) => received.push(value))

    service.updateImages(images)
    service.updateSelectedImageIndex(3)
    service.showImageViewer(true)
    service.showImageViewer(false)

    expect(received).toEqual([images, 3, true, false])
  })
})
