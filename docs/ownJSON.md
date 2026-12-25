# Provide your own metadata JSON

You are able to do that, but it's not the original intent of this project. 

## 1. Gallery parameter
      
Define the input parameter `[metadataUri]` to point to the remote endpoint where the images metadata JSON is stored.

```javascript
<gallery [metadataUri]="'http://oidamo.de/angular2-image-gallery/assets/img/gallery/data.json'"></gallery>
```

If your app has the metadata already, pass it with `[images]` instead. The gallery then does not load anything, see the [README](https://github.com/BenjaminBrandmeier/angular2-image-gallery#passing-the-images-to-the-gallery).

## 2. Expected JSON format

The currently expected JSON format looks like this:

```javascript
[
  {
    "name": "image001.jpg",
    "resolutions": {
      "preview_xxs": {
        "path": "http://example.com/angular2-image-gallery/some_path/image001.jpg",
        "width": 500,
        "height": 375
      },
      "preview_xs": {
        "path": "http://example.com/hello/some_other_path/image001.jpg",
        "width": 1024,
        "height": 768
      },
      "preview_s": {
        "path": "http://example.com/angular2-image-gallery/but_you_probably/image001.jpg",
        "width": 1440,
        "height": 1080
      },
      "preview_m": {
        "path": "http://example.com/angular2-image-gallery/might_want_to_have/image001.jpg",
        "width": 2133,
        "height": 1600
      },
      "preview_l": {
        "path": "http://example.com/angular2-image-gallery/something_like/image001.jpg",
        "width": 2880,
        "height": 2160
      },
      "preview_xl": {
        "path": "http://example.com/xl/image001.jpg",
        "width": 3840,
        "height": 2880
      },
      "raw": {
        "path": "http://example.com/raw/image001.jpg",
        "width": 1400,
        "height": 1050
      }
    },
    "dominantColor": "#a6a6a6"
  },
  ...
]
```

This is an example for one image. You define the ordering of your images. An image needs at least one of the dimensions (preview_xxs, preview_xs, preview_s, etc.), the gallery offers the browser all the ones it has. The convert script leaves out the ones that are larger than the image itself, and it only writes `raw` with `--keep-originals`.

`"name"` and `"dominantColor"` are optional. An image may also have an `"alt"` text, which describes the image for those who cannot see it.

The convert script served with this project creates this exact data structure plus additional metadata which will be consumed by the gallery in upcoming versions.
