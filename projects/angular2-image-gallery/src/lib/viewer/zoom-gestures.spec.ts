import type { Mock } from 'vitest'
import { ZoomGestures, ZoomStage } from './zoom-gestures'

interface Stage extends ZoomStage {
  magnify: Mock<ZoomStage['magnify']>
}

/** a carousel of three slides, 400 px wide, with an image in every slide. Nothing is laid out here: every position is 0. */
function carousel(): Stage {
  const element = document.createElement('div')
  for (let i = 0; i < 3; i++) {
    const slide = element.appendChild(document.createElement('div'))
    slide.appendChild(document.createElement('img'))
  }
  document.body.appendChild(element)
  let index = 0
  return {
    element,
    index: Object.assign(() => index, { set: (value: number) => (index = value) }),
    images: () => [1, 2, 3],
    size: () => ({ width: 400, height: 800 }),
    slide: (slide: number) => element.children[slide] as HTMLElement | undefined,
    fitted: () => ({ width: 400, height: 300 }),
    magnify: vi.fn<ZoomStage['magnify']>(),
  }
}

const slide = (stage: ZoomStage, index: number) => stage.slide(index)!
const image = (stage: ZoomStage, index: number) => slide(stage, index).querySelector('img')!
/** fingers on the image in the middle, as the touch events of a browser tell about them */
function touch(stage: ZoomStage, type: string, ...fingers: { x: number; y: number }[]): Event {
  const target = image(stage, stage.index())
  const touches = fingers.map(({ x, y }, identifier) => ({ identifier, target, clientX: x, clientY: y }))
  const event = new Event(type, { bubbles: true, cancelable: true })
  Object.defineProperties(event, { touches: { value: touches }, changedTouches: { value: touches } })
  target.dispatchEvent(event)
  return event
}

const doubleClick = (stage: ZoomStage) => {
  for (let i = 0; i < 2; i++) {
    image(stage, stage.index()).dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 0, clientY: 0 }))
  }
}

describe('ZoomGestures', () => {
  let stage: Stage
  let gestures: ZoomGestures

  beforeEach(() => {
    // no animations: every change is there at once
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    stage = carousel()
    gestures = new ZoomGestures(stage)
  })

  afterEach(() => {
    gestures.destroy()
    stage.element.remove()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('zooms the image in the middle with a double click and marks its slide', () => {
    doubleClick(stage)

    expect(image(stage, 0).style.transform).toContain('scale(2.5)')
    expect(slide(stage, 0).classList.contains('zoomed')).toBe(true)
    expect(stage.magnify).toHaveBeenLastCalledWith(0, 2.5)
    expect(slide(stage, 1).classList.contains('zoomed')).toBe(false)
  })

  it('zooms in and out by steps of the keyboard, and back to the whole image', () => {
    gestures.zoomBy(1)
    expect(image(stage, 0).style.transform).toContain('scale(1.5)')
    gestures.zoomBy(1)
    expect(image(stage, 0).style.transform).toContain('scale(2.25)')
    expect(stage.magnify).toHaveBeenLastCalledWith(0, 2.25)

    gestures.zoomBy(-1)
    expect(image(stage, 0).style.transform).toContain('scale(1.5)')
    gestures.zoomBy(0)
    expect(image(stage, 0).style.transform).toBe('')
    expect(slide(stage, 0).classList.contains('zoomed')).toBe(false)
  })

  it('stops at six times and at the whole image, however often the keys are pressed', () => {
    for (let i = 0; i < 10; i++) {
      gestures.zoomBy(1)
    }
    expect(image(stage, 0).style.transform).toContain('scale(6)')

    for (let i = 0; i < 10; i++) {
      gestures.zoomBy(-1)
    }
    expect(image(stage, 0).style.transform).toBe('')
  })

  it('does nothing with a single click', () => {
    image(stage, 0).dispatchEvent(new MouseEvent('click', { bubbles: true }))

    expect(image(stage, 0).style.transform).toBe('')
    expect(slide(stage, 0).classList.contains('zoomed')).toBe(false)
  })

  it('leaves an image zoomed while the viewer moves on, and unzooms it once it is out of sight', () => {
    doubleClick(stage)
    stage.index.set(1)
    gestures.indexChanged(1)
    expect(slide(stage, 0).classList.contains('zoomed')).toBe(true)

    // the carousel has scrolled one slide and its gap further
    stage.element.scrollLeft = 424
    stage.element.dispatchEvent(new Event('scroll'))

    expect(image(stage, 0).style.transform).toBe('')
    expect(slide(stage, 0).classList.contains('zoomed')).toBe(false)
  })

  it('unzooms an image that was left a second ago, even if the carousel never said that it scrolled', () => {
    vi.useFakeTimers()
    doubleClick(stage)
    stage.index.set(1)
    gestures.indexChanged(1)

    vi.advanceTimersByTime(1000)

    expect(image(stage, 0).style.transform).toBe('')
    expect(slide(stage, 0).classList.contains('zoomed')).toBe(false)
  })

  it('zooms the new image in the middle after the viewer moved on', () => {
    doubleClick(stage)
    stage.index.set(1)
    gestures.indexChanged(1)
    stage.element.scrollLeft = 424
    stage.element.dispatchEvent(new Event('scroll'))
    // the clicks of a double tap that was recognised are ignored for a moment, this one comes later
    vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 1000)

    doubleClick(stage)

    expect(slide(stage, 1).classList.contains('zoomed')).toBe(true)
    expect(slide(stage, 0).classList.contains('zoomed')).toBe(false)
    vi.restoreAllMocks()
  })

  it('unzooms everything when the carousel gets another width', () => {
    doubleClick(stage)

    gestures.resized(true)

    expect(image(stage, 0).style.transform).toBe('')
    expect(slide(stage, 0).classList.contains('zoomed')).toBe(false)
    expect(stage.magnify).toHaveBeenLastCalledWith(0, 1)
  })

  it('keeps the zoom when only the height of the carousel changes', () => {
    doubleClick(stage)

    gestures.resized(false)

    expect(image(stage, 0).style.transform).toContain('scale(2.5)')
    expect(slide(stage, 0).classList.contains('zoomed')).toBe(true)
  })

  it('takes a zoom for gone whose image was replaced', () => {
    doubleClick(stage)
    slide(stage, 0).replaceChildren(document.createElement('img'))

    // the wheel moves a zoomed image, and leaves one alone that is not zoomed
    const wheel = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 50 })
    image(stage, 0).dispatchEvent(wheel)

    expect(slide(stage, 0).classList.contains('zoomed')).toBe(false)
    expect(image(stage, 0).style.transform).toBe('')
    expect(wheel.defaultPrevented).toBe(false)
  })

  it('keeps the browser from scrolling from the second finger on, and zooms with the distance of the fingers', () => {
    expect(touch(stage, 'touchstart', { x: 150, y: 0 }).defaultPrevented).toBe(false)
    expect(touch(stage, 'touchstart', { x: 150, y: 0 }, { x: 250, y: 0 }).defaultPrevented).toBe(true)
    expect(touch(stage, 'touchmove', { x: 100, y: 0 }, { x: 300, y: 0 }).defaultPrevented).toBe(true)

    expect(image(stage, 0).style.transform).toContain('scale(2)')
    expect(slide(stage, 0).classList.contains('zoomed')).toBe(true)
  })

  it('leaves a single finger to the browser as long as the image is not zoomed', () => {
    touch(stage, 'touchstart', { x: 150, y: 0 })

    expect(touch(stage, 'touchmove', { x: 100, y: 0 }).defaultPrevented).toBe(false)
  })

  it('leaves the next finger to the browser if the end of a pinch never came', () => {
    touch(stage, 'touchstart', { x: 150, y: 0 })
    touch(stage, 'touchstart', { x: 150, y: 0 }, { x: 250, y: 0 })
    touch(stage, 'touchmove', { x: 150, y: 0 }, { x: 250, y: 0 })
    // one finger is lifted, the other one stays, and the browser never tells that it was lifted as well
    touch(stage, 'touchend', { x: 150, y: 0 })

    touch(stage, 'touchstart', { x: 150, y: 0 })

    expect(touch(stage, 'touchmove', { x: 100, y: 0 }).defaultPrevented).toBe(false)
    expect(slide(stage, 0).classList.contains('zoomed')).toBe(false)
  })

  it('does not start a pinch if the browser does not hand over the fingers', () => {
    const target = image(stage, 0)
    const touches = [0, 1].map((identifier) => ({ identifier, target, clientX: 150 + identifier * 100, clientY: 0 }))
    const start = new Event('touchstart', { bubbles: true, cancelable: false })
    Object.defineProperties(start, { touches: { value: touches }, changedTouches: { value: touches } })
    target.dispatchEvent(start)

    touch(stage, 'touchmove', { x: 100, y: 0 }, { x: 300, y: 0 })

    expect(image(stage, 0).style.transform).toBe('')
    expect(slide(stage, 0).classList.contains('zoomed')).toBe(false)
  })

  describe('if something fails', () => {
    const broken = () => {
      throw new Error('no size')
    }

    beforeEach(() => {
      doubleClick(stage)
      vi.useFakeTimers()
    })

    it('unzooms everything if a gesture fails, and does not swallow the error', () => {
      stage.fitted = broken

      image(stage, 0).dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 50 }))

      expect(image(stage, 0).style.transform).toBe('')
      expect(slide(stage, 0).classList.contains('zoomed')).toBe(false)
      expect(() => vi.runAllTimers()).toThrow('no size')
    })

    it('lets the carousel go on if the gestures fail when it has another size', () => {
      stage.fitted = broken

      expect(() => gestures.resized(false)).not.toThrow()

      expect(image(stage, 0).style.transform).toBe('')
      expect(slide(stage, 0).classList.contains('zoomed')).toBe(false)
      expect(() => vi.runAllTimers()).toThrow('no size')
    })

    it('lets the carousel go on if the gestures fail when it shows another image', () => {
      stage.magnify.mockImplementationOnce(broken)
      stage.index.set(1)

      expect(() => gestures.indexChanged(1)).not.toThrow()

      expect(image(stage, 0).style.transform).toBe('')
      expect(slide(stage, 0).classList.contains('zoomed')).toBe(false)
      expect(() => vi.runAllTimers()).toThrow('no size')
    })

    it('goes on if even the way back to no zoom fails', () => {
      stage.fitted = broken
      stage.magnify.mockImplementation(broken)

      expect(() => gestures.resized(false)).not.toThrow()

      expect(() => vi.runAllTimers()).toThrow('no size')
    })
  })

  it('stops listening when it is destroyed', () => {
    gestures.destroy()

    doubleClick(stage)

    expect(slide(stage, 0).classList.contains('zoomed')).toBe(false)
  })
})
