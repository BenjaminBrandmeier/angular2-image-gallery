import { of } from 'rxjs'
import { ImageService } from '../services/image.service'
import { GalleryComponent } from './gallery.component'
import characterization from './layout.characterization.json'

// layout.characterization.json holds what the gallery rendered before its layout was touched. Only this harness may
// change, the expectations stay as they are.

type Case = typeof characterization.cases[number]

const datasets: Record<string, number[][]> = characterization.datasets

/** rows and sizes of a freshly created gallery after its metadata arrived, jsdom has no layout so the width is stubbed */
function firstRendering({ dataset, containerWidth, flexImageSize, flexBorderSize, maxRowsPerPage }: Case) {
  const images = datasets[dataset].map(([width, height], index) => ({
    name: `image${index}.jpg`,
    date: '',
    resolutions: {
      preview_xxs: { path: `preview_xxs/image${index}.jpg`, width, height },
      preview_xs: { path: `preview_xs/image${index}.jpg`, width: width * 2, height: height * 2 },
    },
  }))
  const component = new GalleryComponent(
    new ImageService(),
    { get: () => of(images) } as any,
    { detectChanges() {}, markForCheck() {} } as any
  )
  component.galleryContainer = { nativeElement: { clientWidth: containerWidth } } as any
  component.imageElements = { toArray: () => [] } as any
  component.providedImageSize = flexImageSize
  component.providedImageMargin = flexBorderSize
  component.rowsPerPage = maxRowsPerPage
  // the order in which Angular calls the hooks
  component.ngOnChanges({})
  component.ngOnInit()

  return {
    margin: component.calcImageMargin(),
    rowCount: component.gallery.length,
    rows: component.gallery.slice(0, maxRowsPerPage).map((row: any[]) => ({
      first: component.images.indexOf(row[0]),
      heights: row.map((image) => image.height),
      widths: row.map((image) => image.width),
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
        rows: expected.rows.map(({ first, height, widths }) => ({ first, heights: widths.map(() => height), widths })),
      })
    })
  }
})
