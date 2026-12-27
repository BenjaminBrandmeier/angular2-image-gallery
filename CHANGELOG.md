# Changelog

## 22.0.1 (not released yet)

* Fix the gallery getting wider without end in a flex or grid container, for example next to a sidebar. Version 22.0.0 brought this in. The gallery also gets narrower with the window there now, which it did not in version 21 either
* The arrows that turn the pages of the gallery have the color of the text around the gallery, so they can be seen on dark pages. They used to be black
* Fix the hover and focus effect of the thumbnails being animated for users who prefer reduced motion (`prefers-reduced-motion`)
* Fix the gallery being cut off at the height of the element around it, if that element has a height of its own: a box that scrolls its content, or the page itself with `html, body { height: 100% }`. The images below that height could not be reached. A gallery that is higher than such an element now reaches beyond it, like any other content. To cut it off there, give the element `overflow: hidden`

## 22.0.0

Everything that changed since 21.0.1. The pre-releases below list the same changes in the order they were made. [MIGRATION.md](https://github.com/BenjaminBrandmeier/angular2-image-gallery/blob/master/MIGRATION.md) leads from version 21 to this one.

### Gallery and viewer

* Angular 22 support, for zoneless apps and apps with Zone.js, tested with server-side rendering
* `GalleryComponent` and `ViewerComponent` are standalone, `Angular2ImageGalleryModule` is deprecated
* New input `[images]` to pass the images directly, exported type `ImageMetadata` (#126)
* `[(viewerIndex)]` opens the viewer on an image, moves it and closes it, also right from the start (#26)
* The viewer is a modal dialog: it keeps the focus, returns it to the image shown last, and Escape and the Back button close it (#7)
* Zoom in the viewer: pinch, double tap, double click, Ctrl and the mouse wheel, or the keys `+`, `-` and `0`. A zoomed image is moved with one finger or the mouse (#75)
* Swiping is native scrolling and needs no HammerJS, the images can be dragged with the mouse
* Sharp images on high-density displays (`srcset`) in gallery and viewer, the viewer loads only the image shown and its neighbours
* Native lazy loading, also in scroll containers. Images that are in sight from the start are loaded right away
* Thumbnails and arrows are buttons with accessible names, optional `alt` text for every image
* The gallery follows the width of its container
* Several galleries on one page work independently
* The page behind the viewer no longer scrolls
* Buttons of gallery and viewer are not affected by `button` styles of the app
* Fix the viewer loading a larger resolution after the image size was changed
* Fix the last row of the gallery being cut off if its images were too wide for the gallery. Such a row is scaled down to fit now

### Convert script

* It no longer needs GraphicsMagick: `npx angular2-image-gallery <path/to/your/images>`
* Images are converted to AVIF, `--format` and `--quality` change that
* Images are no longer enlarged (#4)
* Original files are only copied with `--keep-originals`, converted images carry no metadata
* The script finds the folder the app serves (`public/` or `src/assets/`), skips files it cannot read and lists them, and no longer waits between its steps
* `alt` texts in `data.json` survive a new conversion
* Fix `-c` dropping images, fix double slashes with `--remoteBaseUrl`

### Dependencies

* The only peer dependencies left are `@angular/common` and `@angular/core`. `@angular/animations`, `hammerjs`, `gm`, `app-root-path` and `onecolor` are no longer needed, `sharp` comes with the package

### Package

* The package contains the licence file

### Breaking

* Angular 22 is required
* A viewer placed outside of the gallery needs `[gallery]`, `ImageService` is removed
* Custom CSS for the inner elements of gallery and viewer no longer applies
* The public members of `ViewerComponent` are gone. The inputs of `GalleryComponent` are signals, and its `images` is the new input instead of the list of images, which is `allImages()`
* The pinch zoom of the browser is off in the viewer, the viewer zooms the image itself
* The viewer needs a browser that knows the `<dialog>` element. Images that were converted to AVIF need a browser that shows AVIF, there is no fallback
* The convert script treats unknown options as an error and no longer reads camera raw files, PSD and PDF

## 22.0.0-next.2

* The convert script no longer needs GraphicsMagick: `npx angular2-image-gallery <path/to/your/images>`
* Images are converted to AVIF, `--format` and `--quality` change that
* Images are no longer enlarged (#4)
* Original files are only copied with `--keep-originals`, converted images carry no metadata
* The script finds the folder the app serves (`public/` or `src/assets/`), skips files it cannot read and lists them, and no longer waits between its steps
* `alt` texts in `data.json` survive a new conversion
* Fix `-c` dropping images, fix double slashes with `--remoteBaseUrl`
* Images that are in sight from the start are loaded right away, Angular no longer warns about them in development (`NG0913`)
* Fix a warning in the console (`NG0953`) when the viewer was closed, or its gallery removed, while it moved on to another image
* Fix the last row of the gallery being cut off if its images were too wide for the gallery. Such a row is scaled down to fit now
* Tested with server-side rendering
* The only peer dependencies left are `@angular/common` and `@angular/core`
* New README, [MIGRATION.md](https://github.com/BenjaminBrandmeier/angular2-image-gallery/blob/master/MIGRATION.md) for the way from version 21
* Breaking: the convert script treats unknown options as an error, camera raw files, PSD and PDF are no longer read, `gm`, `app-root-path` and `onecolor` are no longer peer dependencies

## 22.0.0-next.1

* `GalleryComponent` and `ViewerComponent` are standalone, `Angular2ImageGalleryModule` is deprecated
* New input `[images]` to pass the metadata directly, exported type `ImageMetadata`
* `[(viewerIndex)]` opens the viewer on an image, moves it and closes it, also right from the start (#26)
* The viewer is a modal dialog: it keeps the focus, returns it to the image shown last, and Escape and the Back button close it
* Swiping is native scrolling, the images can be dragged with the mouse
* Zoom in the viewer: pinch, double tap, double click, Ctrl and the mouse wheel, or the keys `+`, `-` and `0`. A zoomed image is moved with one finger or the mouse
* Thumbnails and arrows are buttons with accessible names, optional `alt` in the metadata
* Sharp images on high-density displays (`srcset`) in gallery and viewer, native lazy loading, the viewer loads only the image shown and its neighbours
* The gallery follows the width of its container
* Several galleries on one page work independently
* The page behind the viewer no longer scrolls
* Buttons of gallery and viewer are not affected by `button` styles of the app
* No more dependency on `@angular/animations`, `provideAnimations()` can be removed
* Fix the viewer loading a larger resolution after the image size was changed
* Breaking: a viewer placed outside of the gallery needs `[gallery]`, `ImageService` is removed
* Breaking: custom CSS for the inner elements of gallery and viewer no longer applies, the public members of `ViewerComponent` are gone
* Breaking: the pinch zoom of the browser is off in the viewer, the viewer zooms the image itself

## 22.0.0-next.0

* Angular 22 support
* Swipe works without HammerJS, remove `hammerjs` and `HammerModule` from your app
* Vertical scrolling and pinch zoom are left to the browser while the viewer is open
* Fix the image staying shifted after dragging it without swiping
* Widen the peer dependency `gm` to `^1.23.1`. `gm` 1.25 no longer depends on the `cross-spawn` version that `npm audit` reports, existing apps get it with `npm update gm`

## 21.0.1

* Fix images not showing up until the first scroll and the viewer lagging behind in zoneless apps
* Fix `<gallery>` staying empty without any parameters
* Fix `data.json` being loaded again whenever a parameter changes
* Fix arrow keys, Home, End and Escape being blocked on the whole page while the viewer is closed
* Fix convert script failing because of missing dependencies
* Declare `@angular/animations`, `@angular/platform-browser` and `rxjs` as peer dependencies
* Document the required providers and the `public/` folder

## 21.0.0

* Angular 21 support

## 20.0.0

* Angular 20 support

## 19.0.0

* Angular 19 support

## 18.0.0

* Angular 18 support

## 17.0.0

* Angular 17 support

## 16.0.0

* Angular 16 support

## 15.2.0

* Adding optional parameter **[lazyLoadGalleryImages]** to turn off lazy loading when set to false and instead load all gallery images at once.

## 15.1.0

* Adding optional parameter [includeViewer] to support use cases where viewer is placed outside the gallery component manually

## 15.0.0

* Angular 15 support
* Performance improvements

## 14.1.0

* Refactor convert script entirely
* Provide smoother output for image conversion process

## 14.0.0

* Angular 14 support
