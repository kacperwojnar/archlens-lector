import { useLayoutEffect, useRef, type ReactNode } from 'react'

/** As large as its place allows: nothing is cut off, and nothing small stands lost in a big field. What is still too long at the smallest size can be scrolled.
 *  of: what is shown; it is measured anew when that is something else, not at every word that is marked in it.
 *  free: it stands in a column of its own height, as on a phone, and only its width has to fit. own: it brings a width of its own. */
export function Fit({ children, of, most, least = 0.55, free, own = false }: { children: ReactNode; of: object; most: number; least?: number; free: boolean; own?: boolean }) {
  const outer = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const box = outer.current, it = inner.current
    if (!box || !it) return
    let was = '', scale = 0
    const size = () => `${box.clientWidth}|${free ? 0 : box.clientHeight}|${it.scrollHeight}|${it.offsetWidth}`
    const fit = (again = false) => {
      const W = box.clientWidth, H = box.clientHeight
      if (!W || (!H && !free) || size() === was) return
      const fits = (k: number) => {
        it.style.width = own ? 'max-content' : `${W / k}px`
        return (own ? it.offsetWidth : it.scrollWidth) * k <= W + 4 && (free || it.scrollHeight * k <= H + 1)
      }
      /* what changes inside, as one step after another, keeps its size as long as there is room */
      if (!(again && scale && fits(scale))) {
        let lo = free && !own ? 1 : least, hi = free ? 1 : most
        if (fits(hi)) lo = hi; else for (let i = 0; i < 9 && hi - lo > 0.01; i++) { const k = (lo + hi) / 2; if (fits(k)) lo = k; else hi = k }
        fits(lo)
        scale = lo
      }
      const high = it.scrollHeight * scale, wide = it.offsetWidth * scale
      it.style.transform = scale === 1 ? '' : `scale(${scale.toFixed(3)})`
      box.style.height = free ? `${high}px` : ''
      box.classList.toggle('long', !free && high > H + 2)
      it.style.setProperty('--rest', `${free ? 0 : Math.max(0, H - high)}px`)
      it.style.setProperty('--side', `${Math.max(0, W - wide)}px`)
      was = size()
    }
    const watch = new ResizeObserver((all) => fit(all.every((x) => x.target === it)))
    watch.observe(box)
    watch.observe(it)
    fit()
    let here = true
    void document.fonts?.ready.then(() => { if (here) { was = ''; fit() } })
    return () => { here = false; watch.disconnect() }
  }, [of, most, least, free, own])
  return <div className="sg-fit" ref={outer}><div className={own ? 'sg-in own' : 'sg-in'} ref={inner}>{children}</div></div>
}
