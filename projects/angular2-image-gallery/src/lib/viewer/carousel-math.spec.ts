import { fit, isNear, nearestSlide, slideAfterDrag } from './carousel-math'

describe('fit', () => {
  it('fills the width of the box with an image that is wider than the box', () => {
    expect(fit(2, { width: 400, height: 800 })).toEqual({ width: 400, height: 200 })
  })

  it('fills the height of the box with an image that is narrower than the box', () => {
    expect(fit(0.5, { width: 1280, height: 720 })).toEqual({ width: 360, height: 720 })
  })
})

describe('nearestSlide', () => {
  it('changes in the middle between two slides', () => {
    expect(nearestSlide(649, 1300, 12)).toBe(0)
    expect(nearestSlide(651, 1300, 12)).toBe(1)
  })

  it('stays within the slides while the carousel is pulled beyond its ends', () => {
    expect(nearestSlide(-80, 1300, 12)).toBe(0)
    expect(nearestSlide(11 * 1300 + 900, 1300, 12)).toBe(11)
  })
})

describe('isNear', () => {
  it('is true for a slide and its two neighbours', () => {
    expect([2, 3, 4, 5, 6].map((index) => isNear(index, 4))).toEqual([false, true, true, true, false])
  })

  it('covers the neighbours of every given slide', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].filter((index) => isNear(index, 1, 6))).toEqual([0, 1, 2, 5, 6, 7])
  })
})

describe('slideAfterDrag', () => {
  it('goes back after a short and slow drag', () => {
    expect(slideAfterDrag(3, 100, 0.1, 1280, 12)).toBe(3)
  })

  it('goes on after a quarter of the width, in the direction of the drag', () => {
    expect(slideAfterDrag(3, 321, 0, 1280, 12)).toBe(4)
    expect(slideAfterDrag(3, -321, 0, 1280, 12)).toBe(2)
  })

  it('goes on after a quick flick', () => {
    expect(slideAfterDrag(3, 40, 0.5, 1280, 12)).toBe(4)
    expect(slideAfterDrag(3, -40, -0.5, 1280, 12)).toBe(2)
  })

  it('ignores a flick against the direction of the drag and one of a few px', () => {
    expect(slideAfterDrag(3, 40, -0.5, 1280, 12)).toBe(3)
    expect(slideAfterDrag(3, 8, 0.5, 1280, 12)).toBe(3)
  })

  it('stays on the first and on the last slide', () => {
    expect(slideAfterDrag(0, -500, -1, 1280, 12)).toBe(0)
    expect(slideAfterDrag(11, 500, 1, 1280, 12)).toBe(11)
  })
})
