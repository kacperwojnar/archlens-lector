import { useEffect, useState } from 'react'

/** The time, new every so many milliseconds; it stands still while nobody looks. */
export function useNow(every: number): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) setNow(Date.now()) }, every)
    return () => clearInterval(timer)
  }, [every])
  return now
}
