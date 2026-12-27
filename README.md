# angular2-image-gallery

[![npm version](https://img.shields.io/npm/v/angular2-image-gallery)](https://www.npmjs.com/package/angular2-image-gallery)
[![CI](https://github.com/BenjaminBrandmeier/angular2-image-gallery/actions/workflows/ci.yml/badge.svg)](https://github.com/BenjaminBrandmeier/angular2-image-gallery/actions/workflows/ci.yml)
[![license](https://img.shields.io/npm/l/angular2-image-gallery)](https://github.com/BenjaminBrandmeier/angular2-image-gallery/blob/master/LICENCE)

A responsive image gallery for Angular. It arranges your photos in rows that fill the page, opens them in a full-screen viewer with swipe, zoom and keyboard control, and comes with a command that converts the photos into the sizes a browser needs.

[![A gallery of 14 photos, arranged in three rows that fill the width of the page](https://raw.githubusercontent.com/BenjaminBrandmeier/angular2-image-gallery/master/docs/images/gallery.jpg)](https://oidamo.de/blog/gallery-demo)

**[Live demo](https://oidamo.de/blog/gallery-demo)**

- **Gallery:** your images in rows that fill the width of their container, whatever their formats. Images load lazily, long galleries are split into pages.
- **Viewer:** a modal dialog. Swipe, drag or use the arrow keys to move on, pinch or double tap to zoom in. Escape and the Back button close it.
- **The right file for every screen:** every image exists in up to six sizes and the browser picks the one that fits, sharp on high-density displays and small on phones.
- **Accessible:** images and controls are buttons with names, images can have `alt` texts, the viewer keeps the focus and returns it, animations respect `prefers-reduced-motion`.
- **Little to set up:** standalone components built on signals, for zoneless apps and apps with Zone.js, with or without server-side rendering. Nothing but Angular ends up in your bundle.

## Quick start

In an app on Angular 22:

```bash
npm install angular2-image-gallery
npx angular2-image-gallery <path/to/your/images>
```

The first command installs the package. The second command converts the images of a folder and writes them to `public/assets/img/gallery` in your app.

Then put `<gallery />` into the template of a component and add `GalleryComponent` to its imports. In a new app that can be the root component, `src/app/app.ts`:

```typescript
import { Component } from '@angular/core'
import { GalleryComponent } from 'angular2-image-gallery'

@Component({
  selector: 'app-root',
  imports: [GalleryComponent],
  template: `<gallery />`,
})
export class App {}
```

That is all. In an app that is based on NgModules, add `GalleryComponent` to the `imports` of your module instead.

## Versions

| Your app | Use |
| --- | --- |
| Angular 22 | version 22, this README. Coming from version 21? See the [migration guide](https://github.com/BenjaminBrandmeier/angular2-image-gallery/blob/master/MIGRATION.md). |
| Angular 21 | version 21.0.1 and [its README](https://github.com/BenjaminBrandmeier/angular2-image-gallery/blob/21.0.1/README.md) |
| Angular 14 to 20 | the version with the same number |

## The gallery

```html
<gallery
  [flexBorderSize]="3"
  [flexImageSize]="7"
  [galleryName]="'yourGalleryName'"
  [maxRowsPerPage]="100"
  [lazyLoadGalleryImages]="true"
  [includeViewer]="true"
  [(viewerIndex)]="yourImageIndex"
  (viewerChange)="yourNotificationFunction($event)" />
```

All inputs are optional.

| Input | Type | Default | What it does |
| --- | --- | --- | --- |
| `flexBorderSize` | `number` | `3` | Space between the images: this many px in a gallery that is 1920 px wide, less in a narrower one, at least 1 px. |
| `flexImageSize` | `number` | `7` | Size of the images. The rows aim at a height of 100 px plus `flexImageSize` / 80 of the width of the gallery, which is 268 px at 1920 px with the default. |
| `maxRowsPerPage` | `number` | `200` | A gallery with more rows gets pages, and arrows to turn them. |
| `lazyLoadGalleryImages` | `boolean` | `true` | Loads an image when it comes near the visible part of the page. With `false` all images are loaded at once. The images that are in sight from the start are loaded right away in both cases. |
| `galleryName` | `string` | | Shows the gallery that was converted with this name (`--gName`), for apps with [several galleries](#several-galleries). |
| `metadataUri` | `string` | | Loads the list of images from this URL instead of `assets/img/gallery/data.json`. See [Images on another server](#images-on-another-server). |
| `images` | `ImageMetadata[] \| null` | | The images to show. The gallery then loads no list at all. See [Passing the images to the gallery](#passing-the-images-to-the-gallery). |
| `includeViewer` | `boolean` | `true` | `false` leaves out the viewer, to [place it yourself](#placing-the-viewer-yourself) or to show something of your own: `viewerIndex` and the outputs work without a viewer. |
| `viewerIndex` | `number \| undefined` | `undefined` | Index of the image the viewer shows, `undefined` while it is closed. Bind it both ways to [open the viewer from your code](#opening-the-viewer-from-your-code). |

| Output | Value | When |
| --- | --- | --- |
| `viewerChange` | `boolean` | The viewer was opened (`true`) or closed (`false`). |
| `viewerIndexChange` | `number \| undefined` | The user opened the viewer, moved on to another image or closed it. This is the other half of `[(viewerIndex)]`. |

A reference to the gallery (`#gallery` in a template or `viewChild(GalleryComponent)`) also offers `allImages()`, a signal with the images the gallery shows, and `closeViewer()`.

The images in the gallery are buttons. Screen readers announce them as "Image 3 of 42", or with the [`alt` text](#describing-your-images) of the image.

## The viewer

A click on an image opens the viewer, a dialog above the page.

| | Touch | Mouse | Keyboard |
| --- | --- | --- | --- |
| Next and previous image | swipe | drag, or the arrows at the sides | `←` `→`, `Home`, `End` |
| Zoom in and out | pinch, double tap | double click, `Ctrl` and wheel | `+`, `-`, `0` |
| Move a zoomed image | one finger | drag, wheel | |
| Close | the button in the corner, Back | the button in the corner, Back | `Escape` |

Pulling a zoomed image beyond its left or right edge leads to the next image. The viewer loads the image it shows and its two neighbours, in the size that fits the screen and the zoom.

As long as the viewer is open, it has an entry of its own in the browser history. That is what makes Back close it instead of leaving the page.

## Converting your images

```bash
npx angular2-image-gallery <path/to/your/images> [options]
```

Run the command in the folder of your app, and again whenever your images change. It needs nothing but the package: no other program has to be installed.

It writes every image in up to six sizes, 375, 768, 1080, 1600, 2160 and 2880 px high, into the folders `preview_xxs` to `preview_xl`, and a file `data.json` that lists them. They go to `public/assets/img/gallery`, or to `src/assets/img/gallery` if that is the folder your app serves (see `assets` in your `angular.json`). The command tells you where it put them.

| Option | What it does |
| --- | --- |
| `-n` | Sorts the images by file name. This is the default. |
| `-d` | Sorts the images by the date they were taken. Images without a date come last. |
| `-c` | Sorts the images by color (experimental). |
| `--gName <name>` | Name of the gallery, for apps with [several galleries](#several-galleries). |
| `--format <format>` | Format of the converted images: `avif` (default), `webp` or `jpeg`. See [Formats and browsers](#formats-and-browsers). |
| `--quality <1-100>` | Higher means better images and larger files. The default depends on the format: 60 for AVIF, 80 for WebP, 85 for JPEG. |
| `--keep-originals` | Also copies your original files, into a folder `raw`. The viewer loads them when someone zooms in far enough. |
| `--outputDir <path>` | Writes to this folder instead. It is used as it is, the name of a gallery is not added to it. The paths in `data.json` still begin with `assets/img/gallery`, unless `--remoteBaseUrl` says otherwise. |
| `--remoteBaseUrl <url>` | URL the browser loads the images from, if your app does not serve them as `assets/img/gallery`. The name of a gallery is not added to it. See [Images on another server](#images-on-another-server). |
| `-h`, `--help` | Shows all options. |

```bash
npx angular2-image-gallery <path/to/your/images> -d --format webp --quality 75
```

What the command does with your images:

- It reads the JPEG, PNG, WebP, AVIF, TIFF and GIF files of the folder, not those of folders inside of it. Other files, such as camera raw files or HEIC images, are skipped and listed at the end.
- It never enlarges an image. An image that is smaller than a size is stored in its own size instead, and the larger sizes are left out.
- It writes no metadata into the converted images, so nobody finds out from them where a photo was taken. `data.json` has the name of every original file and the date it was taken. If the camera noted that an image is rotated, it is turned upright.
- With `--keep-originals` the copies in `raw` stay as they are, **including their metadata**. Photos from phones usually contain the place where they were taken. TIFF files are not copied, browsers cannot show them.
- It deletes nothing. When you convert again with other options, the files of the earlier conversion stay in the folder. The command lists the folders with files that are no longer needed, deleting them is up to you.
- It uses the names of your files in the URLs of the images as they are. Avoid `#`, `?` and `%` in them.

Apps that called the script as `node node_modules/angular2-image-gallery/convert.js <path/to/your/images>` can keep doing so.

### Formats and browsers

The default format is AVIF, because its files are the smallest. A conversion of 42 photos of up to 36 megapixels on a machine with 16 cores:

| Format and quality | Size of all files | Time | Memory |
| --- | --- | --- | --- |
| AVIF, 60 | 54 MB | 109 s | 3.6 GB |
| WebP, 80 | 71 MB | 21 s | 1.3 GB |
| JPEG, 85 | 94 MB | 19 s | 0.9 GB |

**The gallery has no fallback to another format.** A browser that cannot show the format you chose shows no images at all:

| Format | Chrome | Edge | Firefox | Safari |
| --- | --- | --- | --- | --- |
| AVIF | 85 | 121 | 93 | 16.4, on iOS 16.0 |
| WebP | 32 | 18 | 65 | 14, on a Mac only with macOS 11 or later |
| JPEG | all | all | all | all |

The numbers are the first versions that show the format ([caniuse.com](https://caniuse.com/avif), December 2026). If your visitors may use an iPhone or iPad with iOS 15, which shows no AVIF images, convert with `--format webp`.

## Recipes

### Several galleries

Give every gallery a name when you convert its images, and tell the gallery which one to show:

```bash
npx angular2-image-gallery <path/to/your/images> --gName=yourGalleryName
```

```html
<gallery [galleryName]="'yourGalleryName'" />
```

The images go to a folder of that name inside of `assets/img/gallery`. Several galleries on one page work independently, each one has a viewer of its own.

### Describing your images

To describe an image to people who cannot see it, add an `alt` text to its entry in `data.json`:

```json
{
  "name": "image001.jpg",
  "alt": "A lighthouse on a cliff at dusk",
  ...
}
```

The command keeps these texts when you convert your images again. It finds them by the name of the original file.

### Passing the images to the gallery

With `[images]` the gallery shows the images you pass and loads no `data.json`. Use it if the list of images comes from your own backend, or if you do not use the convert command at all.

```html
<gallery [images]="images" />
```

```typescript
import { GalleryComponent, ImageMetadata } from 'angular2-image-gallery'

images: ImageMetadata[] = [
  {
    alt: 'A lighthouse on a cliff at dusk',
    dominantColor: '#a6a6a6',
    resolutions: {
      small: { path: 'https://example.com/photos/small/lighthouse.jpg', width: 500, height: 375 },
      medium: { path: 'https://example.com/photos/medium/lighthouse.jpg', width: 1440, height: 1080 },
      large: { path: 'https://example.com/photos/large/lighthouse.jpg', width: 2880, height: 2160 },
    },
  },
  ...
]
```

- `resolutions` is the same image in one or more sizes, each with its URL and its size in px. The names are up to you. Gallery and viewer hand all of them to the browser, which loads the one that fits. Width and height are needed: the gallery arranges the images before it has loaded them.
- `alt` and `dominantColor`, the color an image has until it is loaded, are optional. So are `name` and `date`, which the convert command writes for its own use.
- The images are shown in the order of the list.

This is also the format of `data.json`: a JSON array of such objects. To let the gallery load a file of your own, pass its URL as `[metadataUri]`.

Images that arrive later can be passed with the `async` pipe (import `AsyncPipe`). As long as the value is `null`, the gallery stays empty and loads nothing:

```html
<gallery [images]="images$ | async" />
```

### Images on another server

If the images are not served by your app, convert them for the place they will be served from, and tell the gallery where their list is:

```bash
npx angular2-image-gallery <path/to/your/images> --outputDir <folder/to/upload> --remoteBaseUrl https://example.com/photos
```

```html
<gallery [metadataUri]="'https://example.com/photos/data.json'" />
```

`--outputDir` is where the files are written, `--remoteBaseUrl` is the URL that this folder will have. Upload the folder as it is: `data.json` and the folders `preview_xxs` to `preview_xl`, of which only those exist that an image is large enough for, and `raw` with `--keep-originals`.

The server has to allow requests for `data.json` from the origin of your app (CORS). It should send the images with the content type of their format, such as `image/avif`.

### Placing the viewer yourself

The viewer is part of the gallery. To have it somewhere else in your template, switch it off, import `ViewerComponent` next to `GalleryComponent` and tell the viewer which gallery it belongs to:

```html
<gallery #gallery [includeViewer]="false" />
<viewer [gallery]="gallery" />
```

### Opening the viewer from your code

`viewerIndex` is the index of the image the viewer shows, starting with 0, and `undefined` while the viewer is closed. Bind it both ways to follow the viewer and to control it:

```html
<gallery [(viewerIndex)]="image" />
```

```typescript
image = signal<number | undefined>(undefined)

this.image.set(4) // opens the viewer on the fifth image, or moves it there
this.image.set(undefined) // closes it
```

- A value that is there from the start opens the viewer as soon as the images are loaded.
- A number beyond the list shows the nearest image. Anything that is not a number leaves the viewer closed, and so does a gallery without images.
- The index is a position in the list and not the identity of an image: when the list changes, the same index shows another image.
- A viewer that your code opens while the page loads has no entry in the browser history yet: Back does what it does on any page that was just opened, in most browsers it leaves the page. With the first thing the user does in the viewer it gets its entry, and Back closes the viewer.

#### Links that lead straight into the viewer

Let the router bind a query parameter to an input of your component, and start `viewerIndex` with it. With this, `/your-route?image=4` opens the viewer on the fifth image:

```typescript
// app.config.ts
provideRouter(routes, withComponentInputBinding())

// the component of the route
readonly image = input(undefined, { transform: (value: string | undefined) => (value === undefined ? undefined : Number(value)) })
protected readonly shown = linkedSignal(() => this.image())
```

```html
<gallery [(viewerIndex)]="shown" />
```

`shown()` is the image the viewer is on, which is what a link to share needs. Do not navigate with the router whenever it changes to keep the URL up to date: as long as the viewer is open it has an entry of its own in the browser history, and a navigation that replaces the URL replaces that entry. The parameter therefore stays in the URL after the viewer was closed: a reload opens the viewer again, and a link to the URL the page is on already does nothing.

## Server-side rendering

The gallery works in apps with server-side rendering and hydration (`ng new --ssr`). The server renders it empty, because the arrangement of the images depends on the width of the page. The images appear as soon as the browser has taken over.

While it renders, the server loads `data.json` from its own address and hands it to the browser with the page. So convert your images before you build. Without the file, `ng build` fails while it prerenders: it reports `Unable to handle request: '/assets/img/gallery/data.json'`, waits for half a minute and ends with a timeout.

Do not put the gallery into a `@defer` block that hydrates on interaction. There is nothing to interact with before it has rendered, so it would stay empty.

## Browser support

The viewer is a `<dialog>` element, which needs Chrome 37, Edge 79, Firefox 98 or Safari 15.4. Whether a browser shows the images depends on their [format](#formats-and-browsers).

The tests of the gallery run in Chromium with every change. They have also been run in Firefox and in WebKit, the engine of Safari, but not with every change. Touch gestures have been tried with emulated touch input in Chromium and on an Android phone. **They have not been tested on iOS Safari yet.** If you use the gallery on an iPhone or iPad, please [tell us](https://github.com/BenjaminBrandmeier/angular2-image-gallery/issues) how swiping, pinching and double tapping work for you.

## Troubleshooting

**The gallery stays empty.** Open the console of the browser. `Did you run the convert script from angular2-image-gallery for your images first?` means that `data.json` could not be loaded: convert your images, and check that they went to the folder your app serves. If `ng serve` was running while you converted, restart it. It does not notice new files in `public/` on its own. Without such a message the gallery may have no width: it is as wide as the element around it, so a flex item needs `flex: 1` and an `inline-block` needs a `width`.

**The gallery shows colored boxes with the names of the images, but no images.** The console of the browser tells which of two reasons it is. Errors with the status 404 mean that the files are not where `data.json` says. No errors mean that the browser cannot show the format of the images, see [Formats and browsers](#formats-and-browsers).

**The command reports that sharp could not be loaded.** It converts the images with [sharp](https://sharp.pixelplumbing.com), which npm installs together with a binary for your platform. The binary is missing if the packages were installed with `--omit=optional`, or on another platform than the one the command runs on. See the [installation guide of sharp](https://sharp.pixelplumbing.com/install).

**The conversion takes long or runs out of memory.** That is AVIF with large photos, see the [table above](#formats-and-browsers). `--format webp` is about five times as fast and gets by with a third of the memory.

**Visitors do not get to see new images.** Check how long your server lets browsers keep `data.json`. The server that `ng new --ssr` generates tells them to keep every file from `public/` for a year.

For anything else, please [open an issue](https://github.com/BenjaminBrandmeier/angular2-image-gallery/issues).

## Changelog and license

Changes are listed in [CHANGELOG.md](https://github.com/BenjaminBrandmeier/angular2-image-gallery/blob/master/CHANGELOG.md), the way from version 21 to 22 in [MIGRATION.md](https://github.com/BenjaminBrandmeier/angular2-image-gallery/blob/master/MIGRATION.md).

MIT, see [LICENCE](https://github.com/BenjaminBrandmeier/angular2-image-gallery/blob/master/LICENCE).
