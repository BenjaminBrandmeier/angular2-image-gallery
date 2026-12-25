export interface Size {
  width: number
  height: number
}

/** an image in the gallery: its position in the list of images and the size it is shown in, in px */
export interface Thumbnail extends Size {
  index: number
}

export interface Layout {
  /** space between two images and between two rows, in px */
  margin: number
  rows: Thumbnail[][]
}

/**
 * Arranges images in rows that fill the width of the container. An image joins a row as long as that brings the height
 * of the row closer to the ideal height. The last row is not stretched and may be narrower than the container. If its
 * images are too wide for the container, it is scaled down to fit like every other row.
 *
 * Only the ratio of the image sizes matters. The order of the calculations is the one of the versions up to
 * 22.0.0-next.0, so the results are the same down to the last bit (see layout.characterization.spec.ts). The one
 * exception is a last row that is too wide: those versions left it as it was, and its last image was cut off.
 */
export function layoutRows(images: readonly Size[], containerWidth: number, flexBorderSize: number, flexImageSize: number): Layout {
  const margin = Math.round(Math.max(1, flexBorderSize * (containerWidth / 1920)))
  const idealHeight = containerWidth / (80 / flexImageSize) + 100
  const widths = images.map(({ width, height }) => width * (idealHeight / height))

  /** the factor that makes the images from start to end fill the container, both at ideal height before */
  const fit = (start: number, end: number) => {
    let width = 0
    for (let i = start; i < end; i++) {
      width += widths[i]
    }
    return (containerWidth - (end - start - 1) * margin) / width
  }
  const distanceToIdealHeight = (start: number, end: number) => Math.abs(idealHeight - idealHeight * fit(start, end))

  const rows: Thumbnail[][] = []
  for (let start = 0, end = 1; start < images.length; start = end++) {
    while (end < images.length && distanceToIdealHeight(start, end) > distanceToIdealHeight(start, end + 1)) {
      end++
    }
    const scale = end < images.length ? fit(start, end) : Math.min(1, fit(start, end))
    rows.push(
      widths.slice(start, end).map((width, offset) => ({ index: start + offset, width: width * scale, height: idealHeight * scale }))
    )
  }
  return { margin, rows }
}

/** The number of images in the rows that begin less than `height` px below the top of the first row. */
export function imagesAbove({ margin, rows }: Layout, height: number): number {
  let top = 0
  let count = 0
  for (const row of rows) {
    if (top >= height) {
      break
    }
    count += row.length
    top += row[0].height + margin
  }
  return count
}
