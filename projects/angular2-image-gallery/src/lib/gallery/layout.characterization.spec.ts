import { layoutRows } from './layout'
import characterization from './layout.characterization.json'

// layout.characterization.json holds what the gallery rendered before its layout was touched. Only this harness may
// change, the expectations stay as they are.
//
// One difference to that layout is wanted, and it is spelled out here instead of in the file: if the images of the
// last row were too wide for the container at their ideal height, those versions left the row as it was and its last
// image was cut off. Such a row is scaled down to fit now, as every other row always was. Everything else is the same
// down to the last bit.

type Case = typeof characterization.cases[number]

const datasets: Record<string, number[][]> = characterization.datasets

/**
 * The factor by which a recorded row is expected to be smaller now: below 1 for a last row that was wider than the
 * container, 1 for every other row. Calculated the way the layout does it, so that the results are the same floats.
 */
function scaleOfRow({ containerWidth, margin, rowCount, rows }: Case, row: number): number {
  if (row !== rowCount - 1) {
    return 1
  }
  let width = 0
  for (const imageWidth of rows[row].widths) {
    width += imageWidth
  }
  return Math.min(1, (containerWidth - (rows[row].widths.length - 1) * margin) / width)
}

/** whether the recorded layout let the last row stick out of the container */
const lastRowWasTooWide = (expected: Case) => expected.rows.some((_, row) => scaleOfRow(expected, row) < 1)

/** rows and sizes of the first page of a gallery */
function firstRendering({ dataset, containerWidth, flexImageSize, flexBorderSize, maxRowsPerPage }: Case) {
  const sizes = datasets[dataset].map(([width, height]) => ({ width, height }))
  const { margin, rows } = layoutRows(sizes, containerWidth, flexBorderSize, flexImageSize)

  return {
    margin,
    rowCount: rows.length,
    rows: rows.slice(0, maxRowsPerPage).map((row) => ({
      indexes: row.map((thumbnail) => thumbnail.index),
      heights: row.map((thumbnail) => thumbnail.height),
      widths: row.map((thumbnail) => thumbnail.width),
    })),
  }
}

describe('gallery layout is the same as in 22.0.0-next.0, except for a last row that was too wide', () => {
  it('has cases', () => {
    expect(characterization.cases.length).toBe(338)
  })

  it('differs in the cases whose last row was too wide for the container, and in no other', () => {
    expect(characterization.cases.filter(lastRowWasTooWide).length).toBe(129)
  })

  for (const expected of characterization.cases) {
    const { dataset, containerWidth, flexImageSize, flexBorderSize, maxRowsPerPage } = expected

    it(`${dataset}, ${containerWidth}px wide, flexImageSize ${flexImageSize}, flexBorderSize ${flexBorderSize}, ${maxRowsPerPage} rows per page`, () => {
      expect(firstRendering(expected)).toEqual({
        margin: expected.margin,
        rowCount: expected.rowCount,
        rows: expected.rows.map(({ first, height, widths }, row) => {
          const scale = scaleOfRow(expected, row)
          return {
            indexes: widths.map((_, offset) => first + offset),
            heights: widths.map(() => height * scale),
            widths: widths.map((width) => width * scale),
          }
        }),
      })
    })
  }
})
