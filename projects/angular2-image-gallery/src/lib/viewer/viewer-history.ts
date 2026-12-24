const marker = 'angular2ImageGalleryViewer'
/** how long the page is kept from being scrolled after a step in the history, in ms */
const holdTime = 500
/** the entries of the viewers that are open right now, on the whole page */
const taken = new Set<string>()

/**
 * Lets Back close the viewer instead of leaving the page: an entry in the history of the browser for as long as the
 * viewer is open. It has the url of the page and a copy of its state.
 *
 * The app gets to see the `popstate` events between the page and this entry. The Angular Router takes them for a
 * navigation to the url it is on already and skips it. But with `withInMemoryScrolling` it scrolls the page to the top
 * after that, so the scroll position is held for a moment after each of these steps.
 */
export class ViewerHistory {
  /** the entry of the open viewer */
  private entry?: { id: string; url: string }
  /** waits for the `history.back()` that removes the entry of a viewer that was closed */
  private afterBack?: () => void
  private backTimer?: ReturnType<typeof setTimeout>
  /** where the history was after its last step: the url, and whether on an entry of a viewer */
  private url: string
  private onEntry: boolean
  /** while the scroll position is held: puts the page back there, and ends the holding */
  private held?: { restore: () => void; release: () => void }
  /** while an open viewer has no entry yet: ends the waiting for the user */
  private stopWaiting?: () => void

  /** scrolls the page on purpose, also while its position is held */
  readonly scroll = (action: () => void) => {
    // whoever scrolled since then: the page starts from where it was
    this.held?.restore()
    action()
    if (this.held) {
      this.hold()
    }
  }

  /** `onBack` is called when the user went back from the entry of the viewer */
  constructor(private readonly onBack: () => void, private readonly window: Window) {
    this.url = window.location.href
    // a reload keeps the entry of a viewer that was open
    this.onEntry = window.history.state?.[marker] !== undefined
    window.addEventListener('popstate', this.onPopState)
  }

  destroy(): void {
    this.window.removeEventListener('popstate', this.onPopState)
    clearTimeout(this.backTimer)
    this.held?.release()
    this.stopWaiting?.()
    this.giveUpEntry()
  }

  /**
   * The viewer opens. If the user did that, its entry is added right away. If the page did it by itself, as with a
   * link that leads straight into the viewer, the entry is added with the first thing the user does in the viewer:
   * until then Back leaves the page, as it would on any page that was just opened. Browsers skip entries that a page
   * added without the user anyway.
   */
  open(): void {
    if (this.afterBack) {
      // The entry of the viewer that was just closed is still on its way out and would take a new one with it.
      const closed = this.afterBack
      this.afterBack = () => {
        closed()
        this.open()
      }
    } else if (!this.entry && !this.stopWaiting) {
      // older browsers do not tell: there the entry is added right away
      const { userActivation } = this.window.navigator as { userActivation?: UserActivation }
      if (this.leftBehind() || (userActivation?.isActive ?? true)) {
        this.addEntry()
      } else {
        this.waitForUser()
      }
    }
  }

  /**
   * The entry the history is on, if it is the one of a viewer that is gone: a reload keeps it, and the user can come
   * back to it with Forward after the viewer was closed.
   */
  private leftBehind(): string | undefined {
    const id: unknown = this.window.history.state?.[marker]
    return typeof id === 'string' && !taken.has(id) ? id : undefined
  }

  /** The viewer gets its entry: the one a viewer left behind if the history is on it, a new one otherwise. */
  private addEntry(): void {
    const { history, location } = this.window
    const state: unknown = history.state
    const id = this.leftBehind()
    this.entry = { id: id ?? `${Date.now()}-${Math.random()}`, url: location.href }
    if (!id) {
      history.pushState({ ...(typeof state === 'object' ? state : undefined), [marker]: this.entry.id }, '')
    }
    taken.add(this.entry.id)
    this.url = location.href
    this.onEntry = true
  }

  private giveUpEntry(): void {
    if (this.entry) {
      taken.delete(this.entry.id)
      this.entry = undefined
    }
  }

  private waitForUser(): void {
    const { window } = this
    // The end of a tap or a click and not its beginning: that is when browsers take the user for active, and an entry
    // that is added then is not one they skip. A swipe never counts for them, its entry is added all the same.
    const events = ['keydown', 'pointerup', 'pointercancel', 'touchend', 'touchcancel', 'wheel']
    const onEvent = (event: Event) => {
      // Escape closes the viewer, its entry would be gone the moment it is there
      if ((event as KeyboardEvent).key !== 'Escape') {
        this.stopWaiting?.()
        this.addEntry()
      }
    }
    events.forEach((type) => window.addEventListener(type, onEvent, { capture: true, passive: true }))
    this.stopWaiting = () => {
      events.forEach((type) => window.removeEventListener(type, onEvent, true))
      this.stopWaiting = undefined
    }
  }

  /**
   * The viewer is closed. Removes its entry, unless Back did that already, and calls `then` after that: the browser
   * restores the scroll position of the entry it returns to, which would undo any scrolling before.
   */
  close(then: () => void): void {
    const { history, location } = this.window
    const entry = this.entry
    this.giveUpEntry()
    this.stopWaiting?.()
    // After a navigation of the app the entry is not the current one any more. It stays where it is then.
    if (entry && history.state?.[marker] === entry.id && location.href === entry.url) {
      this.afterBack = then
      history.back()
      // in case the event never arrives
      this.backTimer = setTimeout(() => this.backArrived(), 1000)
    } else {
      then()
    }
  }

  private readonly onPopState = (event: PopStateEvent) => {
    const { href } = this.window.location
    const id: unknown = event.state?.[marker]
    // A step between the page and an entry of a viewer, also one that a reload or a step forward left behind.
    // A step to another url leads to another page, which is up to the app.
    if (href === this.url && (this.onEntry || id !== undefined)) {
      this.hold()
    }
    this.url = href
    this.onEntry = id !== undefined

    if (this.afterBack) {
      // the browser restores the scroll position right after this event
      setTimeout(() => this.backArrived())
    } else if (this.entry && id !== this.entry.id) {
      // the user left the entry of the viewer
      this.giveUpEntry()
      this.onBack()
    }
  }

  private backArrived(): void {
    clearTimeout(this.backTimer)
    const then = this.afterBack
    this.afterBack = undefined
    then?.()
  }

  /** Keeps the page where it is now for a moment, whoever scrolls it. The user ends that by scrolling. */
  private hold(): void {
    this.held?.release()
    const { window } = this
    const [left, top] = [window.scrollX, window.scrollY]
    const restore = () => {
      if (window.scrollX !== left || window.scrollY !== top) {
        window.scrollTo({ left, top, behavior: 'instant' })
      }
    }
    const userEvents = ['wheel', 'touchstart', 'pointerdown', 'keydown']
    const release = () => {
      clearTimeout(timer)
      window.removeEventListener('scroll', restore)
      userEvents.forEach((type) => window.removeEventListener(type, release, true))
      this.held = undefined
    }
    const timer = setTimeout(release, holdTime)
    // runs before the next frame is painted: the page is never seen in the wrong place
    window.addEventListener('scroll', restore)
    userEvents.forEach((type) => window.addEventListener(type, release, { capture: true, passive: true }))
    this.held = { restore, release }
  }
}
