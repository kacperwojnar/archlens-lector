import { relative, resolve, dirname, sep } from 'node:path'

/* Who may import whom. A feature is a folder that can be read, changed and taken out alone, so it knows only what all of them
   share and the conversations, which every feature is about. The app puts the features together, and nobody imports the app. */
const WIDE = 'conversations'

/** @param {string} src the folder src  @param {string} file  @returns {{layer: string, name: string}} */
function place(src, file) {
  const [layer, name] = relative(src, file).split(sep)
  return { layer, name: name ?? '' }
}

/** Why this import is not allowed; '' when it is. */
export function refused(src, file, wanted) {
  if (!wanted.startsWith('.')) return ''
  const me = place(src, file), it = place(src, resolve(dirname(file), wanted))
  if (it.layer === '..') return 'a file outside src; the files of archlens come as archlens:<name>'
  if (it.layer === 'app' && me.layer !== 'app' && me.layer !== 'main.tsx') return 'nobody imports the app; what all need belongs in shared'
  if (it.layer !== 'features') return ''
  if (me.layer === 'shared') return 'shared knows no feature'
  if (me.layer !== 'features' || me.name === it.name || it.name === WIDE) return ''
  return `the feature "${me.name}" may import only shared and ${WIDE}, not "${it.name}"`
}

/** @param {string} src */
export const layers = (src) => ({
  meta: { type: 'problem', schema: [] },
  create(context) {
    const look = (node) => {
      if (!node.source || typeof node.source.value !== 'string') return
      const why = refused(src, context.filename, node.source.value)
      if (why) context.report({ node: node.source, message: why })
    }
    return { ImportDeclaration: look, ExportNamedDeclaration: look, ExportAllDeclaration: look, ImportExpression: look, TSImportType: (node) => look({ source: node.source ?? node.argument?.literal }) }
  },
})
