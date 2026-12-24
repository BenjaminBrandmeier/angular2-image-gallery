/** An image of the gallery, as the convert script describes it in `data.json`. Only `resolutions` is needed. */
export type ImageMetadata = {
  name?: string
  date?: string
  dominantColor?: string
  /** describes the image to those who cannot see it, instead of "Image 3 of 42" */
  alt?: string
  /** the same image in different sizes, by name of the resolution, e.g. `preview_xxs`. Not every resolution has to exist. */
  resolutions: {
    [resolution: string]: {
      path: string
      width: number
      height: number
    }
  }
}

/** the resolutions of an image, the smallest first */
export const resolutionsBySize = (image: ImageMetadata) => Object.values(image.resolutions).sort((a, b) => a.width - b.width)

/** value for the srcset attribute of an image element, the browser picks the resolution that fits its display */
export const srcset = (image: ImageMetadata) =>
  resolutionsBySize(image)
    // a blank would end the url
    .map(({ path, width }) => `${path.replace(/ /g, '%20')} ${width}w`)
    .join(', ')

/** what a screen reader says for an image: its own description, or its place in the gallery */
export const altText = (image: ImageMetadata, index: number, count: number) => image.alt || `Image ${index + 1} of ${count}`
