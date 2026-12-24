import { altText, ImageMetadata, resolutionsBySize, srcset } from './image-metadata'

const image: ImageMetadata = {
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

describe('altText', () => {
  it('is the description of the image, if it has one', () => {
    expect(altText({ ...image, alt: 'A green portrait' }, 2, 42)).toBe('A green portrait')
  })

  it('is the place of the image in the gallery otherwise', () => {
    expect(altText(image, 2, 42)).toBe('Image 3 of 42')
  })
})
