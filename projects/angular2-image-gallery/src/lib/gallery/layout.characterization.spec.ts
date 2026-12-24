import { layoutRows } from './layout'
import characterization from './layout.characterization.json'

// layout.characterization.json holds what the gallery rendered before its layout was touched. Only this harness may
// change, the expectations stay as they are.

type Case = typeof characterization.cases[number]

const datasets: Record<string, number[][]> = characterization.datasets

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

describe('gallery layout is the same as in 22.0.0-next.0', () => {
  it('has cases', () => {
    expect(characterization.cases.length).toBe(338)
  })

  for (const expected of characterization.cases) {
    const { dataset, containerWidth, flexImageSize, flexBorderSize, maxRowsPerPage } = expected

    it(`${dataset}, ${containerWidth}px wide, flexImageSize ${flexImageSize}, flexBorderSize ${flexBorderSize}, ${maxRowsPerPage} rows per page`, () => {
      expect(firstRendering(expected)).toEqual({
        margin: expected.margin,
        rowCount: expected.rowCount,
        rows: expected.rows.map(({ first, height, widths }) => ({
          indexes: widths.map((_, offset) => first + offset),
          heights: widths.map(() => height),
          widths,
        })),
      })
    })
  }
})
