import { ViewerHistory } from './viewer-history'

/** the next `popstate` event, with every listener done and the timers that follow it */
const step = (action: () => void) =>
  new Promise<void>((resolve) => {
    window.addEventListener('popstate', () => setTimeout(resolve, 10), { once: true })
    action()
  })

describe('ViewerHistory', () => {
  let viewerHistory: ViewerHistory
  let closedByBack: number

  beforeEach(() => {
    history.replaceState({ app: 'state' }, '', '/gallery')
    closedByBack = 0
    viewerHistory = new ViewerHistory(() => closedByBack++, window)
  })

  afterEach(() => {
    viewerHistory.destroy()
    vi.restoreAllMocks()
  })

  it('adds an entry with the url and the state of the page when the viewer opens', () => {
    const entries = history.length

    viewerHistory.open()

    expect(history.length).toBe(entries + 1)
    expect(location.pathname).toBe('/gallery')
    expect(history.state).toMatchObject({ app: 'state' })
    expect(history.state).not.toEqual({ app: 'state' })
  })

  it('adds one entry, however often the viewer says that it is open', () => {
    const entries = history.length

    viewerHistory.open()
    viewerHistory.open()

    expect(history.length).toBe(entries + 1)
  })

  it('tells the viewer that the user went back', async () => {
    viewerHistory.open()

    await step(() => history.back())

    expect(closedByBack).toBe(1)
    expect(history.state).toEqual({ app: 'state' })
  })

  it('has nothing left to remove after Back closed the viewer', async () => {
    viewerHistory.open()
    await step(() => history.back())
    const then = vi.fn()

    viewerHistory.close(then)

    expect(then).toHaveBeenCalledOnce()
    expect(history.state).toEqual({ app: 'state' })
  })

  it('removes the entry when the viewer was closed otherwise, and goes on after that', async () => {
    viewerHistory.open()
    const then = vi.fn()

    await step(() => viewerHistory.close(then))

    expect(then).toHaveBeenCalledOnce()
    expect(closedByBack).toBe(0)
    expect(history.state).toEqual({ app: 'state' })
  })

  it('leaves the entry alone if the app has navigated on since the viewer opened', () => {
    viewerHistory.open()
    history.pushState({ app: 'next page' }, '', '/other')
    const then = vi.fn()

    viewerHistory.close(then)

    expect(then).toHaveBeenCalledOnce()
    expect(location.pathname).toBe('/other')
    expect(history.state).toEqual({ app: 'next page' })
  })

  it('stays open when the user returns to the entry of the viewer from a later page', async () => {
    viewerHistory.open()
    history.pushState({ app: 'next page' }, '', '/other')

    await step(() => history.back())

    expect(closedByBack).toBe(0)
    expect(location.pathname).toBe('/gallery')
  })

  it('opens again right after it was closed: the new entry waits for the old one to be gone', async () => {
    viewerHistory.open()
    const entries = history.length

    await step(() => {
      viewerHistory.close(() => {})
      viewerHistory.open()
    })

    expect(history.length).toBe(entries)
    expect(history.state).toMatchObject({ app: 'state' })
    expect(history.state).not.toEqual({ app: 'state' })
    // and Back closes it
    await step(() => history.back())
    expect(closedByBack).toBe(1)
  })

  it('keeps the page where it is after a step from an entry that a reload left behind', async () => {
    viewerHistory.open()
    viewerHistory.destroy()
    // the page is loaded again while the viewer is open: its entry is still the current one
    viewerHistory = new ViewerHistory(() => closedByBack++, window)
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    Object.defineProperty(window, 'scrollY', { value: 300, configurable: true })

    await step(() => history.back())
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true })
    window.dispatchEvent(new Event('scroll'))

    expect(scrollTo).toHaveBeenLastCalledWith({ left: 0, top: 300, behavior: 'instant' })
    expect(closedByBack).toBe(0)
  })

  it('does not hold the page after a step to another url', async () => {
    history.pushState({ app: 'next page' }, '', '/other')
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})

    await step(() => history.back())
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true })
    window.dispatchEvent(new Event('scroll'))

    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('keeps the page where it is after the step back, until the user scrolls', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    Object.defineProperty(window, 'scrollY', { value: 500, configurable: true })
    viewerHistory.open()
    await step(() => history.back())

    // someone scrolls the page to the top
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true })
    window.dispatchEvent(new Event('scroll'))
    expect(scrollTo).toHaveBeenLastCalledWith({ left: 0, top: 500, behavior: 'instant' })

    scrollTo.mockClear()
    window.dispatchEvent(new Event('wheel'))
    window.dispatchEvent(new Event('scroll'))
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('takes over the entry that a reload left behind, instead of adding one more', async () => {
    viewerHistory.open()
    const state: unknown = history.state
    viewerHistory.destroy()
    // the page is loaded again while the viewer is open, and the viewer opens again
    viewerHistory = new ViewerHistory(() => closedByBack++, window)
    const added = vi.spyOn(history, 'pushState')

    viewerHistory.open()

    expect(added).not.toHaveBeenCalled()
    expect(history.state).toEqual(state)
    // one step back closes the viewer and is on the page
    await step(() => history.back())
    expect(closedByBack).toBe(1)
    expect(history.state).toEqual({ app: 'state' })
  })

  it('takes over its old entry when the user came back to it with Forward', async () => {
    viewerHistory.open()
    await step(() => history.back())
    await step(() => history.forward())
    const added = vi.spyOn(history, 'pushState')
    const then = vi.fn()

    viewerHistory.open()
    expect(added).not.toHaveBeenCalled()
    await step(() => viewerHistory.close(then))

    expect(then).toHaveBeenCalledOnce()
    expect(history.state).toEqual({ app: 'state' })
  })

  it('adds an entry of its own on top of the one of another viewer that is open', () => {
    const other = new ViewerHistory(() => {}, window)
    other.open()
    const added = vi.spyOn(history, 'pushState')

    viewerHistory.open()

    expect(added).toHaveBeenCalledOnce()
    other.destroy()
  })

  describe('in a browser that tells whether the user is active', () => {
    const userIs = (isActive: boolean) => Object.defineProperty(navigator, 'userActivation', { value: { isActive }, configurable: true })
    const key = (key: string) => window.dispatchEvent(new KeyboardEvent('keydown', { key }))
    /** counts the entries that are added: the length of the history does not grow after a step back */
    let added: ReturnType<typeof vi.spyOn>

    beforeEach(() => {
      added = vi.spyOn(history, 'pushState')
    })

    afterEach(() => {
      Reflect.deleteProperty(navigator, 'userActivation')
    })

    it('adds the entry right away when the user opened the viewer', () => {
      userIs(true)

      viewerHistory.open()

      expect(added).toHaveBeenCalledOnce()
    })

    it('adds no entry when the page opened the viewer by itself', () => {
      userIs(false)

      viewerHistory.open()

      expect(added).not.toHaveBeenCalled()
      expect(history.state).toEqual({ app: 'state' })
    })

    it.each(['keydown', 'pointerup', 'pointercancel', 'touchend', 'touchcancel', 'wheel'])(
      'adds the entry with the first thing the user does in the viewer: %s',
      async (type) => {
        userIs(false)
        viewerHistory.open()

        window.dispatchEvent(new Event(type))
        window.dispatchEvent(new Event(type))
        key('ArrowRight')

        expect(added).toHaveBeenCalledOnce()
        expect(history.state).toMatchObject({ app: 'state' })
        expect(history.state).not.toEqual({ app: 'state' })
        // and Back closes the viewer
        await step(() => history.back())
        expect(closedByBack).toBe(1)
      }
    )

    it('takes over the entry that a reload left behind without waiting for the user', async () => {
      userIs(true)
      viewerHistory.open()
      viewerHistory.destroy()
      viewerHistory = new ViewerHistory(() => closedByBack++, window)
      added.mockClear()
      userIs(false)

      viewerHistory.open()

      expect(added).not.toHaveBeenCalled()
      await step(() => history.back())
      expect(closedByBack).toBe(1)
    })

    it('adds no entry for Escape, which closes the viewer', () => {
      userIs(false)
      viewerHistory.open()

      key('Escape')

      expect(added).not.toHaveBeenCalled()
    })

    it('adds no entry any more once the viewer is closed', () => {
      userIs(false)
      const then = vi.fn()
      viewerHistory.open()

      viewerHistory.close(then)
      key('ArrowRight')

      expect(then).toHaveBeenCalledOnce()
      expect(added).not.toHaveBeenCalled()
      expect(history.state).toEqual({ app: 'state' })
    })

    it('waits for the user again when the viewer is opened once more', () => {
      userIs(false)
      viewerHistory.open()
      viewerHistory.close(() => {})

      viewerHistory.open()
      expect(added).not.toHaveBeenCalled()
      key('ArrowRight')

      expect(added).toHaveBeenCalledOnce()
    })

    it('stops waiting for the user when it is destroyed', () => {
      userIs(false)
      viewerHistory.open()

      viewerHistory.destroy()
      key('ArrowRight')

      expect(added).not.toHaveBeenCalled()
    })
  })
})
