import { Press } from 'archlens:press'
import { tkClip, tkSafe } from 'lector:bridge'
import 'archlens:prints'

/* A map of the code behind a conversation: what a model is asked for, and what of its answer can be drawn. */
const MAPFIG = {
  event: 'envelope',
  role: 'person',
  object: 'page',
  step: 'cog',
  store: 'drum',
  service: 'cabinet',
  screen: 'window',
  gate: 'gateway',
  outside: 'cloud',
  idea: 'beacon',
  gap: 'curtain',
};

function mapFigs(d) {
  const used = new Set(),
    seen = new Set();
  return (d.steps || []).map(s => {
    const L = (s.show || []).map(id => (d.nodes || []).find(n => n.id === id)).filter(Boolean),
      c = L.filter(n => !seen.has(n.id))
        .concat(L)
        .map(n => Press.named(n.label) || MAPFIG[n.kind])
        .filter(Boolean),
      f = c.find(x => !used.has(x)) || c[0] || '';
    L.forEach(n => seen.add(n.id));
    used.add(f);
    return f;
  });
}

const mapKeep = d => {
  const o = {};
  for (const k of ['id', 'title', 'kick', 'pull', 'level', 'question', 'summary', 'lang', 'form', 'lanes', 'next', 'made', 'by', 'chat', 'count'])
    if (d[k] != null) o[k] = d[k];
  o.nodes = (d.nodes || []).map(({ places, proof, why, change, warn, ...n }) => n);
  o.edges = (d.edges || []).map(({ places, proof, why, how, via, change, ...e }) => e);
  o.steps = d.steps || [];
  return o;
};

function mapAsk(o) {
  const n = o.turn ? o.turn.n + 1 : 0;
  return o.q
    ? tkSafe(o.q) + (n ? `\n(The question was asked while reading message #${n} of the conversation.)` : '')
    : o.again
      ? `${o.frag ? `These words from message #${n}: "${tkSafe(tkClip(o.frag, 2000))}"` : n ? `What message #${n}, marked THE MESSAGE TO EXPLAIN, says about the code.` : 'The whole change made in this conversation.'}\nThe last drawing was "${o.again.title}", on the level "${o.again.level || ''}". The person wants to see the same matter from a completely different side: choose another level of abstraction.`
      : o.frag
        ? `These words from message #${n}, in the light of everything around them:\n"${tkSafe(tkClip(o.frag, 3000))}"`
        : o.whole
          ? 'Everything this conversation changed in the code, as one story: what the person wanted, what the application does differently now, and what is still open.'
          : `Message #${n}, marked THE MESSAGE TO EXPLAIN: what it changed in the code, or what it proposes to change, and what follows from it for the application.`;
}

export { mapAsk, mapFigs, mapKeep }
