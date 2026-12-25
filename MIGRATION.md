# Migrating from version 21 to version 22

Version 22 is for Angular 22. Gallery and viewer were rewritten for it, and the convert script no longer needs GraphicsMagick. The selector `<gallery>`, the names of all inputs, `(viewerChange)` and the format of `data.json` are the same as before, so most apps get by with the steps 1 to 3.

| What changes | What you have to do |
| --- | --- |
| Angular 22 has no `HammerModule` any more, the gallery swipes without HammerJS | remove `HammerModule` and `hammerjs` ([step 2](#2-remove-what-the-gallery-no-longer-needs)) |
| The gallery no longer needs `@angular/animations` | remove `provideAnimations()` and the package if your app does not use them itself ([step 2](#2-remove-what-the-gallery-no-longer-needs)) |
| A viewer that you placed yourself has to know its gallery | one attribute, only with `[includeViewer]="false"` ([step 3](#3-fix-what-the-compiler-reports)) |
| `ImageService` is gone | only if your code used it ([step 3](#3-fix-what-the-compiler-reports)) |
| The markup of gallery and viewer is new | check your CSS, if it styles their inner elements ([step 4](#4-check-what-the-compiler-does-not-report)) |
| The convert script writes AVIF files and no longer copies the originals | nothing: the images you have keep working. Converting them again is optional ([step 6](#6-your-images)) |

The guide was followed step by step in an app on Angular 21.2 with version 21.0.1 of the gallery. It quotes the error messages of that run.

## Before you start

- Your app is on Angular 21 and builds. Its changes are committed: `ng update` refuses to run in a repository with uncommitted changes.
- Version 22 needs browsers that know the `<dialog>` element: Chrome 37, Edge 79, Firefox 98, Safari 15.4.

## 1. Update Angular and the gallery in one go

```bash
npx ng update @angular/core@22 @angular/cli@22 angular2-image-gallery@next
```

Version 22 is a pre-release until 22.0.0 is out, that is why the command says `@next`.

Neither of the two can go first. Version 21 of the gallery only accepts Angular 21, and version 22 only Angular 22:

- `ng update @angular/core@22 @angular/cli@22` on its own stops with `Package "angular2-image-gallery" has an incompatible peer dependency to "@angular/common" (requires "~21.x.x", would install "22.3.4")`.
- `npm install angular2-image-gallery@next` in an app on Angular 21 stops with `ERESOLVE`: `peer @angular/common@"^22.0.0" from angular2-image-gallery`.

If you would rather update Angular on its own: run `npm uninstall angular2-image-gallery`, commit, update Angular, and install the gallery again afterwards.

The update of Angular changes files of your app that have nothing to do with the gallery. For those see the [update guide of Angular](https://angular.dev/update-guide?v=21.0-22.0).

## 2. Remove what the gallery no longer needs

The app does not build at this point. Angular 22 has no `HammerModule` any more:

```
TS2305: Module '"@angular/platform-browser"' has no exported member 'HammerModule'.
```

In your `app.config.ts`, remove `importProvidersFrom(HammerModule)` and its import. Remove `provideAnimations()` and its import as well, unless your app has animations of its own that need it:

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

In an app that is based on NgModules, these are `HammerModule` and `BrowserAnimationsModule` in the `imports` of your `AppModule`.

Then uninstall the two packages, again unless your app uses them itself:

```bash
npm uninstall hammerjs @angular/animations
```

If the build now stops with `Could not resolve "@angular/animations/browser"`, a `provideAnimations()` is left somewhere.

`gm`, `app-root-path` and `onecolor` were dependencies of the old convert script. npm installed them on its own and removes them on its own, there is nothing to uninstall. GraphicsMagick itself can go from your machine, if nothing else uses it.

## 3. Fix what the compiler reports

Build the app. What it reports next depends on what your app uses.

### A viewer that you placed yourself

```
NG8008: Required input 'gallery' from component ViewerComponent must be specified.
```

A `<viewer>` outside of the gallery has to be told which gallery it belongs to. Galleries no longer share one viewer.

```diff
- <gallery [includeViewer]="false"></gallery>
- <viewer></viewer>
+ <gallery #gallery [includeViewer]="false"></gallery>
+ <viewer [gallery]="gallery"></viewer>
```

### `ImageService`

```
TS2305: Module '"angular2-image-gallery"' has no exported member 'ImageService'.
```

The service is gone, the gallery keeps its state itself. The compiler reports more errors in the same file as long as this one is there, also misleading ones such as `NG2012: Component imports must be standalone components` for the component that imports yours. They disappear with it.

| Version 21 | Version 22 |
| --- | --- |
| `imageService.showImageViewerChanged$.subscribe((open) => ...)` | `<gallery (viewerChange)="...($event)">` |
| `imageService.imageSelectedIndexUpdated$.subscribe((index) => ...)` | `<gallery (viewerIndexChange)="...($event)">`, or `[(viewerIndex)]` with a signal |
| `imageService.updateSelectedImageIndex(2)` and `imageService.showImageViewer(true)` | set `viewerIndex` to `2` |
| `imageService.showImageViewer(false)` | set `viewerIndex` to `undefined`, or call `closeViewer()` of the gallery |
| `imageService.imagesUpdated$` | `allImages()` of the gallery, a signal |
| `imageService.updateImages(images)` | `<gallery [images]="images">` |

An example that opens the viewer on the third image, closes it, and follows both:

```html
<gallery [(viewerIndex)]="image" (viewerChange)="viewerOpen.set($event)"></gallery>
```

```typescript
readonly image = signal<number | undefined>(undefined)
readonly viewerOpen = signal(false)

open() {
  this.image.set(2)
}

close() {
  this.image.set(undefined)
}
```

See [Opening the viewer from your code](https://github.com/BenjaminBrandmeier/angular2-image-gallery#opening-the-viewer-from-your-code) in the README.

## 4. Check what the compiler does not report

### Code that reads from the gallery

If your code gets hold of the component, with `@ViewChild(GalleryComponent)` or a template reference:

- **`gallery.images` is no longer the list of images.** It is the new input, a signal. `gallery.images.length` still compiles and is always 0. The images are in `gallery.allImages()`.
- A getter of your component that reads from the gallery, and that worked in version 21, can now cause `NG0100: ExpressionChangedAfterItHasBeenCheckedError` in development. Read the signal in the template instead: `{{ gallery.allImages().length }}`.
- The inputs are signals and have the names they have in templates: `gallery.flexImageSize()` instead of `gallery.providedImageSize`, `gallery.flexBorderSize()` instead of `gallery.providedImageMargin`, `gallery.maxRowsPerPage()` instead of `gallery.rowsPerPage`.
- `viewerChange` is an `OutputEmitterRef` instead of an `EventEmitter`. It has `subscribe()`, but no `pipe()`.
- Everything else that was public on `GalleryComponent` and `ViewerComponent` without being meant for apps is gone, such as `openImageViewer()`, `navigate()`, `gallery`, `rowIndex`, and on the viewer `showViewer`, `currentIdx`, `closeViewer()`. What is left: the inputs and outputs, `allImages()` and `closeViewer()` on the gallery, the input `gallery` on the viewer.

`(viewerChange)` now fires with the next change detection, not inside of the click that opened the viewer. It also fires when your code opens or closes the viewer.

### CSS for inner elements

Rules of your app for elements inside of gallery and viewer no longer match, and no error tells you. The markup is new:

| Version 21 | Version 22 |
| --- | --- |
| `<img class="thumbnail">` | `<button class="thumbnail">` with an `<img>` in it |
| space between the images by `margin-right` | `gap` of `.imagerow` |
| `.innerGalleryContainer` | gone |
| `<img class="pager left">`, `<img class="pager right">` | `<button class="pager left">`, `<button class="pager right">` with an `<svg>` in them |
| `.outerContainer`, the viewer | a `<dialog>` in the top layer. `z-index` has no effect on it |
| `.imageContainer .image`, a `<div>` with a background image | an `<img>` |
| `.arrow`, `.buttonContainer`, `.action` | `<button class="arrow previous">`, `<button class="arrow next">`, `<button class="close">` |

These selectors worked in the app this guide was tested with: `gallery .thumbnail img` for the thumbnails, `viewer dialog img` for the image in the viewer, and `viewer dialog` for its background, which needs `!important`. The markup is not an API and can change again.

Rules of your app for all `button` elements do not reach the buttons of the gallery.

### What behaves differently

- **Back closes the viewer.** While it is open, the browser history has one more entry. Your app sees a `popstate` event when it closes, and the Angular Router a navigation that it skips (`NavigationSkipped`).
- The page behind the viewer no longer scrolls: not with the wheel, not with a finger, not with the arrow keys or the space bar. If your app stops the page from scrolling itself while the viewer is open, that is no longer needed.
- The viewer zooms the image itself. The pinch zoom of the browser is off inside of it, and `Ctrl` with the wheel zooms the image instead of the page.
- The focus moves into the viewer, and to the image shown last when it closes. The gallery turns to the page with that image and scrolls it into view.
- The arrows of the viewer are invisible on touch devices. They are still there for screen readers and the keyboard.
- Two galleries on one page have a viewer each. A click used to open both.
- The gallery follows every change of the width of its container, not only a resize of the window.
- On high-density displays the browser loads larger files for the thumbnails than before, so they are sharp.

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

The images you converted with version 21 work as they are: `data.json`, all seven sizes and the originals in `raw`. There is nothing to do.

### Or convert them again

It is worth it. The new script writes much smaller files: the 42 photos of the demo went from 681 MB to 54 MB. 359 MB of that were the originals, which are no longer copied. This is what changes:

- **The command.** `npx angular2-image-gallery <path/to/your/images>` in the folder of your app. The old call, `node node_modules/angular2-image-gallery/convert.js <path/to/your/images>`, keeps working, also in the scripts of your `package.json`.
- **The folder.** The script finds the folder your app serves by itself. `--outputDir public/assets/img/gallery`, which the README of version 21 asked for, can go. It does no harm either.
- **The format.** The files are AVIF, whatever the format of your originals is. **A browser that cannot show AVIF shows no images at all**, there is no fallback: that is Safari before 16.4, all browsers on iOS 15 and older, Chrome before 85, Firefox before 93 and Edge before 121. Convert with `--format webp` if your visitors may use one of them, or with `--format jpeg` to stay with JPEG (the files then always end in `.jpg`). See [Formats and browsers](https://github.com/BenjaminBrandmeier/angular2-image-gallery#formats-and-browsers) in the README.
- **Your server.** It has to send `.avif` files with the content type `image/avif`. Older configurations of nginx and Apache do not know the ending.
- **The originals.** They are no longer copied into `raw`, and the converted images contain no metadata. `--keep-originals` copies them as before, including their metadata.
- **The sizes.** Images are no longer enlarged. A small image has fewer entries in `resolutions` than seven. Code of yours that reads `data.json` must not expect all of them.
- **The options.** An option the script does not know is an error now. Camera raw files, PSD, PDF, SVG and BMP are no longer read, they are skipped and listed. A file that cannot be converted makes the script end with exit code 1, after it has converted the others. `-c` no longer drops images, `-d` puts images without a date last.

**The old files stay where they are.** The script deletes nothing, so after the first run the old images lie next to the new ones, the copies of your originals in `raw` with their metadata among them. It tells you how many files in which folders are left over. The simplest way to avoid that is to delete the folder of the gallery before you convert:

```bash
rm -r public/assets/img/gallery
npx angular2-image-gallery <path/to/your/images>
```

The folder is `src/assets/img/gallery` if that is where your gallery is. Galleries with a name are folders inside of it and are deleted with it: convert each of them again, with its `--gName`.

## 7. Check the result

Build the app and open it. The gallery shows your images, a click opens the viewer, and the console of the browser has no errors.

`npm audit` no longer reports the gallery. Version 21 depended on `gm` with a vulnerable version of `cross-spawn`.
