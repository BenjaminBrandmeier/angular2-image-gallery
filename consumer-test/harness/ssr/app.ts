// Root component of the generated app with server-side rendering. Its pages are the routes of the harness
// (app.routes.ts), rendered by a server and taken over by the browser.
import { Component } from '@angular/core'
import { RouterOutlet } from '@angular/router'

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  // The padding keeps the corners of the page white as long as no viewer covers them.
  styles: ':host { display: block; padding: 40px }',
  template: '<router-outlet />',
})
export class App {}
