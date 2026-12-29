import { useEffect, useRef } from 'react'
import { Shot } from '../../../shared/engines'
import { useSettings } from '../../../shared/settings/settings'

/** Things on a card can be pointed at, so that "this" in a question is known. */
export function useMarker(go: (q: string) => void) {
  const { lang } = useSettings(), say = useRef(go)
  const button = useRef<HTMLSpanElement>(null), bar = useRef<HTMLDivElement>(null), marker = useRef<ReturnType<typeof Shot.marker> | null>(null)
  useEffect(() => { say.current = go })
  useEffect(() => {
    const it = Shot.marker({ word: (k) => Shot.word(lang, k), hosts: () => { const stage = document.getElementById('woStage'); return stage ? [stage] : [] },
      go: (q) => say.current(q) })
    marker.current = it
    button.current?.replaceChildren(it.button)
    bar.current?.replaceChildren(it.bar)
    return () => { it.drop(); marker.current = null }
  }, [lang])
  return { button, bar, marker }
}
