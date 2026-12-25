# How to fetch your images from an external/remote data source?

## 1. Gallery parameter

Define the input parameter `[metadataUri]` to point to the remote endpoint where the images metadata is stored.

The images metadata will be created by the convert script.

```javascript
<gallery [metadataUri]="'http://oidamo.de/angular2-image-gallery/assets/img/gallery/data.json'"></gallery>
```

## 2. Additional convert options

```bash
npx angular2-image-gallery <path/to/your/images> --outputDir <path/of/your/server> --remoteBaseUrl https://example.com/photos
```

`--outputDir` defines the export location of the images after conversion.

`--remoteBaseUrl` defines where the images will be fetched from during runtime, possibly a different host. It is used as it is, the name of a gallery (`--gName`) is not added to it.

## 3. Expected serving structure
The convert script does two things.

1. It creates a metadata file (JSON) which describes the images and where they are stored.

2. It pre-renders your images to different dimensions and stores them in a created folder structure.

The folder structure looks like this:

    -- data.json
    -- preview_xxs
      -- your_image01.avif
         ...
    -- preview_xs
      -- your_image01.avif
         ...
    -- preview_s
      -- your_image01.avif
         ...
    -- preview_m
      -- your_image01.avif
         ...
    -- preview_l
      -- your_image01.avif
         ...
    -- preview_xl
      -- your_image01.avif
         ...

The files end in `.webp` or `.jpg` if you convert with `--format webp` or `--format jpeg`. A folder only exists if an image is large enough for its size, and with `--keep-originals` there is one more, `raw`, with your original files.

The gallery expects this structure served from your server. Make sure the server sends the files with the content type of their format, `image/avif` for AVIF.

If you'd like to create your individual structure and your own JSON please [CLICK HERE](https://github.com/BenjaminBrandmeier/angular2-image-gallery/blob/master/docs/ownJSON.md)

## 4. CORS
Please take into consideration to allow cross origin requests on your server 
when trying to load images from a different origin.
