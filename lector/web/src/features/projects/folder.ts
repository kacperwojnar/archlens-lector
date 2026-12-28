/* Which files of a folder are code, and how they are read out of it. Nothing of this leaves the browser. */
const NOT_IN = /(^|\/)(bin|obj|node_modules|\.git|\.vs|\.vscode|\.idea|dist|build|out|packages|TestResults|coverage|\.next|\.nuget|wwwroot\/lib|vendor)\//i
const CODE = /\.(cs|csproj|razor|cshtml|ts|tsx|js|jsx|mjs|py|go|java|kt|sql|ya?ml|proto|graphql)$/i
const SETTINGS = /(^|\/)(appsettings[^/]*\.json|launchSettings\.json|Dockerfile|docker-compose[^/]*\.ya?ml|README\.md|package\.json)$/i
const MADE = /(\.min\.js|\.d\.ts|\.Designer\.cs|\.g\.cs|\.g\.i\.cs|AssemblyInfo\.cs|ModelSnapshot\.cs)$/i
const BIGGEST = 300_000, MOST = 1500, ALL = 6e6

export interface Dropped { path: string; file: File }
export const isCode = (path: string): boolean => !NOT_IN.test(`/${path}`) && !MADE.test(path) && (CODE.test(path) || SETTINGS.test(path))

/** The files that matter, by their path inside the folder. */
export async function readFolder(items: Dropped[]): Promise<{ name: string; files: Map<string, string>; skipped: number }> {
  const files = new Map<string, string>()
  let all = 0, skipped = 0
  for (const { path, file } of items) {
    const own = path.split('/').slice(1).join('/') || path
    if (!isCode(own) || file.size > BIGGEST || files.size >= MOST || all > ALL) { skipped++; continue }
    const text = await file.text().catch(() => '\0')
    if (text.includes('\0')) continue
    files.set(own, text.replace(/\r\n/g, '\n'))
    all += text.length
  }
  return { name: items[0]?.path.split('/')[0] || 'project', files, skipped }
}

export const picked = (list: FileList): Dropped[] => [...list].map((file) => ({ file, path: file.webkitRelativePath || file.name }))
async function walk(entry: FileSystemEntry, before: string, out: Dropped[]): Promise<void> {
  if (entry.isFile) {
    const file = await new Promise<File | null>((done) => (entry as FileSystemFileEntry).file(done, () => done(null)))
    if (file) out.push({ file, path: before + entry.name })
    return
  }
  const path = `${before}${entry.name}/`
  if (!entry.isDirectory || NOT_IN.test(`/${path}`)) return
  const reader = (entry as FileSystemDirectoryEntry).createReader()
  for (;;) {
    const some = await new Promise<FileSystemEntry[]>((done) => reader.readEntries(done, () => done([])))
    if (!some.length) return
    for (const one of some) await walk(one, path, out)
  }
}
export async function dropped(data: DataTransfer): Promise<Dropped[]> {
  const entries = [...data.items].flatMap((x) => x.webkitGetAsEntry() ?? []), out: Dropped[] = [] // all at once: the list is empty after the first wait
  for (const e of entries) await walk(e, '', out)
  return out.length && !out[0].path.includes('/') ? out.map((x) => ({ ...x, path: `files/${x.path}` })) : out
}
