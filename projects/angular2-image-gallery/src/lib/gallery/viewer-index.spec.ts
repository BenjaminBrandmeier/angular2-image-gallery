import { shownIndex } from './viewer-index'

describe('shownIndex', () => {
  it('is the value itself for an index of the list', () => {
    expect(shownIndex(0, 12)).toBe(0)
    expect(shownIndex(4, 12)).toBe(4)
    expect(shownIndex(11, 12)).toBe(11)
  })

  it('means closed without a value', () => {
    expect(shownIndex(undefined, 12)).toBeUndefined()
    expect(shownIndex(null, 12)).toBeUndefined()
  })

  it('means closed as long as there are no images, whatever the value is', () => {
    expect(shownIndex(0, 0)).toBeUndefined()
    expect(shownIndex(4, 0)).toBeUndefined()
  })

  it('is the nearest image for a number beyond the list', () => {
    expect(shownIndex(12, 12)).toBe(11)
    expect(shownIndex(99, 12)).toBe(11)
    expect(shownIndex(Infinity, 12)).toBe(11)
    expect(shownIndex(-1, 12)).toBe(0)
    expect(shownIndex(-Infinity, 12)).toBe(0)
  })

  it('is the image a fraction lies in', () => {
    expect(shownIndex(4.5, 12)).toBe(4)
    expect(shownIndex(11.9, 12)).toBe(11)
    expect(Object.is(shownIndex(-0.5, 12), 0)).toBe(true)
  })

  it('means closed for everything that is not a number', () => {
    expect(shownIndex(NaN, 12)).toBeUndefined()
    expect(shownIndex('4', 12)).toBeUndefined()
    expect(shownIndex(true, 12)).toBeUndefined()
    expect(shownIndex({}, 12)).toBeUndefined()
  })
})
