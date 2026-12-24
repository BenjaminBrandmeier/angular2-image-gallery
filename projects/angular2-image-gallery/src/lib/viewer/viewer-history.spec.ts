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
})
