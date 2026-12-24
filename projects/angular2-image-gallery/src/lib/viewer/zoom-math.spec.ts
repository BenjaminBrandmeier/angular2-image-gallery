import { clampView, leaving, reach, rubber, unzoomed, zoomAround } from './zoom-math'

// a landscape image that fills the width of a portrait slide
const fitted = { width: 400, height: 300 }
const box = { width: 400, height: 800 }

describe('reach', () => {
  it('is nothing for an image that fits into its slide', () => {
    expect(reach(1, fitted, box)).toEqual({ x: 0, y: 0 })
  })

  it('is half of what the image is larger than the slide, in each direction', () => {
    expect(reach(2, fitted, box)).toEqual({ x: 200, y: 0 })
    expect(reach(4, fitted, box)).toEqual({ x: 600, y: 200 })
  })
})

describe('clampView', () => {
  it('brings an image back that was dragged away from the edge of its slide', () => {
    expect(clampView({ zoom: 2, x: 350, y: -40 }, fitted, box, 6)).toEqual({ zoom: 2, x: 200, y: 0 })
  })

  it('leaves a view alone that shows no edge of the image', () => {
    expect(clampView({ zoom: 4, x: -500, y: 150 }, fitted, box, 6)).toEqual({ zoom: 4, x: -500, y: 150 })
  })

  it('makes an image as large as its slide that was pinched smaller', () => {
    expect(clampView({ zoom: 0.7, x: 30, y: 20 }, fitted, box, 6)).toEqual(unzoomed)
  })

  it('takes a zoom that is hardly one for none', () => {
    expect(clampView({ zoom: 1.01, x: 2, y: 0 }, fitted, box, 6)).toEqual(unzoomed)
  })

  it('stops at the largest zoom', () => {
    expect(clampView({ zoom: 9, x: 0, y: 0 }, fitted, box, 6).zoom).toBe(6)
  })
})

describe('zoomAround', () => {
  it('keeps the center where it is when zooming around the center', () => {
    expect(zoomAround(unzoomed, 2.5, { x: 0, y: 0 })).toEqual({ zoom: 2.5, x: 0, y: 0 })
  })

  it('keeps the point of the image under the finger where it is', () => {
    const point = { x: 100, y: -50 }
    const before = { zoom: 2, x: 40, y: 10 }
    const after = zoomAround(before, 3, point)

    // the same point of the image, measured from its center at zoom 1
    expect((point.x - after.x) / after.zoom).toBeCloseTo((point.x - before.x) / before.zoom, 9)
    expect((point.y - after.y) / after.zoom).toBeCloseTo((point.y - before.y) / before.zoom, 9)
  })
})

describe('rubber', () => {
  it('follows the fingers between the limits', () => {
    expect(rubber(3, 1, 6)).toBe(3)
  })

  it('follows them halfway below the smallest zoom, and not below 60 % of it', () => {
    expect(rubber(0.8, 1, 6)).toBeCloseTo(0.9, 9)
    expect(rubber(0.1, 1, 6)).toBe(0.6)
  })

  it('follows them by a third above the largest zoom', () => {
    expect(rubber(9, 1, 6)).toBeCloseTo(6.9, 9)
  })
})

describe('leaving', () => {
  it('stays on the image after a pull that is short and slow', () => {
    expect(leaving(-40, -0.1, 60)).toBe(0)
    expect(leaving(40, 0.1, 60)).toBe(0)
  })

  it('moves on after a pull far beyond the edge', () => {
    expect(leaving(-61, 0, 60)).toBe(1)
    expect(leaving(61, 0, 60)).toBe(-1)
  })

  it('moves on after a short and quick pull', () => {
    expect(leaving(-20, -0.5, 60)).toBe(1)
    expect(leaving(20, 0.5, 60)).toBe(-1)
  })

  it('stays if the image was not pulled beyond its edge, however fast it was moved', () => {
    expect(leaving(0, -3, 60)).toBe(0)
  })
})
