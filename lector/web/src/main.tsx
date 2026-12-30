import 'archlens:program.css'
import './shared/look/base.css'
import './shared/look/looks.css'
import './shared/ui/write.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { connect } from './app/connect'
import { placeKey } from './app/keys'
import { connected } from './shared/api'
import { followCommonSettings } from './shared/api/common-settings'
import { followConversations } from './features/conversations'
import { listenToKeys } from './shared/keys'
import { look, showLook } from './shared/settings/look'
import { followTheme } from './shared/settings/theme'

showLook(look.get())
followTheme()
listenToKeys(placeKey) // before anything is drawn, so that no key is lost
connect()
void connected()
void followCommonSettings()
void followConversations()
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
