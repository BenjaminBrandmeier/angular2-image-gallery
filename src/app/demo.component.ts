import { Component, OnInit } from '@angular/core'

function imageInUrl(): number | undefined {
  const image = new URLSearchParams(location.search).get('image')
  return image === null ? undefined : Number(image)
}

@Component({
  standalone: false,
  selector: 'app-demo',
  templateUrl: './demo.component.html',
  styleUrls: ['./demo.component.css'],
})
export class DemoComponent implements OnInit {
  flexBorderSize: number = 3
  flexImageSize: number = 7
  galleryName: string = ''
  /** `?image=4` in the url of the demo opens the viewer on the fifth image */
  viewerIndex = imageInUrl()

  constructor() {}

  ngOnInit(): void {}

  onViewerVisibilityChanged(isVisible: boolean): void {
    console.log(`viewer visible: ${isVisible}`)
  }
}
