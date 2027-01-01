const PATHS = {
  plus: 'M12 5v14M5 12h14',
  days: 'M4 6h16v14H4zM4 10.5h16M8.5 3.5v4M15.5 3.5v4M8 14.5h3M8 17h6',
  tree: 'M4 12h7M11 5.5v13M11 5.5h4M11 18.5h4M17 3.7a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6zM17 16.7a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z',
  sets: 'M4 8h9M17 8h3M4 16h3M11 16h9M15 6v4M9 14v4',
  up: 'M12 19V6M6 11.5L12 5.5l6 6',
  down: 'M12 5v13M6 12.5l6 6 6-6',
  copy: 'M8 8h11v11H8zM5 15V5h10',
  filter: 'M5 7h14M8 12h8M10.5 17h3',
  close: 'M6 6l12 12M18 6L6 18',
  more: 'M6 12h.01M12 12h.01M18 12h.01',
  chat: 'M4 5h16v11H11l-4 3.5V16H4z',
  menu: 'M4 7h16M4 12h16M4 17h16',
  full: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  play: 'M8 5l11 7-11 7z',
  pause: 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z',
  sound: 'M5 10v4h3l4 3.5v-11L8 10zM15.5 9.5a4 4 0 0 1 0 5M18 7a7.5 7.5 0 0 1 0 10',
  each: 'M4 6h2M4 12h2M4 18h2M9.5 6H20M9.5 12H20M9.5 18H20',
  model: 'M3.5 8.5h5v7h-5zM15.5 8.5h5v7h-5zM8.5 12h6M12.5 9.5l2.5 2.5-2.5 2.5',
  shell: 'M3.5 9.5C5.5 4 12 2 16.8 5c4.6 3 4.7 9.6.6 12.6-3.7 2.7-9 1-10-3-.8-3.200 1.300-5.900 4.200-5.900 2.300 0 3.900 1.800 3.700 3.800-.2 1.700-1.700 2.700-3 2.300M16.800 5l-2.600 4.700M19.700 15l-5.300-1.200M9.300 18.300l1.500-4.300',
  inside: 'M3.5 5h17v14h-17zM11 9h7v7.500h-7zM14 12h2.500v2.500H14z',
  golden: 'M3 5.500h18v13H3zM14.500 5.500v13M14.500 12.500H21M17.500 12.500v6',
  fold: 'M3.500 5h17v14h-17zM7.500 5v14M17 5v14',
  beside: 'M3.500 7h5M3.500 12h4M3.500 17h5M19.500 14.500a5 5 0 1 1 .5-5c.6 2.800-1.200 4.500-3 4.500a2.300 2.300 0 0 1-.4-4.500',
  small: 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5',
  back: 'M12 6l-6 6 6 6M6 12h13',
  map: 'M4 6.5l5-2 6 2 5-2v13l-5 2-6-2-5 2zM9 4.5v13M15 6.5v13',
  mic: 'M12 4a2.6 2.6 0 0 0-2.6 2.6v5a2.6 2.6 0 0 0 5.2 0v-5A2.6 2.6 0 0 0 12 4zM6.5 11.5a5.5 5.5 0 0 0 11 0M12 17v3',
  last: 'M18 5.5v13L8.5 12zM5.5 5.5h2v13h-2z',
  next: 'M6 5.5v13l9.5-6.5zM16.5 5.5h2v13h-2z',
  mute: 'M5 10v4h3l4 3.5v-11L8 10zM15.5 9.5l5 5M20.5 9.5l-5 5',
}
export type IconName = keyof typeof PATHS

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className={['play', 'pause', 'last', 'next'].includes(name) ? 'i f' : 'i'} viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} strokeWidth={name === 'more' ? 2.8 : undefined} />
    </svg>
  )
}
