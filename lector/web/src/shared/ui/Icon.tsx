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
}
export type IconName = keyof typeof PATHS

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className={name === 'play' ? 'i f' : 'i'} viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} strokeWidth={name === 'more' ? 2.8 : undefined} />
    </svg>
  )
}
