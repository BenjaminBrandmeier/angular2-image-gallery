# Migrating from version 21 to version 22

Version 22 is for Angular 22. Gallery and viewer were rewritten for it, and the convert script no longer needs GraphicsMagick. The selector `<gallery>`, the names of all inputs, `(viewerChange)` and the format of `data.json` are the same as before, so most apps get by with the steps 1 to 3.

| What changes | What you have to do |
| --- | --- |
| Angular 22 has no `HammerModule` any more, the gallery swipes without HammerJS | remove `HammerModule` and `hammerjs` ([step 2](#2-remove-what-the-gallery-no-longer-needs)) |
| The gallery no longer needs `@angular/animations` | remove `provideAnimations()` and the package if your app does not use them itself ([step 2](#2-remove-what-the-gallery-no-longer-needs)) |
| A viewer that you placed yourself has to know its gallery | a reference and an attribute, only with `[includeViewer]="false"` ([step 3](#3-fix-what-the-compiler-reports)) |
| `ImageService` is gone | only if your code used it ([step 3](#3-fix-what-the-compiler-reports)) |
| `GalleryComponent` and `ViewerComponent` have other members | only if your code reads from them, for example through `@ViewChild`. `gallery.images.length` still compiles and is always 0 ([step 4](#4-check-what-the-compiler-does-not-report)) |
| The markup of gallery and viewer is new | check your CSS, if it styles their inner elements ([step 4](#4-check-what-the-compiler-does-not-report)) |
| The convert script writes AVIF files and no longer copies the originals | nothing: the images you have keep working. Converting them again is optional ([step 6](#6-your-images)) |

The guide was followed step by step in an app on Angular 21.2 with version 21.0.1 of the gallery. It quotes the error messages of that run. It was followed a second time in an app that is based on NgModules and uses Zone.js.

## Before you start

- Your app is on Angular 21 and builds. Its changes are committed: `ng update` refuses to run in a repository with uncommitted changes.
- Version 22 needs browsers that know the `<dialog>` element: Chrome 37, Edge 79, Firefox 98, Safari 15.4.

## 1. Update Angular and the gallery in one go

```bash
npx ng update @angular/core@22 @angular/cli@22 angular2-image-gallery@22
```

Neither of the two can go first. Version 21 of the gallery only accepts Angular 21, and version 22 only Angular 22:

- `ng update @angular/core@22 @angular/cli@22` on its own stops with `Package "angular2-image-gallery" has an incompatible peer dependency to "@angular/common" (requires "~21.x.x", would install "22.3.4")`.
- `npm install angular2-image-gallery@22` in an app on Angular 21 stops with `ERESOLVE`: `peer @angular/common@"^22.0.0" from angular2-image-gallery`.

Other libraries of your app that only accept Angular 21 stop the command in the same way, with `Incompatible peer dependencies found`. Add each of them to the command, in its version for Angular 22, for example `@angular-slider/ngx-slider@22`.

If you would rather update Angular on its own: run `npm uninstall angular2-image-gallery`, commit, update Angular, and install the gallery again afterwards (`npm install angular2-image-gallery`).

The update of Angular changes files of your app that have nothing to do with the gallery. For those see the [update guide of Angular](https://angular.dev/update-guide?v=21.0-22.0).

## 2. Remove what the gallery no longer needs

The app does not build at this point. Angular 22 has no `HammerModule` any more:

```
TS2305: Module '"@angular/platform-browser"' has no exported member 'HammerModule'.
```

In your `app.config.ts`, remove `importProvidersFrom(HammerModule)` and its import. Remove `provideAnimations()` and its import as well, unless your app needs it for something else: it does if it imports from `@angular/animations`, has `[@...]` bindings in its templates or uses another library that asks for the provider.

```diff
- import { ApplicationConfig, importProvidersFrom } from '@angular/core'
- import { HammerModule } from '@angular/platform-browser'
- import { provideAnimations } from '@angular/platform-browser/animations'
+ import { ApplicationConfig } from '@angular/core'

  export const appConfig: ApplicationConfig = {
    providers: [
      ...,
-     provideAnimations(),
-     importProvidersFrom(HammerModule),
    ],
  }
```

In an app that is based on NgModules, these are `HammerModule` and `BrowserAnimationsModule` in the `imports` of your `AppModule`, or `provideAnimations()` in its `providers`. As long as `HammerModule` is there, the compiler also reports errors for what the module declares, such as `NG8001: 'router-outlet' is not a known element`. They disappear with it. If your app has an `import 'hammerjs'` somewhere, usually in `main.ts`, remove it too.

Then uninstall the two packages, again unless your app uses them itself:

```bash
npm uninstall hammerjs @angular/animations
```

If the build now stops with `Could not resolve "@angular/animations/browser"`, a `provideAnimations()` is left somewhere.

If the build stops with `TS5101: Option 'baseUrl' is deprecated`, or the same for another option, that is TypeScript 6, which comes with Angular 22, and an option in the `tsconfig.json` of an older app. It has nothing to do with the gallery: remove the option, or silence the error the way the message says.

`gm`, `app-root-path` and `onecolor` were dependencies of the old convert script. npm installed them on its own and removes them on its own, there is nothing to uninstall. GraphicsMagick itself can go from your machine, if nothing else uses it.

## 3. Fix what the compiler reports

Build the app. What it reports next depends on what your app uses.

### `ImageService`

```
TS2305: Module '"angular2-image-gallery"' has no exported member 'ImageService'.
```

The service is gone, the gallery keeps its state itself. The compiler reports more errors in the same file as long as this one is there, also misleading ones such as `NG2012: Component imports must be standalone components` for the component that imports yours. They disappear with it.

| Version 21 | Version 22 |
| --- | --- |
| `imageService.showImageViewerChanged$.subscribe((open) => ...)` | `<gallery (viewerChange)="...($event)">` |
| `imageService.updateSelectedImageIndex(2)` and `imageService.showImageViewer(true)` | set `viewerIndex` to `2` |
| `imageService.showImageViewer(false)` | set `viewerIndex` to `undefined`, or call `closeViewer()` of the gallery |
| `imageService.imageSelectedIndexUpdated$.subscribe((index) => ...)` | read the signal that you bound with `[(viewerIndex)]`, see below |
| `imageService.imagesUpdated$` | `allImages()` of the gallery, a signal |
| `imageService.updateImages(images)` | `<gallery [images]="images">` |

All of this is on `<gallery>`, also if the viewer is placed outside of it. An example that opens the viewer on the third image, closes it, and follows both:

```html
<gallery [(viewerIndex)]="image" (viewerChange)="onViewerChange($event)"></gallery>
```

```typescript
readonly image = signal<number | undefined>(undefined)

open() {
  this.image.set(2)
}

close() {
  this.image.set(undefined)
}

onViewerChange(open: boolean) {
  // image() is the index of the image the viewer was opened on, and undefined after it was closed
  console.log(open, this.image())
}
```

`imageSelectedIndexUpdated$` told the index of the image the viewer was opened on. The signal has it by the time `(viewerChange)` fires with `true`, as in the example. Other than the observable, the signal also follows the user from image to image, and it is `undefined` while the viewer is closed. `(viewerIndexChange)` is no replacement on its own: it fires for what the user does, not when your code sets `viewerIndex`.

See [Opening the viewer from your code](https://github.com/BenjaminBrandmeier/angular2-image-gallery#opening-the-viewer-from-your-code) in the README.

### A viewer that you placed yourself

```
NG8008: Required input 'gallery' from component ViewerComponent must be specified.
```

A `<viewer>` outside of the gallery has to be told which gallery it belongs to. Galleries no longer share one viewer. If the same component also used `ImageService`, the compiler reports this error only after that one is fixed.

```diff
- <gallery [includeViewer]="false"></gallery>
- <viewer></viewer>
+ <gallery #gallery [includeViewer]="false"></gallery>
+ <viewer [gallery]="gallery"></viewer>
```

## 4. Check what the compiler does not report

### Code that reads from the gallery

If your code gets hold of the component, with `@ViewChild(GalleryComponent)` or a template reference:

- **`gallery.images` is no longer the list of images.** It is the new input, a signal. `gallery.images.length` still compiles and is always 0. The images are in `gallery.allImages()`.
- A getter of your component that reads from the gallery, and that worked in version 21, can now show an outdated value, with `NG0100: ExpressionChangedAfterItHasBeenCheckedError` in the console in development. Read the signal in the template instead: `{{ gallery.allImages().length }}`.
- The inputs are signals and have the names they have in templates: `gallery.flexImageSize()` instead of `gallery.providedImageSize`, `gallery.flexBorderSize()` instead of `gallery.providedImageMargin`, `gallery.maxRowsPerPage()` instead of `gallery.rowsPerPage`.
- `viewerChange` is an `OutputEmitterRef` instead of an `EventEmitter`. It has `subscribe()`, but no `pipe()`.
- Everything else that was public on `GalleryComponent` and `ViewerComponent` without being meant for apps is gone, such as `openImageViewer()`, `navigate()`, `gallery`, `rowIndex`, and on the viewer `showViewer`, `currentIdx`, `closeViewer()`. What is left: the inputs and outputs, `allImages()` and `closeViewer()` on the gallery, the input `gallery` on the viewer.

`(viewerChange)` now fires with the next change detection, not inside of the click that opened the viewer. It also fires when your code opens or closes the viewer.

### CSS for inner elements

Rules of your app for elements inside of gallery and viewer no longer have the effect they had, and no error tells you. The markup is new:

| Version 21 | Version 22 |
| --- | --- |
| `<img class="thumbnail">` | `<button class="thumbnail">` with an `<img>` in it |
| space between the images by `margin-right` | `gap` of `.imagerow` |
| `.innerGalleryContainer` | gone |
| `<img class="pager left">`, `<img class="pager right">` | `<button class="pager left">`, `<button class="pager right">` with an `<svg>` in them |
| `.outerContainer`, the viewer | a `<dialog>` in the top layer. `z-index` has no effect on it |
| `.imageContainer .image`, a `<div>` with a background image | an `<img>` |
| `.arrow`, `.buttonContainer`, `.action` | `<button class="arrow previous">`, `<button class="arrow next">`, `<button class="close">` |

What worked in the app this guide was tested with:

| To style | Rule |
| --- | --- |
| the thumbnails, for example with rounded corners | `gallery .thumbnail` with `!important`, and `gallery .thumbnail img`. The button behind the image has the color of the image as its background, so both need the corners. |
| the background of the viewer | `viewer dialog` with `!important` |
| the image in the viewer | `viewer dialog img`. A border makes the image larger than the window. |

`!important` is needed where the library sets a property itself: its buttons reset everything an app says about buttons. The markup is not an API and can change again.

Rules of your app for all `button` elements do not reach the buttons of the gallery.

### What behaves differently

- **Back closes the viewer.** While it is open, the browser history has one more entry. Your app sees a `popstate` event when it closes, and the Angular Router a navigation that it skips (`NavigationSkipped`).
- The page behind the viewer no longer scrolls: not with the wheel, not with a finger, not with the arrow keys or the space bar. If your app stops the page from scrolling itself while the viewer is open, that is no longer needed.
- The viewer zooms the image itself. The pinch zoom of the browser is off inside of it, and `Ctrl` with the wheel zooms the image instead of the page.
- The focus moves into the viewer, and to the image shown last when it closes. The gallery turns to the page with that image and scrolls it into view.
- The arrows of the viewer are invisible on touch devices. They are still there for screen readers and the keyboard.
- Two galleries on one page have a viewer each. A click used to open both.
- The gallery follows every change of the width of its container, not only a resize of the window.
- A last row whose images are too wide for the gallery is scaled down to fit, like every other row. It used to stay as it was, with its last image cut off.
- On high-density displays the browser loads larger files for the thumbnails than before, so they are sharp.
- Thumbnails load earlier. Lazy loading is up to the browser now, and browsers load images long before they are scrolled into view. In a gallery of 38 photos that were converted with version 21, Chromium loaded all thumbnails as soon as the page had opened: 3.5 MB instead of 1.1 MB on a desktop, and 8.2 MB instead of 0.4 MB on a phone with a high-density display. With the same photos [converted again](#6-your-images) it was 0.8 MB and 1.7 MB.

## 5. Optional: import the components instead of the module

`Angular2ImageGalleryModule` still works, in standalone components and in NgModules. It is deprecated: import `GalleryComponent` instead, and `ViewerComponent` if you place the viewer yourself. Both can go into the `imports` of an NgModule as well.

```diff
- import { Angular2ImageGalleryModule } from 'angular2-image-gallery'
+ import { GalleryComponent } from 'angular2-image-gallery'

  @Component({
-   imports: [Angular2ImageGalleryModule],
+   imports: [GalleryComponent],
```

## 6. Your images

### Keep them

The images you converted with version 21 work as they are: `data.json`, all sizes and the originals in `raw`. There is nothing to do.

### Or convert them again

It is worth it. The new script writes much smaller files: the 42 photos of the demo went from 681 MB to 54 MB. 359 MB of that were the originals, which are no longer copied. This is what changes:

- **The command.** `npx angular2-image-gallery <path/to/your/images>` in the folder of your app. The old call, `node node_modules/angular2-image-gallery/convert.js <path/to/your/images>`, keeps working, also in the scripts of your `package.json`.
- **The folder.** The script finds the folder your app serves by itself. `--outputDir public/assets/img/gallery`, which the README of version 21 asked for, can go. It does no harm either.
- **The format.** The files are AVIF, whatever the format of your originals is. **A browser that cannot show AVIF shows no images at all**, there is no fallback: that is Safari before 16.4, all browsers on iOS 15 and older, Chrome before 85, Firefox before 93 and Edge before 121. Convert with `--format webp` if your visitors may use one of them, or with `--format jpeg` to stay with JPEG (the files then always end in `.jpg`). See [Formats and browsers](https://github.com/BenjaminBrandmeier/angular2-image-gallery#formats-and-browsers) in the README.
- **Your server.** It should send `.avif` files with the content type `image/avif`. Older configurations of nginx and Apache do not know the ending.
- **The originals.** They are no longer copied into `raw`, and the converted images contain no metadata. `--keep-originals` copies them as before, including their metadata.
- **The sizes.** `resolutions` in `data.json` has no `raw` any more, unless you convert with `--keep-originals`. Images are no longer enlarged either, so a small image has fewer than the six other sizes. Code of yours that reads `data.json` must not expect all of them.
- **The options.** An option the script does not know is an error now. Camera raw files, PSD, PDF, SVG and BMP are no longer read, they are skipped and listed. A file that cannot be converted makes the script end with exit code 1, after it has converted the others. `-c` no longer drops images, `-d` puts images without a date last.

**The old files stay where they are.** The script deletes nothing, so after the first run the old images lie next to the new ones, the copies of your originals in `raw` with their metadata among them. It tells you how many files in which folders are left over. The simplest way to avoid that is to delete the folder of the gallery before you convert:

```bash
rm -r public/assets/img/gallery
npx angular2-image-gallery <path/to/your/images>
```

The folder is `src/assets/img/gallery` if that is where your gallery is. Galleries with a name are folders inside of it and are deleted with it: convert each of them again, with `--gName=<name>`.

`data.json` is deleted with the folder. That costs nothing now. Later, when you have added [`alt` texts](https://github.com/BenjaminBrandmeier/angular2-image-gallery#describing-your-images) to it, keep the file: the script takes the texts from it.

## 7. Check the result

Build the app and open it. The gallery shows your images, a click opens the viewer, and the console of the browser has no errors.

`npm audit` no longer reports the gallery. Version 21 depended on `gm` with a vulnerable version of `cross-spawn`.
