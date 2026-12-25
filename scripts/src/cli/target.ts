import fs from 'node:fs'
import path from 'node:path'

/** The folder of the Angular workspace the command was called in: the closest one upwards with an angular.json, otherwise the folder itself. */
export function findAppRoot(cwd: string): string {
  for (let dir = path.resolve(cwd); ; dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, 'angular.json'))) {
      return dir
    }
    if (dir === path.dirname(dir)) {
      return path.resolve(cwd)
    }
  }
}

/**
 * The folder whose content the app serves as `assets/img/gallery`: `public/assets/img/gallery` in apps that serve
 * `public/`, as new Angular apps do, `src/assets/img/gallery` in apps that serve `src/assets/`. A gallery that exists
 * already stays where it is. `undefined` if nothing tells where the app keeps its assets.
 */
export function defaultGalleryDir(appRoot: string): string | undefined {
  const configured = galleryDirsOfWorkspace(appRoot)
  const candidates = configured.length
    ? configured
    : conventions.filter(({ folder }) => fs.existsSync(path.join(appRoot, folder))).map(({ gallery }) => path.join(appRoot, gallery))
  return candidates.find((dir) => fs.existsSync(dir)) ?? candidates[0]
}

/** for apps without an angular.json, or with one that does not list any assets */
const conventions = [
  { folder: 'public', gallery: 'public/assets/img/gallery' },
  { folder: 'src/assets', gallery: 'src/assets/img/gallery' },
]

type Asset = string | { glob?: string; input?: string; output?: string }
type Workspace = { projects?: Record<string, Record<'architect' | 'targets', { build?: { options?: { assets?: Asset[] } } } | undefined>> }

/** what the `assets` of the build targets in angular.json say, folders served from the root of the app first */
function galleryDirsOfWorkspace(appRoot: string): string[] {
  let workspace: Workspace
  try {
    workspace = JSON.parse(fs.readFileSync(path.join(appRoot, 'angular.json'), 'utf8'))
  } catch {
    return []
  }
  const servedFromRoot: string[] = []
  const servedAsAssets: string[] = []
  for (const project of Object.values(workspace.projects ?? {})) {
    for (const asset of (project.architect ?? project.targets)?.build?.options?.assets ?? []) {
      if (typeof asset === 'string') {
        // "src/assets" is short for: the folder src/assets, served as assets/
        if (path.posix.basename(asset) === 'assets') {
          servedAsAssets.push(path.join(appRoot, asset, 'img/gallery'))
        }
      } else if (typeof asset.input === 'string' && asset.glob?.startsWith('**')) {
        const output = (asset.output ?? '').replace(/^\.?\/+|\/+$/g, '')
        if (output === '' || output === '.') {
          servedFromRoot.push(path.join(appRoot, asset.input, 'assets/img/gallery'))
        } else if (output === 'assets') {
          servedAsAssets.push(path.join(appRoot, asset.input, 'img/gallery'))
        }
      }
    }
  }
  return [...servedFromRoot, ...servedAsAssets]
}
