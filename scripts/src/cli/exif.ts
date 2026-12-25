/**
 * The date an image was taken, as its EXIF data has it: "2015:07:02 19:52:01". EXIF is a TIFF structure: a list of
 * entries (IFD0), one of which points to the list with the settings of the camera, and there the date has the tag
 * 0x9003 (DateTimeOriginal).
 */
export function dateTimeOriginal(exif: Buffer | undefined): string | undefined {
  if (!exif) {
    return undefined
  }
  try {
    const tiff = exif.subarray(exif.toString('latin1', 0, 6) === 'Exif\0\0' ? 6 : 0)
    const littleEndian = tiff.toString('latin1', 0, 2) === 'II'
    const uint16 = (offset: number) => (littleEndian ? tiff.readUInt16LE(offset) : tiff.readUInt16BE(offset))
    const uint32 = (offset: number) => (littleEndian ? tiff.readUInt32LE(offset) : tiff.readUInt32BE(offset))
    /** offset of the entry with this tag in the list that starts at `ifd`. An entry has 12 bytes: tag, type, count, value. */
    const entry = (ifd: number, tag: number) => {
      const count = uint16(ifd)
      for (let i = 0; i < count; i++) {
        const offset = ifd + 2 + i * 12
        if (uint16(offset) === tag) {
          return offset
        }
      }
      return undefined
    }

    const cameraSettings = entry(uint32(4), 0x8769)
    const date = cameraSettings === undefined ? undefined : entry(uint32(cameraSettings + 8), 0x9003)
    if (date === undefined) {
      return undefined
    }
    const length = uint32(date + 4)
    // up to four bytes are stored in the entry itself, longer values where the entry points to
    const start = length > 4 ? uint32(date + 8) : date + 8
    const value = tiff
      .toString('latin1', start, start + length)
      .replace(/\0[\s\S]*$/, '')
      .trim()
    return value || undefined
  } catch {
    // damaged EXIF data: the image is still fine, it just has no date
    return undefined
  }
}
