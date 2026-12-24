// Every fixture image is a single solid color, so a test can tell which image is on screen by looking at one pixel.
// None of them is 16:9: in the viewer they always leave a border at the corner of a 16:9 viewport.
export const images = [
  { name: 'image01.png', color: [230, 25, 75], ratio: 3 / 2 },
  { name: 'image02.png', color: [60, 180, 75], ratio: 2 / 3 },
  { name: 'image03.png', color: [0, 130, 200], ratio: 1 },
  { name: 'image04.png', color: [245, 130, 48], ratio: 4 / 3 },
  { name: 'image05.png', color: [145, 30, 180], ratio: 3 },
  { name: 'image06.png', color: [70, 240, 240], ratio: 3 / 2 },
  { name: 'image07.png', color: [240, 50, 230], ratio: 3 / 4 },
  { name: 'image08.png', color: [128, 128, 0], ratio: 3 / 2 },
  { name: 'image09.png', color: [0, 128, 128], ratio: 1 },
  { name: 'image10.png', color: [170, 110, 40], ratio: 2 / 3 },
  { name: 'image11.png', color: [255, 225, 25], ratio: 5 / 2 },
  { name: 'image12.png', color: [0, 0, 200], ratio: 4 / 3 },
]
