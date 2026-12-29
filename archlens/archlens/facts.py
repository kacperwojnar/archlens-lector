"""What every longer question to a model about a repository begins with: the facts that the map knows already, in a few lines."""
from __future__ import annotations

from .workspace import Workspace

LANGUAGES = {"pl": "Polish", "en": "English", "de": "German", "es": "Spanish", "fr": "French", "it": "Italian", "cs": "Czech", "uk": "Ukrainian", "pt": "Portuguese"}


def clip(text, size: int) -> str:
    text = str(text or "").strip()
    return text if len(text) <= size else text[: int(size * .7)] + f"\n[… {len(text) - size} characters left out …]\n" + text[-int(size * .3):]


def facts(ws: Workspace, scope: dict, ask: dict) -> str:
    """What the agent would otherwise have to ask for first."""
    look, model = ws.look(scope), ws.model(scope)
    meta = model["meta"]
    out = [f"Repository {meta['repo']}, {len(look.types)} types in {len(look.modules)} modules: " + ", ".join(m["name"] for m in list(look.modules.values())[:24])]
    changed = [m for m in look.members.values() if m.get("status")]
    if changed or any(t.get("status") for t in look.types.values()):
        out.append(f"Current change ({meta.get('label')}):")
        out += [f"- {t['status']} {t['kind']} {t['id']} ({t['file']}:{t['line']})" for t in look.types.values() if t.get("status")][:40]
        out += [f"- {m['status']} {m['kind']} {look.label(m['id'])} ({m.get('file')}:{m.get('line')})" for m in changed][:60]
    ready = ws.lenses(scope, ask.get("lang") or "en")
    if ready:
        out.append("Ready lenses (get_lens): " + "; ".join(f"{x['id']} ({x['count']}{', touched by the change' if x['changed'] else ''})" for x in ready[:16]))
    files = [str(f) for f in ask.get("files") or []][:20]
    if files:
        out.append("Files the agent wrote in the message to explain: " + ", ".join(files))
    return "\n".join(out)
