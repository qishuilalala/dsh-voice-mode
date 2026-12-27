interface TreeOptions {
  repoDir: string
  subdir: string
  revision?: string
  sentinel?: string
  minFiles?: number
  requiredFiles?: string[]
}
type Sizes = Map<string, number | undefined>
export const KOKORO_TREE: Required<Pick<TreeOptions, 'subdir' | 'sentinel' | 'minFiles' | 'requiredFiles'>>
export function isSafeModelRel(rel: string, subdir: string): boolean
export function remoteModelTree(listing: unknown, options: TreeOptions, previous?: Sizes | null): Sizes | null
export function treeFileSize(path: string, expected?: number): Promise<number>
export function localModelTree(options: TreeOptions): Promise<{ complete: boolean; sizes: Sizes | null }>
export function saveModelTree(options: TreeOptions, sizes: Sizes): Promise<boolean>
