import { layoutRows, Size, Thumbnail } from './layout'

const images: Size[] = [
  { width: 563, height: 375 },
  { width: 250, height: 375 },
  { width: 375, height: 375 },
  { width: 500, height: 375 },
  { width: 1125, height: 375 },
  { width: 563, height: 375 },
  { width: 281, height: 375 },
]

describe('layoutRows', () => {
  it('fills the container with every row but the last', () => {
    const { margin, rows } = layoutRows(images, 1000, 3, 7)

    expect(rows.length).toBeGreaterThan(1)
    for (const row of rows.slice(0, -1)) {
      const width = row.reduce((sum, thumbnail) => sum + thumbnail.width, 0) + (row.length - 1) * margin
      expect(width).toBeCloseTo(1000, 9)
    }
  })

  it('keeps the order and the ratio of the images and gives all images of a row the same height', () => {
    const { rows } = layoutRows(images, 1000, 3, 7)

    const thumbnails = ([] as Thumbnail[]).concat(...rows)
    expect(thumbnails.map((thumbnail) => thumbnail.index)).toEqual(images.map((_, index) => index))
    for (const row of rows) {
      for (const { index, width, height } of row) {
        expect(height).toBe(row[0].height)
        expect(width / height).toBeCloseTo(images[index].width / images[index].height, 9)
      }
    }
  })

  it('shows the last row in the ideal height without stretching it', () => {
    const { rows } = layoutRows(images, 1000, 3, 7)

    expect(rows[rows.length - 1].every((thumbnail) => thumbnail.height === 1000 / (80 / 7) + 100)).toBe(true)
  })

  it('scales the space between images with the width of the container, at least 1px', () => {
    expect(layoutRows(images, 1920, 3, 7).margin).toBe(3)
    expect(layoutRows(images, 960, 3, 7).margin).toBe(2)
    expect(layoutRows(images, 320, 3, 7).margin).toBe(1)
  })

  it('leaves the sizes it gets untouched and returns the same result every time', () => {
    const frozen = images.map((image) => Object.freeze({ ...image }))

    const first = layoutRows(frozen, 1000, 3, 7)
    layoutRows(frozen, 1000, 3, 40)

    expect(frozen).toEqual(images)
    expect(layoutRows(frozen, 1000, 3, 7)).toEqual(first)
  })

  it('returns no rows without images', () => {
    expect(layoutRows([], 1000, 3, 7).rows).toEqual([])
  })
})
