import { useEffect } from 'react'
import { ClaudePage, ConversationPage } from '../features/conversations'
import { DaysPage } from '../features/days'
import { LessonPage, ReviewPage } from '../features/lessons'
import { ProjectsPage } from '../features/projects'
import { AskBar, BeforeLesson, Beside, CodeMapButton, EXPLAINS, followTalk, MapButton, MarkedWords, SlidesButton, SpaceButton, Star, useOpen, WhereNow } from '../features/explain'
import { connected, useHost } from '../shared/api'
import { go, place, usePlace, type Place } from '../shared/navigation'
import { useSettings } from '../shared/settings/settings'
import { useStore } from '../shared/store'
import { useTexts } from '../shared/texts'
import { COMMON } from '../shared/texts/common'
import { ExportWindow } from '../shared/ui/ExportWindow'
import { Icon } from '../shared/ui/Icon'
import { Toast } from '../shared/ui/ToastBox'
import { drawer, isSlim } from './keys'
import { ArchCard } from './arch/ArchCard'
import { NoServer } from './NoServer'
import { AskProject } from './new/AskProject'
import { GalleryPage } from './gallery/GalleryPage'
import { NewPage } from './new/NewPage'
import { Rail } from './Rail'
import { TreesPage } from './trees/TreesPage'
import { SettingsPage } from './settings/SettingsPage'

function Page({ at }: { at: Place }) {
  const here = useHost(), beside = useOpen()
  if (at.v === 'sets') return <SettingsPage part={at.d ?? ''} />
  if (at.v === 'chats') return <ConversationPage where={<WhereNow />} tools={<><SlidesButton /><CodeMapButton /><MapButton /><SpaceButton /></>} turnTools={EXPLAINS} over={<Star />} footer={<AskBar />} instead={<AskProject />} beside={beside && <Beside />} />
  if (at.v === 'atlas') return here ? <ProjectsPage id={at.d ?? ''} beside={<ArchCard />} /> : null
  if (at.v === 'slides') return <LessonPage id={at.d ?? ''} />
  if (at.v === 'review') return <ReviewPage />
  if (at.v === 'patterns') return <GalleryPage />
  if (at.v === 'trees') return <TreesPage />
  if (at.v === 'new') return <NewPage />
  if (at.v === 'full') return <ClaudePage />
  if (at.v === 'days' && here?.local) return <DaysPage day={at.d ?? ''} />
  return here ? <NoServer /> : null
}

export function App() {
  const at = usePlace(), { lang } = useSettings(), t = useTexts(COMMON), open = useStore(drawer), told = useOpen(), slim = isSlim(at?.v) && (at?.v !== 'chats' || told)

  useEffect(() => { document.documentElement.lang = lang }, [lang])
  useEffect(() => { void connected().then(() => { if (!place.get()) go({ v: 'chats' }, true) }) }, [])

  useEffect(followTalk, [])

  return (
    <div className={`app${slim ? ' slim' : ''}${open ? ' drawer' : ''}`} onPointerDown={(e) => { if (open && !(e.target as Element).closest('#side,#menuB')) drawer.set(false) }}>
      <Rail at={at?.v} slim={slim} drawer={open} setDrawer={drawer.set} />
      <header className="mob">
        <button type="button" className="q" id="menuB" title={t.menu} aria-label={t.menu} onClick={() => drawer.set(!open)}><Icon name="menu" /></button>
        <span className="sd-logo"><i /><span>Lector</span></span>
        <button type="button" className="q" title={`${t.fresh} (N)`} aria-label={t.fresh} onClick={() => go({ v: 'new' })}><Icon name="plus" /></button>
      </header>
      <main key={at?.v} data-view={at?.v}>{at && <Page at={at} />}</main>
      <MarkedWords view={at?.v} />
      <BeforeLesson />
      <ExportWindow />
      <Toast />
    </div>
  )
}
