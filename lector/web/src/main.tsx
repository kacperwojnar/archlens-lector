import './shared/look/base.css'
import './shared/look/looks.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { connected } from './shared/api'
import { followCommonSettings } from './shared/api/common-settings'
import { handedOver } from './shared/navigation'
import { look, showLook } from './shared/settings/look'

if (!handedOver()) {
  showLook(look.get())
  void connected()
  void followCommonSettings()
  createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
}
