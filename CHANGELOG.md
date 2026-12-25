# Changelog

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
