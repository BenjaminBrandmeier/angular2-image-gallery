# Angular 2 Image Gallery

[![npm version](https://img.shields.io/npm/v/angular2-image-gallery?style=for-the-badge)](https://img.shields.io/npm/v/angular2-image-gallery?style=for-the-badge)
[![npm downloads](https://img.shields.io/npm/dm/angular2-image-gallery?style=for-the-badge)](https://www.npmjs.com/package/angular2-image-gallery)

----> **compatible with Angular 22 (and older versions)** <----

> This README describes the upcoming version 22 for Angular 22. Until its release it is available as a pre-release, `angular2-image-gallery@next`.
> For Angular 21 use version 21.0.1 and [its README](https://github.com/BenjaminBrandmeier/angular2-image-gallery/blob/21.0.1/README.md).

Responsive image gallery designed for high resolution images.

The project consists of a gallery (+ viewer) and a script for image preparation.

## Demo

[https://oidamo.de/blog/gallery-demo](https://oidamo.de/blog/gallery-demo)

### Fundamentals

Before Using the gallery, you have to process all of your images with the **convert** script.

The processed images will be stored to your applications assets.

The viewer takes care of an optimal image quality being served based on the users screen resolution.

### Installation

#### 1. Install graphicsmagick

Follow the instructions: [http://www.graphicsmagick.org/README.html#installation](http://www.graphicsmagick.org/README.html#installation)

#### 2. Install dependencies

```bash
npm install angular2-image-gallery@next @angular/animations@22 --save
```

If npm fails with `ERESOLVE`, your app uses an older Angular 22 release. Install `@angular/animations` in exactly the version of your `@angular/core` first, then run the command again without it:

```bash
npm install @angular/animations@<version of your @angular/core> --save
```

#### 3. Add the provider and import the gallery

Add `provideAnimations()` to the providers in your `app.config.ts`. The viewer needs it to show images.

```typescript
import { provideAnimations } from '@angular/platform-browser/animations'

providers: [
  ...,
  provideAnimations(),
],
```

Import the gallery in your component.

```typescript
import { GalleryComponent } from 'angular2-image-gallery'

imports: [
  ...,
  GalleryComponent,
],
```

If your app is based on NgModules, add `GalleryComponent` and `BrowserAnimationsModule` to the imports of your `AppModule` instead.

`Angular2ImageGalleryModule` still works, but it is deprecated.

#### 4. Run convert script

```bash
node node_modules/angular2-image-gallery/convert.js <path/to/your/images> --outputDir public/assets/img/gallery
```

New Angular apps only serve files from `public/`. If your app serves `src/assets/` instead (see `assets` in your `angular.json`), leave out `--outputDir`.

Add a flag to define the order of the images inside the gallery

`-n` sort by file name (default)

`-d` sort chronologically by the original creation time

`-c` sort by primary image color

Additional optional parameter to support multiple galleries. Add it if you want to put your images into a separate gallery.

`--gName=yourGalleryName`

`--outputDir` is used as it is, so it has to include the name of the gallery:

```bash
node node_modules/angular2-image-gallery/convert.js <path/to/your/images> --gName=yourGalleryName --outputDir public/assets/img/gallery/yourGalleryName
```

#### 5. Embed gallery in your template

```html
<gallery></gallery>
```

With all parameters:

```html
<gallery
    [flexBorderSize]="3"
    [flexImageSize]="7"
    [galleryName]="'yourGalleryName'"
    [maxRowsPerPage]="100"
    (viewerChange)="yourNotificationFunction($event)"
    [includeViewer]="true"
    [lazyLoadGalleryImages]="true"
></gallery>
```

All parameters are optional.

* **[flexBorderSize]** used to define the border thickness between the images within the gallery.
* **[flexImageSize]** used to define the size of the images with the gallery (not the viewer).
* **[galleryName]** used when having multiple galleries.
* **[maxRowsPerPage]** maximum rows per gallery, this will add navigation arrows once the threshold is reached.
* **[viewerChange]** event fires once the viewer component gets opened or closed.
* **[includeViewer]** provides an option to manually place the viewer outside the default DOM structure. Defaults to true. See [Placing the viewer yourself](#placing-the-viewer-yourself).
* **[lazyLoadGalleryImages]** allows to disable lazy loading of gallery images. All images will be loaded at once when set to false. Defaults to true.

The images in the gallery are buttons. Screen readers announce them as "Image 3 of 42", or with the `alt` text of the image if its metadata has one.

## Different use cases
### Placing the viewer yourself

Switch off the viewer of the gallery, import `ViewerComponent` next to `GalleryComponent` and tell the viewer which gallery it belongs to:

```html
<gallery #gallery [includeViewer]="false"></gallery>
<viewer [gallery]="gallery"></viewer>
```

### Passing the images to the gallery

With `[images]` the gallery shows the images you pass and does not load a metadata file.

```html
<gallery [images]="images"></gallery>
```

```typescript
import { GalleryComponent, ImageMetadata } from 'angular2-image-gallery'

images: ImageMetadata[] = [
  {
    name: 'image001.jpg',
    date: '2015:07:02 19:52:01',
    alt: 'A fox cub in the grass',
    dominantColor: '#7e8659',
    resolutions: {
      preview_xxs: { path: 'https://example.com/preview_xxs/image001.jpg', width: 500, height: 375 },
      preview_xs: { path: 'https://example.com/preview_xs/image001.jpg', width: 1024, height: 768 },
      ...
    },
  },
  ...
]
```

The format is the one of the metadata file, see [here](https://github.com/BenjaminBrandmeier/angular2-image-gallery/blob/master/docs/ownJSON.md). `alt` and `dominantColor` are optional.

Images that arrive later can be passed with the `async` pipe. As long as the value is `null`, the gallery stays empty and loads nothing:

```html
<gallery [images]="images$ | async"></gallery>
```

### Fetching images from an external data source

Fetching your images from an external data source: [CLICK HERE](https://github.com/BenjaminBrandmeier/angular2-image-gallery/blob/master/docs/externalDataSource.md)

### I don't want to use the convert script and provide my own metadata JSON

This is possible, but not the intent of this project. Please [CLICK HERE](https://github.com/BenjaminBrandmeier/angular2-image-gallery/blob/master/docs/ownJSON.md)

## Troubleshooting

If the conversion process fails, make sure you have enough swap space provided.

If you experience any other issues, please raise an issue on GitHub.

## Changelog

### 22.0.0-next.0

* Angular 22 support
* Swipe works without HammerJS, remove `hammerjs` and `HammerModule` from your app
* Vertical scrolling and pinch zoom are left to the browser while the viewer is open
* Fix the image staying shifted after dragging it without swiping
* Widen the peer dependency `gm` to `^1.23.1`. `gm` 1.25 no longer depends on the `cross-spawn` version that `npm audit` reports, existing apps get it with `npm update gm`

### 21.0.1

* Fix images not showing up until the first scroll and the viewer lagging behind in zoneless apps
* Fix `<gallery>` staying empty without any parameters
* Fix `data.json` being loaded again whenever a parameter changes
* Fix arrow keys, Home, End and Escape being blocked on the whole page while the viewer is closed
* Fix convert script failing because of missing dependencies
* Declare `@angular/animations`, `@angular/platform-browser` and `rxjs` as peer dependencies
* Document the required providers and the `public/` folder

### 21.0.0

* Angular 21 support

### 20.0.0

* Angular 20 support

### 19.0.0

* Angular 19 support

### 18.0.0

* Angular 18 support

### 17.0.0

* Angular 17 support

### 16.0.0

* Angular 16 support

### 15.2.0

* Adding optional parameter **[lazyLoadGalleryImages]** to turn off lazy loading when set to false and instead load all gallery images at once.

### 15.1.0

* Adding optional parameter [includeViewer] to support use cases where viewer is placed outside the gallery component manually

### 15.0.0

* Angular 15 support
* Performance improvements

### 14.1.0

* Refactor convert script entirely
* Provide smoother output for image conversion process

### 14.0.0

* Angular 14 support
