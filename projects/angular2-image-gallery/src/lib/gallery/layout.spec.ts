import { imagesAbove, layoutRows, Size, Thumbnail } from './layout'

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

describe('imagesAbove', () => {
  const row = (index: number, count: number, height: number): Thumbnail[] =>
    Array.from({ length: count }, (_, offset) => ({ index: index + offset, width: 100, height }))
  // rows begin at 0, 103, 256 and 359
  const layout = { margin: 3, rows: [row(0, 3, 100), row(3, 2, 150), row(5, 4, 100), row(9, 1, 100)] }

  it('counts the images of the rows that begin above the height', () => {
    expect(imagesAbove(layout, 1)).toBe(3)
    expect(imagesAbove(layout, 103)).toBe(3)
    expect(imagesAbove(layout, 104)).toBe(5)
    expect(imagesAbove(layout, 256.5)).toBe(9)
    expect(imagesAbove(layout, 5000)).toBe(10)
  })

  it('counts nothing if the first row begins below the height, or if there is no row', () => {
    expect(imagesAbove(layout, 0)).toBe(0)
    expect(imagesAbove(layout, -200)).toBe(0)
    expect(imagesAbove({ margin: 3, rows: [] }, 500)).toBe(0)
  })
})
