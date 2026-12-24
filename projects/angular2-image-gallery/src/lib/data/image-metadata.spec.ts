import { ImageMetadata, resolutionsBySize, srcset } from './image-metadata'

const image: ImageMetadata = {
  name: 'my photo.jpg',
  date: '',
  resolutions: {
    raw: { path: 'gallery/raw/my photo.jpg', width: 800, height: 600 },
    preview_xs: { path: 'gallery/preview_xs/my photo.jpg', width: 1024, height: 768 },
    preview_xxs: { path: 'gallery/preview_xxs/my photo.jpg', width: 500, height: 375 },
  },
}

describe('resolutionsBySize', () => {
  it('sorts the resolutions that exist by width, whatever their names and their order are', () => {
    expect(resolutionsBySize(image).map((resolution) => resolution.width)).toEqual([500, 800, 1024])
  })

  it('leaves the metadata untouched', () => {
    resolutionsBySize(image)

    expect(Object.keys(image.resolutions)).toEqual(['raw', 'preview_xs', 'preview_xxs'])
  })
})

describe('srcset', () => {
  it('lists every resolution with its width and encodes blanks, which would end the url', () => {
    expect(srcset(image)).toBe(
      'gallery/preview_xxs/my%20photo.jpg 500w, gallery/raw/my%20photo.jpg 800w, gallery/preview_xs/my%20photo.jpg 1024w'
    )
  })
})
