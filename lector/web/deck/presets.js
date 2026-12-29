/* scenes: a small language for moving pictures. Nodes on a 5×3 grid, then timed steps:
   go (a token travels along nodes), hit (a node changes state), mark (a badge on a node).
   Presets are ready scenes of well-known mechanisms; their labels are slots the lesson fills in its own language. */
const PRESETS = {
  'thread-pool': [
    'tasks:0,1:queue pool:2,1:gear t1:4,0:gear t2:4,1:gear t3:4,2:gear',
    { tasks: 'Tasks', pool: 'Thread pool', t1: 'Thread 1', t2: 'Thread 2', t3: 'Thread 3' },
    'tasks>pool>t1 1|tasks>pool>t2 2|tasks>pool>t3 3|t1>pool free !g|tasks>pool>t1 4',
  ],
  semaphore: [
    'a:0,0:gear b:0,1:gear c:0,2:gear sem:2,1:lock res:4,1:db',
    { a: 'Task A', b: 'Task B', c: 'Task C', sem: '2 slots', res: 'Resource' },
    '@sem 2|a>sem>res A|@sem 1|b>sem>res B|@sem 0|c>sem C +wait2|res>sem A !g|@sem 1|sem>res C',
  ],
  backpressure: [
    'fast:0,1:server buf:2,1:queue slow:4,1:gear',
    { fast: 'Producer', buf: 'Buffer', slow: 'Consumer', item: 'item', stop: 'slow down' },
    'fast>buf $item|@buf 1|fast>buf $item|@buf 2|fast>buf $item|@buf full|buf>fast $stop !r|buf>slow $item !g|@buf 2',
  ],
  'event-loop': [
    'stack:0,1:code loop:2,1:clock io:4,0:cloud cb:4,2:queue',
    { stack: 'Call stack', loop: 'Event loop', io: 'I/O', cb: 'Callbacks', task: 'fetch()', done: 'callback' },
    'stack>loop>io $task|@stack free|io>cb $done !g|cb>loop>stack $done !g|@stack ✓',
  ],
  debounce: [
    'keys:0,1:user timer:2,1:clock api:4,1:api',
    { keys: 'Typing', timer: '300 ms timer', api: 'Search API', q: '"cat"' },
    'keys>timer c|@timer reset|keys>timer ca|@timer reset|keys>timer cat|@timer 300 ms|timer>api $q !g|@api 1×',
  ],
  throttle: [
    'events:0,1:user gate:2,1:clock handler:4,1:gear',
    { events: 'Scroll events', gate: '1 per 100 ms', handler: 'Handler' },
    'events>gate>handler 1|events>gate 2 !r +back|events>gate 3 !r +back|events>gate>handler 4|@handler 2×',
  ],
  websocket: [
    'client:0,1:browser server:4,1:server',
    { client: 'Browser', server: 'Server', up: 'upgrade', m1: 'hello', m2: 'new price' },
    'client>server $up +back|@client open|@server open +and|client>server $m1|server>client $m2 !g|server>client $m2 !g',
  ],
  'long-polling': [
    'client:0,1:browser server:2,1:server data:4,1:db',
    { client: 'Client', server: 'Server holds it', data: 'Data', ask: 'anything new?', ans: 'answer' },
    'client>server $ask|@server waits|data>server $ans !g|server>client $ans !g|client>server $ask',
  ],
  'dns-lookup': [
    'pc:0,1:browser res:2,1:search root:4,0:cloud auth:4,2:server',
    { pc: 'Browser', res: 'Resolver', root: 'Root + TLD', auth: 'Name server', name: 'example.com', ip: '93.184…' },
    'pc>res $name|res>root $name|root>res ask .com !g|res>auth $name|auth>res $ip !g|res>pc $ip !g|@pc ✓',
  ],
  'tls-handshake': [
    'client:0,1:browser server:4,1:server ca:2,2:key',
    { client: 'Client', server: 'Server', ca: 'Certificate', hello: 'hello', cert: 'certificate', key: 'shared key' },
    'client>server $hello|server>client $cert !g|client>ca $cert|@ca ✓|client>server $key|@client locked|@server locked +and',
  ],
  'tcp-handshake': [
    'client:0,1:browser server:4,1:server',
    { client: 'Client', server: 'Server' },
    'client>server SYN|server>client SYN-ACK !g|client>server ACK|@client open|@server open +and',
  ],
  'oauth-login': [
    'user:0,1:user app:2,0:browser idp:4,1:key api:2,2:api',
    { user: 'User', app: 'App', idp: 'Identity provider', api: 'API', code: 'code', token: 'token' },
    'user>app log in|app>idp redirect|idp>app $code !g|app>idp $code|idp>app $token !g|app>api $token|@api ✓',
  ],
  'session-cookie': [
    'browser:0,1:browser server:2,1:server store:4,1:db',
    { browser: 'Browser', server: 'Server', store: 'Session store', login: 'login', cookie: 'cookie 9f2', user: 'Anna' },
    'browser>server $login|server>store $user|server>browser $cookie !g|browser>server>store $cookie|store>server $user !g|@server ✓',
  ],
  'api-gateway': [
    'client:0,1:user gw:2,1:lock a:4,0:api b:4,1:api c:4,2:api',
    { client: 'Client', gw: 'Gateway', a: 'Orders', b: 'Users', c: 'Billing', req: 'one request', res: 'one answer' },
    'client>gw $req|gw>a 1|gw>b 2 +and|gw>c 3 +and|a>gw 1 !g|b>gw 2 !g +and|c>gw 3 !g +and|gw>client $res !g',
  ],
  'service-discovery': [
    'svc:0,1:server reg:2,0:table inst:4,1:server',
    { svc: 'Service A', reg: 'Registry', inst: 'Service B', up: 'I am here', ask: 'where is B?', addr: '10.0.0.7' },
    'inst>reg $up|@reg ✓|svc>reg $ask|reg>svc $addr !g|svc>inst call|@inst ✓',
  ],
  sidecar: [
    'app:0,1:code car:2,1:gear net:4,1:cloud',
    { app: 'App', car: 'Sidecar', net: 'Network', call: 'call', tls: 'call + TLS' },
    'app>car $call|@car log|car>net $tls !g|net>car reply|car>app reply !g',
  ],
  'health-check': [
    'lb:0,1:gear a:4,0:server b:4,2:server',
    { lb: 'Load balancer', a: 'Server A', b: 'Server B', ping: 'alive?', req: 'request' },
    'lb>a $ping +back|@a ✓|lb>b $ping !r|@b ✗|#b r|lb>a $req !g|lb>a $req !g',
  ],
  'blue-green': [
    'users:0,1:user sw:2,1:gear blue:4,0:server green:4,2:server',
    { users: 'Users', sw: 'Switch', blue: 'v1', green: 'v2' },
    'users>sw>blue traffic|@green ready|@sw flip|users>sw>green traffic !g|@blue idle|users>sw>green traffic !g',
  ],
  'canary-release': [
    'users:0,1:user split:2,1:gear old:4,0:server fresh:4,2:server',
    { users: 'Users', split: 'Router', old: 'v1', fresh: 'v2', big: '95%', small: '5%' },
    'users>split 100%|split>old $big|split>fresh $small +and|@fresh ✓|split>old 50%|split>fresh 50% +and|@fresh ✓|split>fresh 100% !g',
  ],
  'rolling-update': [
    'ctl:0,1:gear a:4,0:server b:4,1:server c:4,2:server',
    { ctl: 'Deployer', a: 'Pod 1', b: 'Pod 2', c: 'Pod 3', ver: 'v2' },
    '@a v1|@b v1 +and|@c v1 +and|ctl>a $ver|@a v2|ctl>b $ver|@b v2|ctl>c $ver|@c v2',
  ],
  'feature-flag': [
    'user:0,1:user flag:2,1:key old:4,0:code fresh:4,2:code',
    { user: 'User', flag: 'Flag', old: 'Old path', fresh: 'New path' },
    '@flag off|user>flag>old request|@flag on|user>flag>fresh request !g|@fresh ✓',
  ],
  'ci-pipeline': [
    'push:0,1:code build:1.4,1:gear test:2.7,1:test prod:4,1:cloud',
    { push: 'Push', build: 'Build', test: 'Tests', prod: 'Deploy', item: 'commit' },
    'push>build $item|@build ✓|build>test $item|@test ✓|test>prod $item !g|@prod ✓',
  ],
  autoscaling: [
    'load:0,1:user mon:2,1:chart a:4,0:server b:4,1:server c:4,2:server',
    { load: 'Traffic', mon: 'CPU meter', a: 'Server 1', b: 'Server 2', c: 'Server 3' },
    'load>mon>a 40%|@mon 40%|load>mon>a 90% !r|@mon 90%|#b g|#c g +and|mon>b start !g|mon>c start !g +and|@mon 35%',
  ],
  'leader-election': [
    'a:0,1:server b:2,0:server c:4,1:server d:2,2:server',
    { a: 'Node A', b: 'Node B', c: 'Node C', d: 'Node D', vote: 'vote' },
    '@a leader|#a r|@a ✗|b>c vote for me|c>b $vote !g|b>d vote for me|d>b $vote !g|@b leader',
  ],
  quorum: [
    'client:0,1:user r1:4,0:db r2:4,1:db r3:4,2:db',
    { client: 'Client', r1: 'Replica 1', r2: 'Replica 2', r3: 'Replica 3', val: 'x = 5' },
    'client>r1 $val|client>r2 $val +and|client>r3 $val !r +and +wait|@r1 ✓|@r2 ✓ +and|r1>client ok !g|r2>client ok !g +and|@client 2 of 3',
  ],
  'write-ahead-log': [
    'app:0,1:server log:2,0:doc mem:2,2:cache disk:4,1:db',
    { app: 'App', log: 'Log', mem: 'Memory', disk: 'Data file', row: 'row' },
    'app>log $row|@log ✓|app>mem $row|log>app saved !g|mem>disk later|@disk ✓',
  ],
  'index-lookup': [
    'q:0,1:search ix:2,1:folder page:4,1:table',
    { q: 'Query', ix: 'Index', page: 'Data page', key: 'id = 42', ptr: 'page 7', row: 'row 42' },
    'q>ix $key|@ix ✓|ix>page $ptr|page>q $row !g|@q 2 reads',
  ],
  'full-scan': [
    'q:0,1:search p1:2,0:table p2:3,2:table p3:4,0:table',
    { q: 'Query', p1: 'Page 1', p2: 'Page 2', p3: 'Page 3', key: 'name = "Eva"' },
    'q>p1 $key +back|@p1 ✗|q>p2 $key +back|@p2 ✗|q>p3 $key|@p3 ✓|p3>q row !g',
  ],
  join: [
    'a:0,0:table b:0,2:table j:2,1:gear out:4,1:table',
    { a: 'Orders', b: 'Customers', j: 'JOIN', out: 'Result', l: 'order 7', r: 'Anna' },
    'a>j $l|b>j $r +and|@j match|j>out 7 · Anna !g|@out ✓',
  ],
  'materialized-view': [
    'src:0,1:db view:2,1:table user:4,1:user',
    { src: 'Tables', view: 'Stored view', user: 'Report', ref: 'refresh', q: 'query' },
    'src>view $ref|@view ✓|user>view $q +back|user>view $q +back|src>view $ref !g',
  ],
  'connection-pool': [
    'a:0,0:server b:0,2:server pool:2,1:queue db:4,1:db',
    { a: 'Request 1', b: 'Request 2', pool: 'Pool', db: 'Database', conn: 'connection' },
    '@pool 1 free|a>pool>db $conn|@pool 0 free|b>pool $conn +wait2|db>pool back !g|@pool 1 free|pool>db $conn',
  ],
  'optimistic-lock': [
    'a:0,0:user b:0,2:user row:4,1:table',
    { a: 'User A', b: 'User B', row: 'Row', v1: 'v1' },
    'row>a $v1|row>b $v1 +and|a>row save v1 !g|@row v2|b>row save v1 !r +back|@b retry',
  ],
  'two-phase-commit': [
    'co:0,1:gear a:4,0:db b:4,2:db',
    { co: 'Coordinator', a: 'Database A', b: 'Database B', p: 'prepare?', c: 'commit' },
    'co>a $p|co>b $p +and|a>co yes !g|b>co yes !g +and|co>a $c|co>b $c +and|@a ✓|@b ✓ +and',
  ],
  'change-data-capture': [
    'app:0,1:server db:1.4,1:db cdc:2.7,1:search bus:4,1:queue',
    { app: 'App', db: 'Database', cdc: 'Log reader', bus: 'Stream', row: 'UPDATE', ev: 'event' },
    'app>db $row|db>cdc log|cdc>bus $ev !g|@bus 1|app>db $row|db>cdc log|cdc>bus $ev !g|@bus 2',
  ],
  'lru-eviction': [
    'inn:0,1:doc cache:2,1:cache out:4,1:warn',
    { inn: 'New item', cache: 'Cache (3)', out: 'Evicted', fresh: 'D', old: 'A' },
    '@cache A B C|inn>cache $fresh|cache>out $old !r|@cache B C D|inn>cache B !g|@cache C D B',
  ],
  'cache-stampede': [
    'a:0,0:user b:0,1:user c:0,2:user cache:2,1:cache db:4,1:db',
    { a: 'Request 1', b: 'Request 2', c: 'Request 3', cache: 'Cache', db: 'Database' },
    '@cache expired|a>cache>db 1|b>cache>db 2 +and|c>cache>db 3 +and|#db r|@db overload',
  ],
  'write-through': [
    'app:0,1:server cache:2,1:cache db:4,1:db',
    { app: 'App', cache: 'Cache', db: 'Database', val: 'x = 5' },
    'app>cache $val|@cache ✓|cache>db $val|@db ✓|db>cache>app ok !g',
  ],
  'write-behind': [
    'app:0,1:server cache:2,1:cache db:4,1:db',
    { app: 'App', cache: 'Cache', db: 'Database', val: 'write', all: 'batch ×3' },
    'app>cache $val 1 +back|app>cache $val 2 +back|app>cache $val 3 +back|@cache 3|cache>db $all !g|@db ✓',
  ],
  'bloom-filter': [
    'q:0,1:search bf:2,1:table db:4,1:db',
    { q: 'Lookup', bf: 'Bloom filter', db: 'Database', no: '"zed"', yes: '"anna"' },
    'q>bf $no|@bf no|bf>q skip !g|q>bf $yes|@bf maybe|bf>db $yes|db>q found !g',
  ],
  'consistent-hashing': [
    'key:0,1:key ring:2,1:gear a:4,0:server b:4,1:server c:4,2:server',
    { key: 'Key', ring: 'Hash ring', a: 'Node A', b: 'Node B', c: 'Node C' },
    'key>ring>a user:7|key>ring>b user:12|key>ring>c user:3|#c r|@c ✗|key>ring>a user:3 !g',
  ],
  'hash-table': [
    'key:0,1:key fn:2,1:gear b0:4,0:folder b1:4,1:folder b2:4,2:folder',
    { key: 'Key', fn: 'hash()', b0: 'Bucket 0', b1: 'Bucket 1', b2: 'Bucket 2', k1: '"anna"', k2: '"tom"' },
    'key>fn $k1|@fn 1|fn>b1 $k1|key>fn $k2|@fn 1|fn>b1 $k2 !r|@b1 2',
  ],
  'linked-list': [
    'head:0,1:key a:1.4,1:doc b:2.7,1:doc c:4,1:doc',
    { head: 'Head', a: '12', b: '99', c: '37', find: '37?' },
    'head>a $find|@a ✗|a>b $find|@b ✗|b>c $find|@c ✓',
  ],
  'stack-push-pop': [
    'code:0,1:code top:4,0:doc mid:4,1:doc low:4,2:doc',
    { code: 'Program', top: 'Top', mid: 'Middle', low: 'Bottom' },
    'code>low push A|@low A|code>mid push B|@mid B|code>top push C|@top C|top>code pop C !g|mid>code pop B !g',
  ],
  'stack-and-heap': [
    'code:0,1:code st:2,0:table hp:4,2:folder',
    { code: 'Method', st: 'Stack', hp: 'Heap', val: 'int 5', ref: 'reference', obj: 'Order' },
    'code>st $val|@st 5|code>hp $obj|@hp ✓|code>st $ref|st>hp points to !g',
  ],
  recursion: [
    'a:0,0:code b:1.4,1:code c:2.7,1.5:code d:4,2:check',
    { a: 'fact(3)', b: 'fact(2)', c: 'fact(1)', d: 'base case' },
    'a>b 3 ×|b>c 2 ×|c>d 1|d>c 1 !g|c>b 1 !g|b>a 2 !g|@a 6',
  ],
  'binary-search': [
    'find:0,1:search lo:2,0:doc mid:3,1:doc hi:4,2:doc',
    { find: 'Find 42', lo: '1 – 49', mid: '50', hi: '51 – 99' },
    'find>mid 42 < 50|#hi r|@hi ✗|find>lo 42 > 25|@lo 26 – 49|find>lo 42 !g|@lo ✓',
  ],
  'map-reduce': [
    'inp:0,1:doc m1:2,0:gear m2:2,2:gear red:4,1:chart',
    { inp: 'Input', m1: 'Map 1', m2: 'Map 2', red: 'Reduce', p1: 'part 1', p2: 'part 2' },
    'inp>m1 $p1|inp>m2 $p2 +and|@m1 cat 2|@m2 cat 3 +and|m1>red 2 !g|m2>red 3 !g +and|@red cat 5',
  ],
  'stream-window': [
    'src:0,1:cloud win:2,1:clock out:4,1:chart',
    { src: 'Stream', win: '1 min window', out: 'Totals' },
    'src>win 3|@win 3|src>win 5|@win 8|src>win 2|@win 10|win>out 10 !g|@win 0|@out 10 +and',
  ],
  'lazy-loading': [
    'page:0,1:browser proxy:2,1:folder db:4,1:db',
    { page: 'Code', proxy: 'Placeholder', db: 'Database', use: 'order.Items' },
    'page>proxy order|@proxy empty|page>proxy $use|proxy>db load now|db>proxy 3 items !g|proxy>page 3 items !g',
  ],
  memoization: [
    'caller:0,1:code memo:2,1:table fn:4,1:gear',
    { caller: 'Caller', memo: 'Results table', fn: 'Slow function', arg: 'f(9)', res: '81' },
    'caller>memo $arg|@memo ✗|memo>fn $arg|fn>memo $res !g|memo>caller $res !g|caller>memo $arg !g +back|@memo ✓',
  ],
  observer: [
    'subj:0,1:doc o1:4,0:browser o2:4,1:browser o3:4,2:browser',
    { subj: 'Subject', o1: 'Observer 1', o2: 'Observer 2', o3: 'Observer 3', sub: 'subscribe', ev: 'changed' },
    'o1>subj $sub|o2>subj $sub +and|@subj 2|subj>o1 $ev !g|subj>o2 $ev !g +and|@o3 silent',
  ],
  factory: [
    'caller:0,1:code fac:2,1:gear a:4,0:doc b:4,2:doc',
    { caller: 'Caller', fac: 'Factory', a: 'PdfExport', b: 'CsvExport', k1: '"pdf"', k2: '"csv"' },
    'caller>fac $k1|fac>a new|a>caller object !g|caller>fac $k2|fac>b new|b>caller object !g',
  ],
  strategy: [
    'ctx:0,1:code iface:2,1:key a:4,0:gear b:4,2:gear',
    { ctx: 'Checkout', iface: 'IShipping', a: 'Courier', b: 'Locker', call: 'Price()' },
    'ctx>iface>a $call|a>ctx 12 € !g|@iface swap|ctx>iface>b $call|b>ctx 7 € !g',
  ],
  decorator: [
    'call:0,1:user log:1.4,1:doc cache:2.7,1:cache svc:4,1:server',
    { call: 'Caller', log: '+ logging', cache: '+ caching', svc: 'Service', m: 'Get()' },
    'call>log>cache>svc $m|svc>cache>log>call result !g|call>log>cache $m !g +back',
  ],
  adapter: [
    'mine:0,1:code ad:2,1:gear ext:4,1:cloud',
    { mine: 'Your code', ad: 'Adapter', ext: 'Old library', a: 'Send(mail)', b: 'SMTP_SND' },
    'mine>ad $a|@ad translate|ad>ext $b !g|ext>ad 0|ad>mine true !g',
  ],
  facade: [
    'app:0,1:user f:2,1:lock a:4,0:gear b:4,1:gear c:4,2:gear',
    { app: 'Caller', f: 'Facade', a: 'Stock', b: 'Payment', c: 'Mail', one: 'PlaceOrder()' },
    'app>f $one|f>a reserve|f>b charge|f>c confirm|f>app done !g',
  ],
  'unit-of-work': [
    'svc:0,1:code uow:2,1:table db:4,1:db',
    { svc: 'Service', uow: 'Unit of work', db: 'Database', a: 'add order', b: 'edit stock', all: '1 transaction' },
    'svc>uow $a|@uow 1|svc>uow $b|@uow 2|svc>uow save|uow>db $all !g|@db ✓',
  ],
  serialization: [
    'obj:0,1:gear json:2,1:doc net:4,1:cloud',
    { obj: 'Order object', json: 'JSON text', net: 'Wire', bytes: 'bytes' },
    'obj>json write|@json {…}|json>net $bytes|net>json $bytes !g|json>obj read !g|@obj ✓',
  ],
  validation: [
    'inp:0,1:user val:2,1:check svc:4,1:server',
    { inp: 'Form', val: 'Validator', svc: 'Service', bad: 'age: −3', good: 'age: 30' },
    'inp>val $bad !r +back|@val ✗|inp>val>svc $good !g|@val ✓|@svc ✓',
  ],
  authorization: [
    'user:0,1:user pol:2,1:lock doc:4,0:doc adm:4,2:folder',
    { user: 'User (reader)', pol: 'Policy', doc: 'Report', adm: 'Admin panel' },
    'user>pol>doc read|@doc ✓|user>pol>adm delete !r +back|@pol 403',
  ],
  encryption: [
    'plain:0,1:doc lock:2,0:key wire:2,2:cloud out:4,1:doc',
    { plain: 'Plain text', lock: 'Key', wire: 'Network', out: 'Receiver', msg: '"hi"', enc: 'x9#q' },
    'plain>lock $msg|@lock encrypt|lock>wire $enc|wire>out $enc|@out x9#q|lock>out key|@out hi',
  ],
  'digital-signature': [
    'send:0,1:user hash:2,0:gear sig:2,2:key recv:4,1:check',
    { send: 'Sender', hash: 'Hash', sig: 'Signature', recv: 'Receiver', doc: 'document' },
    'send>hash $doc|hash>sig a91f|send>recv $doc|sig>recv signature +and|@recv a91f|@recv ✓',
  ],
  'password-hashing': [
    'user:0,1:user hash:2,1:gear db:4,1:db',
    { user: 'User', hash: 'Hash + salt', db: 'Users table', pw: 'password', h: '$2b$…' },
    'user>hash $pw|hash>db $h|@db ✓|user>hash $pw|hash>db $h !g|@hash match',
  ],
  cors: [
    'page:0,1:browser api:4,1:api',
    { page: 'shop.com page', api: 'api.com', pre: 'OPTIONS', req: 'GET', ok: 'allow shop.com' },
    'page>api $pre|api>page $ok !g|@page ✓|page>api $req|api>page data !g',
  ],
  'git-merge': [
    'main:0,0:code feat:0,2:code merge:4,1:check',
    { main: 'main', feat: 'feature', merge: 'merge commit', a: '3 commits', b: '2 commits' },
    'main>merge $a|feat>merge $b +and|@merge conflict|#merge r|@merge ✓',
  ],
  'code-review': [
    'dev:0,1:user pr:2,1:doc rev:4,1:user',
    { dev: 'Author', pr: 'Pull request', rev: 'Reviewer', ch: 'change', note: '2 comments' },
    'dev>pr $ch|pr>rev $ch|rev>pr $note !r|dev>pr fix|rev>pr approve !g|@pr ✓',
  ],
  attention: [
    'w1:0,0:doc w2:0,1:doc w3:0,2:doc out:4,1:vector',
    { w1: 'cat', w2: 'sat', w3: 'mat', out: '"it"' },
    'w1>out 0.8|w2>out 0.1 +and|w3>out 0.1 +and|#w1 g|@w1 80%|@out cat',
  ],
  'embedding-search': [
    'q:0,1:search emb:2,1:vector d1:4,0:doc d2:4,1:doc d3:4,2:doc',
    { q: 'Question', emb: 'Embedding', d1: 'Text A', d2: 'Text B', d3: 'Text C' },
    'q>emb "refund?"|@emb [0.2, …]|emb>d1 0.91|emb>d2 0.40 +and|emb>d3 0.12 +and|@d1 ✓|d1>q Text A !g',
  ],
  'kv-cache': [
    'tok:0,1:chat model:2,1:model kv:4,1:cache',
    { tok: 'New token', model: 'Model', kv: 'KV cache' },
    'tok>model>kv 1|@kv 1|tok>model>kv 2|@kv 2|kv>model reuse !g|model>tok next !g',
  ],
  'speculative-decoding': [
    'small:0,1:gear big:2,1:model out:4,1:doc',
    { small: 'Small model', big: 'Large model', out: 'Text', guess: '4 guesses' },
    'small>big $guess|@big checks|big>out 3 ok !g|big>small 1 wrong !r|@out +3',
  ],
  'mixture-of-experts': [
    'tok:0,1:chat router:2,1:gear e1:4,0:model e2:4,1:model e3:4,2:model',
    { tok: 'Token', router: 'Router', e1: 'Expert 1', e2: 'Expert 2', e3: 'Expert 3' },
    'tok>router "sum"|router>e1 0.7|router>e3 0.3 +and|@e2 off|e1>tok part !g|e3>tok part !g +and',
  ],
  'agent-loop': [
    'task:0,1:user llm:2,1:model tool:4,0:gear obs:4,2:doc',
    { task: 'Task', llm: 'Model', tool: 'Tool', obs: 'Result', act: 'action', see: 'observation' },
    'task>llm goal|llm>tool $act|tool>obs output|obs>llm $see !g|llm>tool $act|tool>obs output|obs>llm $see !g|llm>task answer !g',
  ],
  'multi-agent': [
    'lead:0,1:model a:2,0:model b:2,2:model out:4,1:doc',
    { lead: 'Lead agent', a: 'Researcher', b: 'Coder', out: 'Report' },
    'lead>a find|lead>b build +and|@a ✓|@b ✓ +and|a>out notes !g|b>out code !g +and|out>lead done !g',
  ],
  'agent-memory': [
    'chat:0,1:chat model:2,1:model mem:4,1:folder',
    { chat: 'Chat', model: 'Assistant', mem: 'Memory', fact: 'likes tea' },
    'chat>model $fact|model>mem $fact|@mem 1|chat>model order drink|mem>model $fact !g|model>chat tea? !g',
  ],
  backpropagation: [
    'inp:0,1:doc h:1.4,1:model out:2.7,1:model loss:4,1:chart',
    { inp: 'Input', h: 'Layer 1', out: 'Layer 2', loss: 'Loss' },
    'inp>h>out>loss forward|@loss 0.9|loss>out gradient !r|@out updated|out>h gradient !r|@h updated|@loss 0.6',
  ],
  'gradient-descent': [
    'w0:0,0:warn w1:1.4,1:gear w2:2.7,1.6:gear w3:4,2:check',
    { w0: 'loss 9.0', w1: 'loss 4.1', w2: 'loss 1.2', w3: 'minimum' },
    'w0>w1 step|w1>w2 step|w2>w3 small step !g|@w3 ✓',
  ],
  distillation: [
    'data:0,1:doc big:2,0:model small:2,2:model use:4,2:user',
    { data: 'Questions', big: 'Teacher', small: 'Student', use: 'Phone', soft: 'answers' },
    'data>big prompt|big>small $soft !g|data>small prompt|@small learns|small>use fast !g|@use ✓',
  ],
  lora: [
    'base:0,0:model src:0,2:doc ad:2,2:key out:4,1:model',
    { base: 'Frozen model', ad: 'Small adapter', out: 'Adapted model', ex: 'examples', src: 'Data' },
    '@base frozen|src>ad $ex|@ad learns|ad>out + weights|base>out same weights +and|@out ✓',
  ],
  'human-feedback': [
    'model:0,1:model a:2,0:doc b:2,2:doc human:4,1:user',
    { model: 'Model', a: 'Answer A', b: 'Answer B', human: 'Human', pick: 'A is better' },
    'model>a try|model>b try +and|a>human A|b>human B +and|@a ✓|@b ✗ +and|human>model $pick !g',
  ],
  'context-window': [
    'old:0,0:chat fresh:0,2:chat win:2,1:browser model:4,1:model',
    { old: 'Old messages', fresh: 'New messages', win: 'Window', model: 'Model' },
    'old>win 90k|@win 90%|fresh>win 20k|@win full|win>old dropped !r|win>model newest !g|@model ✓',
  ],
  'structured-output': [
    'prompt:0,1:chat model:2,1:model schema:2,2:doc app:4,1:code',
    { prompt: 'Prompt', model: 'Model', schema: 'Schema', app: 'Your code' },
    'prompt>model ask|schema>model fields +and|model>app {"age": 30} !g|@app ✓',
  ],
  'human-in-the-loop': [
    'agent:0,1:model gate:2,1:lock human:2,2:user act:4,1:gear',
    { agent: 'Agent', gate: 'Approval', human: 'Human', act: 'Delete files' },
    'agent>gate plan +wait2|gate>human ok?|human>gate yes !g|gate>act run !g|@act ✓',
  ],
  'virtual-dom': [
    'state:0,1:gear vd:2,1:code dom:4,1:browser',
    { state: 'State', vd: 'Virtual tree', dom: 'Page', ch: 'count = 2', patch: '1 text node' },
    'state>vd $ch|@vd compare|vd>dom $patch !g|@dom ✓',
  ],
  'state-store': [
    'ui:0,1:browser act:2,0:msg store:4,1:db',
    { ui: 'Component', act: 'Action', store: 'Store', click: 'add item', st: 'new state' },
    'ui>act $click|act>store $click|@store 1 item|store>ui $st !g|@ui 1',
  ],
  'service-worker': [
    'page:0,1:browser sw:2,1:gear net:4,0:cloud cache:4,2:cache',
    { page: 'Page', sw: 'Service worker', net: 'Network', cache: 'Offline cache', f: 'app.js' },
    'page>sw $f|sw>net $f !r|@net offline|sw>cache $f|cache>sw $f !g|sw>page $f !g|@page ✓',
  ],
  compiler: [
    'src:0,1:code lex:1.4,1:search ir:2.7,1:gear bin:4,1:server',
    { src: 'Source', lex: 'Parser', ir: 'Optimizer', bin: 'Machine code' },
    'src>lex text|@lex tree|lex>ir tree|@ir shorter|ir>bin 0101 !g|@bin ✓',
  ],
  jit: [
    'il:0,1:doc jit:2,1:gear cpu:4,1:server',
    { il: 'Bytecode', jit: 'JIT', cpu: 'CPU', m: 'Sum()' },
    'il>jit $m|@jit compile|jit>cpu native|il>jit $m|@jit ready|jit>cpu native !g|@cpu fast',
  ],
  'virtual-memory': [
    'prog:0,1:code tab:2,1:table ram:4,0:cache disk:4,2:db',
    { prog: 'Program', tab: 'Page table', ram: 'RAM', disk: 'Disk', a: 'address' },
    'prog>tab>ram $a|ram>prog data !g|prog>tab $a|@tab fault|disk>ram page !r|tab>ram $a|ram>prog data !g',
  ],
  'context-switch': [
    'a:0,0:gear b:0,2:gear cpu:2,1:server save:4,1:folder',
    { a: 'Process A', b: 'Process B', cpu: 'CPU', save: 'Saved state' },
    'a>cpu run|@cpu A|cpu>save A state|@save A|b>cpu run|@cpu B|save>cpu A state !g|@cpu A',
  ],
  'cpu-cache': [
    'cpu:0,1:gear l1:1.4,1:cache l2:2.7,1:cache ram:4,1:db',
    { cpu: 'CPU', l1: 'L1 · 1 ns', l2: 'L2 · 4 ns', ram: 'RAM · 100 ns', a: 'read x' },
    'cpu>l1 $a|@l1 ✗|l1>l2 $a|@l2 ✗|l2>ram $a|ram>l2>l1>cpu x = 5 !g|cpu>l1 $a !g +back',
  ],
  'cache-aside': [
    'app:0,1:server cache:4,0:cache db:4,2:db',
    { app: 'App', cache: 'Cache', db: 'Database', item: 'get key', data: 'value' },
    'app>cache $item|@cache ✗|app>db $item|db>app $data !g|app>cache $data !g|@cache ✓',
  ],
  'request-response': [
    'client:0,1:browser server:2,1:server db:4,1:db',
    { client: 'Browser', server: 'Server', db: 'Database', req: 'request', res: 'response' },
    'client>server>db $req|db>server>client $res !g',
  ],
  'load-balancer': [
    'client:0,1:user lb:2,1:gear s1:4,0:server s2:4,1:server s3:4,2:server',
    { client: 'Clients', lb: 'Load balancer', s1: 'Server 1', s2: 'Server 2', s3: 'Server 3' },
    'client>lb>s1 1|client>lb>s2 2|client>lb>s3 3|client>lb>s1 4',
  ],
  'rate-limit': [
    'client:0,1:user limiter:2,1:clock api:4,1:api',
    { client: 'Client', limiter: 'Limiter', api: 'API', req: 'request' },
    '@limiter 2|client>limiter>api $req|@limiter 1|client>limiter>api $req|@limiter 0|client>limiter 429 !r +back|#limiter r',
  ],
  'circuit-breaker': [
    'svc:0,1:server breaker:2,1:warn dep:4,1:cloud',
    { svc: 'Service', breaker: 'Breaker', dep: 'Dependency', req: 'call', open: 'open' },
    'svc>breaker>dep $req|@dep ✗|svc>breaker>dep $req|@dep ✗|#breaker r|@breaker $open|svc>breaker ✗ !r +back',
  ],
  'retry-dead-letter': [
    'queue:0,1:queue consumer:2,1:gear dlq:4,2:warn',
    { queue: 'Queue', consumer: 'Consumer', dlq: 'Dead letters', msg: 'message' },
    'queue>consumer $msg|@consumer 1✗|queue>consumer $msg|@consumer 2✗|queue>consumer $msg|@consumer 3✗|consumer>dlq $msg !r|@dlq 1',
  ],
  outbox: [
    'api:0,1:api db:2,0:db outbox:2,2:table relay:4,2:gear bus:4,0:queue',
    { api: 'API', db: 'Orders', outbox: 'Outbox', relay: 'Relay', bus: 'Bus', item: 'order', event: 'event' },
    'api>db $item|api>outbox $event +and|@db ✓|@outbox ✓ +and|outbox>relay>bus $event !g',
  ],
  saga: [
    'orch:0,1:gear a:4,0:server b:4,1:server c:4,2:server',
    { orch: 'Saga', a: 'Payment', b: 'Stock', c: 'Shipping', undo: 'undo' },
    'orch>a 1|@a ✓|orch>b 2|@b ✓|orch>c 3|@c ✗|orch>b $undo !r|@b ↩|orch>a $undo !r|@a ↩',
  ],
  'competing-consumers': [
    'queue:0,1:queue w1:4,0:gear w2:4,1:gear w3:4,2:gear',
    { queue: 'Queue', w1: 'Worker 1', w2: 'Worker 2', w3: 'Worker 3' },
    'queue>w1 1|queue>w2 2 +and|queue>w3 3 +and|queue>w1 4|queue>w2 5 +and',
  ],
  'pub-sub': [
    'pub:0,1:api bus:2,1:queue s1:4,0:server s2:4,1:server s3:4,2:server',
    { pub: 'Publisher', bus: 'Bus', s1: 'Search', s2: 'Mail', s3: 'Audit', event: 'event' },
    'pub>bus $event|bus>s1 $event|bus>s2 $event +and|bus>s3 $event +and|@s1 ✓|@s2 ✓ +and|@s3 ✓ +and',
  ],
  idempotency: [
    'client:0,1:user api:2,1:api keys:2,0:key db:4,1:db',
    { client: 'Client', api: 'API', keys: 'Keys', db: 'Database', key: 'key 7f3', res: 'saved' },
    'client>api>db $key|@db 1|api>keys $key +and|client>api $key|api>keys $key !g +back|@keys ✓|api>client $res !g',
  ],
  cqrs: [
    'user:0,1:user write:2,0:db bus:4,1:queue read:2,2:db',
    { user: 'User', write: 'Write model', bus: 'Events', read: 'Read model', cmd: 'command', event: 'event', query: 'query' },
    'user>write $cmd|write>bus>read $event|@read ✓|user>read $query !g +back',
  ],
  'event-sourcing': [
    'app:0,1:server log:2,1:table state:4,1:doc',
    { app: 'App', log: 'Event log', state: 'State', event: 'event', replay: 'replay' },
    'app>log $event|@log 1|app>log $event|@log 2|app>log $event|@log 3|log>state $replay !g|@state ✓',
  ],
  'dependency-injection': [
    'container:0,1:gear ctrl:2,0:code svc:4,0:code repo:4,2:code dbc:2,2:db',
    { container: 'Container', ctrl: 'Controller', svc: 'Service', repo: 'Repository', dbc: 'DbContext', need: 'needs' },
    'container>ctrl $need|ctrl>svc $need|svc>repo $need|repo>dbc $need|@dbc ✓|@repo ✓|@svc ✓|@ctrl ✓',
  ],
  'async-await': [
    'r1:0,0:user r2:0,2:user thread:2,1:gear io:4,1:db',
    { r1: 'Request 1', r2: 'Request 2', thread: 'Thread', io: 'Database', await: 'await', done: 'done' },
    'r1>thread 1|thread>io $await|r2>thread 2|thread>r2 2 !g|io>thread $done !g|thread>r1 1 !g',
  ],
  deadlock: [
    't1:0,0:gear t2:0,2:gear a:4,0:lock b:4,2:lock',
    { t1: 'Thread 1', t2: 'Thread 2', a: 'Lock A', b: 'Lock B' },
    't1>a 1|@a 1|t2>b 2 +and|@b 2 +and|t1>b 1 !r +wait|t2>a 2 !r +wait +and|@t1 ⏳|@t2 ⏳ +and',
  ],
  'race-condition': [
    't1:0,0:gear t2:0,2:gear counter:4,1:table',
    { t1: 'Thread 1', t2: 'Thread 2', counter: 'counter' },
    '@counter 5|counter>t1 5|counter>t2 5 +and|t1>counter 6|t2>counter 6 +and|@counter 6≠7|#counter r',
  ],
  mutex: [
    't1:0,0:gear t2:0,2:gear lock:2,1:lock res:4,1:db',
    { t1: 'Thread 1', t2: 'Thread 2', lock: 'lock', res: 'Resource' },
    't1>lock>res 1|t2>lock 2 +wait2 +and|res>lock>t1 1 !g|lock>res 2|res>lock>t2 2 !g',
  ],
  pagination: [
    'client:0,1:browser api:4,1:api',
    { client: 'Client', api: 'API', page: 'page', rows: '20 rows' },
    'client>api $page 1|api>client $rows !g|@client 20|client>api $page 2|api>client $rows !g|@client 40|client>api $page 3|api>client $rows !g|@client 60',
  ],
  sharding: [
    'router:0,1:gear s1:4,0:db s2:4,1:db s3:4,2:db',
    { router: 'Router', s1: 'Shard 1', s2: 'Shard 2', s3: 'Shard 3' },
    'router>s2 id 7|router>s1 id 12|router>s3 id 3|router>s2 id 25',
  ],
  replication: [
    'client:0,1:user primary:2,1:db r1:4,0:db r2:4,2:db',
    { client: 'App', primary: 'Primary', r1: 'Replica 1', r2: 'Replica 2', write: 'write', read: 'read' },
    'client>primary $write|@primary ✓|primary>r1 $write|primary>r2 $write +and|@r1 ✓|@r2 ✓ +and|client>r1 $read !g +back',
  ],
  cdn: [
    'user:0,1:user edge:2,1:cloud origin:4,1:server',
    { user: 'User', edge: 'CDN edge', origin: 'Origin', file: 'image' },
    'user>edge>origin $file|origin>edge>user $file !g|@edge ✓|user>edge $file !g +back',
  ],
  'jwt-auth': [
    'user:0,1:user auth:4,0:key api:4,2:api',
    { user: 'User', auth: 'Auth server', api: 'API', login: 'login', token: 'JWT', data: 'data' },
    'user>auth $login|auth>user $token !g|user>api $token|@api ✓|api>user $data !g',
  ],
  webhook: ['provider:0,1:cloud app:4,1:api', { provider: 'Provider', app: 'Your API', event: 'event' }, 'provider>app $event|@app ✓|app>provider 200 !g'],
  polling: [
    'client:0,1:browser server:4,1:server',
    { client: 'Client', server: 'Server', data: 'data' },
    'client>server ? +back|client>server ? +back|client>server ?|server>client $data !g',
  ],
  'garbage-collection': [
    'root:0,1:folder a:2,0:doc b:4,0:doc c:3,2:doc',
    { root: 'Roots', a: 'Order', b: 'Items', c: 'Old cart', mark: 'reach' },
    'root>a>b $mark|@a ✓|@b ✓ +and|#c r|@c ✗',
  ],
  'change-tracking': [
    'code:0,1:code ctx:2,1:table db:4,1:db',
    { code: 'Your code', ctx: 'DbContext', db: 'Database', change: 'Name = "X"', state: 'Modified', sql: 'UPDATE' },
    'code>ctx $change|@ctx $state|ctx>db $sql|@db ✓',
  ],
  'n-plus-one': ['app:0,1:server db:4,1:db', { app: 'App', db: 'Database' }, 'app>db 1 +back|app>db +1 +back|app>db +1 +back|app>db +1 +back|@app N+1|#app r'],
  transaction: [
    'app:0,1:server a:4,0:db b:4,2:db',
    { app: 'App', a: 'Account A', b: 'Account B', debit: '−100', credit: '+100', undo: 'rollback' },
    'app>a $debit|@a ✓|app>b $credit|@b ✗|#b r|app>a $undo !r|@a ↩',
  ],
  'background-job': [
    'timer:0,1:clock job:2,1:gear db:4,1:db',
    { timer: 'Timer', job: 'Job', db: 'Database', tick: 'tick', item: 'cleanup' },
    'timer>job $tick|job>db $item|@db 1|timer>job $tick|job>db $item|@db 2',
  ],
  routing: [
    'client:0,1:browser router:2,1:gear e1:4,0:code e2:4,1:code e3:4,2:code',
    { client: 'Client', router: 'Router', e1: 'GET /orders', e2: 'GET /users', e3: 'POST /users', route: 'GET /users' },
    'client>router>e2 $route|@e2 ✓|e2>router>client 200 !g',
  ],
  'config-layers': [
    's1:0,0:doc s2:0,1:gear s3:0,2:key opt:4,1:code',
    { s1: 'appsettings', s2: 'Environment', s3: 'Secrets', opt: 'IOptions' },
    's1>opt 1|s2>opt 2|s3>opt 3|@opt ✓',
  ],
  rag: [
    'user:0,1:user embed:2,0:vector vdb:4,0:db llm:3,2:model',
    { user: 'User', embed: 'Embedding', vdb: 'Vector DB', llm: 'LLM', q: 'question', chunks: '3 chunks', answer: 'answer' },
    'user>embed>vdb $q|vdb>llm $chunks !g|user>llm $q +and|llm>user $answer !g',
  ],
  tokenizer: [
    'text:0,1:doc tok:2,1:gear model:4,1:model',
    { text: 'Text', tok: 'Tokenizer', model: 'Model', input: '"Hello world"', ids: '[15496, 995]' },
    'text>tok $input|tok>model $ids !g|@model ✓',
  ],
  'next-token': [
    'prompt:0,1:doc model:4,1:model',
    { prompt: 'Prompt', model: 'LLM', text: 'context', tok: '+ token' },
    'prompt>model $text|model>prompt $tok !g|@prompt 1|prompt>model $text|model>prompt $tok !g|@prompt 2|prompt>model $text|model>prompt $tok !g|@prompt 3',
  ],
  'tool-calling': [
    'model:0,1:model app:2,1:server tool:4,1:gear',
    { model: 'LLM', app: 'App', tool: 'Tool', call: 'tool call', args: 'city=Rome', result: 'result' },
    'model>app $call|app>tool $args|tool>app>model $result !g|@model ✓',
  ],
  reranking: [
    'ret:0,1:search rr:2,1:chart llm:4,1:model',
    { ret: 'Retriever', rr: 'Reranker', llm: 'LLM', many: '50 docs', few: 'top 5' },
    'ret>rr $many|@rr $few|rr>llm $few !g',
  ],
  batching: [
    'r1:0,0:user r2:0,1:user r3:0,2:user batcher:2,1:queue gpu:4,1:model',
    { r1: 'Request 1', r2: 'Request 2', r3: 'Request 3', batcher: 'Batcher', gpu: 'GPU', batch: 'batch ×3' },
    'r1>batcher 1|r2>batcher 2 +and|r3>batcher 3 +and|batcher>gpu $batch|@gpu ✓',
  ],
  streaming: [
    'llm:0,1:model client:4,1:browser',
    { llm: 'LLM', client: 'Client', p1: 'Hel', p2: 'lo', p3: ' wor', p4: 'ld!' },
    'llm>client $p1|llm>client $p2|llm>client $p3|llm>client $p4|@client ✓',
  ],
  'prompt-cache': [
    'app:0,1:server cache:2,1:cache llm:4,1:model',
    { app: 'App', cache: 'Prompt cache', llm: 'LLM', prefix: 'prefix', fast: 'fast' },
    'app>cache>llm $prefix|@cache ✓|app>cache $prefix !g +back|@app $fast',
  ],
  mcp: [
    'host:0,1:chat server:2,1:server tool:4,1:gear',
    { host: 'Claude', server: 'MCP server', tool: 'Tool', list: 'tools/list', tools: '3 tools', call: 'call', result: 'result' },
    'host>server $list|server>host $tools !g|host>server>tool $call|tool>server>host $result !g',
  ],
  'fine-tuning': [
    'base:0,0:model data:0,2:doc train:2,1:gear tuned:4,1:model',
    { base: 'Base model', data: 'Examples', train: 'Training', tuned: 'Tuned model', w: 'weights', ex: '1000 pairs' },
    'base>train $w|data>train $ex +and|train>tuned $w !g|@tuned ✓',
  ],
  guardrails: [
    'user:0,0:user inf:2,0:lock llm:4,0:model outf:4,2:lock out:2,2:chat',
    { user: 'User', inf: 'Input check', llm: 'LLM', outf: 'Output check', out: 'Answer', q: 'question', a: 'answer', bad: 'injection' },
    'user>inf>llm $q|llm>outf>out $a !g|@outf ✓|user>inf $bad !r +back|@inf ✗',
  ],
  'before-after': ['before:0,1:doc after:4,1:doc', { before: 'Before', after: 'After', old: 'old', now: 'now' }, '@before $old|#before r|before>after $now !g|@after ✓'],
  'request-path': [
    'client:0,1:browser api:2,1:endpoint svc:4,1:code',
    { client: 'Client', api: 'Endpoint', svc: 'Service', req: 'request' },
    'client>api>svc $req|@svc ✓',
  ],
  'message-consumer': ['api:0,1:api bus:2,1:queue worker:4,1:consumer', { api: 'API', bus: 'Bus', worker: 'Consumer', msg: 'message' }, 'api>bus>worker $msg|@worker ✓'],
  'state-change': ['order:0,1:doc next:4,1:doc', { order: 'Order', next: 'Order', from: 'Open', to: 'Cancelled' }, '@order $from|order>next $to !g|@next $to|#next g'],
  'missing-migration': [
    'entity:0,1:table db:4,1:db',
    { entity: 'Entity', db: 'Database', change: 'new field', gap: 'no migr.' },
    'entity>db $change|@db ✗|#db r|@entity $gap',
  ],
  'covering-test': ['test:0,1:test code:4,1:code', { test: 'Test', code: 'Change', run: 'covers' }, 'test>code $run|@code ✓|@test ✓'],
  'risk-line': ['line:0,1:code risk:4,1:warn', { line: 'Cited line', risk: 'Risk', why: 'breaks' }, 'line>risk $why !r|@risk ✗|#risk r'],
};
const PRESET_NAMES = Object.keys(PRESETS);

export { PRESETS, PRESET_NAMES }
