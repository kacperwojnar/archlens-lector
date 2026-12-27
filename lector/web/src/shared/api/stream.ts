import type { Usage, Wait } from './types'

/* An answer as /api/generate sends it: plain text, and lines that begin with @@ and are no part of it (docs/api.md). */
const said = <T>(text: string): T | null => { try { return JSON.parse(text) as T } catch { return null } }
const START = '@@WAIT '

export class AnswerStream {
  private text = ''
  private before = ''
  private began = false

  constructor(private readonly onWait: (wait: Wait) => void = () => {}) {}

  /** Takes the next piece; gives all of the text so far, or null when there is nothing new that may be shown. */
  add(piece: string): string | null {
    if (this.began) this.text += piece
    else {
      this.before += piece
      for (let m; (m = /^@@WAIT (.*)\n/.exec(this.before)); this.before = this.before.slice(m[0].length)) this.wait(m[1])
      if (!this.before || START.startsWith(this.before.slice(0, START.length))) return null
      this.began = true
      this.text = this.before
    }
    for (let m; (m = /\n@@ANEW (.*)\n/.exec(this.text)); this.text = this.text.slice(m.index + m[0].length)) this.wait(m[1])
    /* a line of marks, whole or in half, is never shown */
    return this.text && !/\n@@[A-Z]*( [^\n]*)?\n?$/.test(this.text) && !this.text.startsWith('\n@@ERROR') ? this.text : null
  }

  end(): { text: string; usage: Usage | null; error: string | null } {
    const bad = /\n@@ERROR (\{.*\})\s*$/.exec(this.text)
    if (bad) return { text: this.text.slice(0, bad.index), usage: null, error: said<{ error?: string }>(bad[1])?.error ?? '' }
    const m = /\n@@USAGE (\{.*\})\s*$/.exec(this.text)
    return { text: m ? this.text.slice(0, m.index) : this.text, usage: m ? said<Usage>(m[1]) : null, error: null }
  }

  private wait(text: string): void {
    const it = said<Wait>(text)
    if (it) this.onWait(it)
  }
}
