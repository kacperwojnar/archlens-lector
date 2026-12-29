/* What somebody pastes to begin with: whether it is a change, a conversation, or notes. */
const isDiff = src => /^(diff --git |@@ -\d|--- a\/|\+\+\+ b\/)/m.test(String(src || ''));

function tkParse(s) {
  const re = /^\s*(?:#{1,4}\s*|\*\*|>\s*)?(user|human|you|ja|ty|me|użytkownik|assistant|claude|agent|ai|cursor|chatgpt|gpt|gemini)(?:\*\*)?\s*(?::|：|$)(?:\*\*)?\s*/i,
    out = [];
  let c = null;
  for (const l of s.replace(/\r/g, '').split('\n')) {
    const m = re.exec(l);
    if (m) {
      c = { role: /^(user|human|you|ja|ty|me|użytkownik)$/i.test(m[1]) ? 'user' : 'assistant', b: [l.slice(m[0].length)] };
      out.push(c);
    } else {
      if (!c) {
        c = { role: 'assistant', b: [] };
        out.push(c);
      }
      c.b.push(l);
    }
  }
  return out
    .map(x => ({ role: x.role, text: x.b.join('\n').trim() }))
    .filter(x => x.text)
    .map((x, n) => ({ id: 't' + n, n, role: x.role, text: x.text.slice(0, 120000), tools: [] }));
}

const NWCODE =
  /[{}]\s*$|(?:=|\w\([^)\n]*\)|->|::)[^\n]*;\s*$|=>|^\s*(def|class|function|import|using|namespace|public|private|internal|const|let|var|return|select|insert|update|create table|fn|func|package|<\w+[ >])\b/im;
function nwKind(q) {
  const s = q.trim();
  if (!s) return '';
  if (isDiff(s) || (/^\+\s*\S/m.test(s) && /^-\s*\S/m.test(s) && !/^-\s*\S/.test(s.replace(/^[+-].*$/gm, '').trim() || ' ') && /^[+-].*[;{}()=]/m.test(s))) return 'diff';
  const ts = tkParse(s);
  if (ts.length > 1 || (ts[0] && /^\s*(?:\*\*)?(user|human|you|ja|ty|assistant|claude|agent|cursor|chatgpt|gemini)(?:\*\*)?\s*:/i.test(s))) return 'talk';
  if (NWCODE.test(s) || /^\/\/ File: /m.test(s)) return 'code';
  return s.length > 220 || /\n\s*\n/.test(s) ? 'reply' : 'topic';
}
const NWEX = {
  pl: {
    talk: 'Ty: Dlaczego test koszyka pada tylko na CI?\nClaude: Test liczy datę w strefie serwera. Na CI jest już jutro, więc promocja wygasa.',
    code: 'def refund(self, order):\n    return self.api.post("/refunds", order.number)',
    diff: '-  self.gateway.refund(order)\n+  self.gateway.refund(order, key=order.number)',
    topic: 'Czym jest idempotencja?',
  },
  en: {
    talk: 'You: Why does the basket test fail only on CI?\nClaude: The test reads the date in the time zone of the server. On CI it is already tomorrow, so the offer has expired.',
    code: 'def refund(self, order):\n    return self.api.post("/refunds", order.number)',
    diff: '-  self.gateway.refund(order)\n+  self.gateway.refund(order, key=order.number)',
    topic: 'What is idempotency?',
  },
};

const NWPROJ =
    /\b(?:projek(?!tow\w)\w*|projects?|repo(?:zytori\w*|sitory)?|codebase)\b|\b(?:ta|te|tej|tym|ten|moj\w*|nasz\w*|this|my|our) (?:aplikacj\w*|app|application|kod\w*|code|system\w*)\b/,
  NWNOT = /zarzadza|management|kierownik|manager/;

export { NWEX, NWNOT, NWPROJ, isDiff, nwKind, tkParse }
