import type { Sorting } from './options.js'

type Sortable = { name: string; date?: string; dominantColor?: string }

export function sortImages<Image extends Sortable>(images: Image[], sorting: Sorting): Image[] {
  const byName = [...images].sort((a, b) => a.name.localeCompare(b.name))
  switch (sorting) {
    case 'name':
      return byName
    case 'date':
      return sortByDate(byName)
    case 'color':
      return sortByColor(byName)
  }
}

/** oldest first, images without a date at the end. The EXIF format sorts as text: "2015:07:02 19:52:01". */
function sortByDate<Image extends Sortable>(images: Image[]): Image[] {
  return [...images].sort((a, b) => {
    if (a.date === undefined || b.date === undefined) {
      return Number(a.date === undefined) - Number(b.date === undefined)
    }
    return a.date < b.date ? -1 : a.date > b.date ? 1 : 0
  })
}

/**
 * Once around the color wheel in eight steps, starting with the colorless images. Within a step the images go from
 * bright to dark and in the next one from dark to bright, so that neighbouring steps meet at a similar brightness.
 */
function sortByColor<Image extends Sortable>(images: Image[]): Image[] {
  const steps: Image[][] = Array.from({ length: 9 }, () => [])
  for (const image of images) {
    steps[Math.ceil(hue(rgb(image.dominantColor)) * 8)].push(image)
  }
  return steps.flatMap((step, i) =>
    step.sort((a, b) => (brightness(rgb(a.dominantColor)) - brightness(rgb(b.dominantColor))) * (i % 2 === 1 ? 1 : -1))
  )
}

type Rgb = [red: number, green: number, blue: number]

/** "#7e8659" as three values from 0 to 1 */
export function rgb(color = '#000000'): Rgb {
  return [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16) / 255) as Rgb
}

/** position on the color wheel from 0 to 1 (not included), 0 for red and for anything without a color */
export function hue([red, green, blue]: Rgb): number {
  const max = Math.max(red, green, blue)
  const range = max - Math.min(red, green, blue)
  if (range === 0) {
    return 0
  }
  const sixth = max === red ? ((green - blue) / range + 6) % 6 : max === green ? (blue - red) / range + 2 : (red - green) / range + 4
  return sixth / 6
}

function brightness([red, green, blue]: Rgb): number {
  return Math.sqrt(0.299 * red ** 2 + 0.587 * green ** 2 + 0.114 * blue ** 2)
}
