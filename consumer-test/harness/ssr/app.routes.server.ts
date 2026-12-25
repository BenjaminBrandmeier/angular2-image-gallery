// How the server renders the routes of the generated app with server-side rendering.
import { RenderMode, ServerRoute } from '@angular/ssr'

export const serverRoutes: ServerRoute[] = [
  // when the app is built, as all routes of a new app
  { path: 'gallery', renderMode: RenderMode.Prerender },
  // for every request: a link into the viewer depends on the url
  { path: '**', renderMode: RenderMode.Server },
]
