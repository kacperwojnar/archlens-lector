import { useStore } from '../store'
import { shut, toast } from './toast'

export function Toast() {
  const now = useStore(toast)
  return (
    <div id="toast" role="status" hidden={!now}>
      {now?.text}
      {now?.run && <button type="button" className="sm" onClick={() => { shut(); now.run?.() }}>{now.label}</button>}
    </div>
  )
}
