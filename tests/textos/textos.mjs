// No text of Aurora leaves its frame, on either TV (Tony, 2026-12-26: «que ningún texto salga de ningún recuadro»).
// Opens the whole app as tools/webapp.py makes it, goes through every screen of the two TVs with today's real numbers (from the
// Razer) and with made-up extremes (datos.mjs), and measures each text (mide.js). tools/textos.py runs it before any package.
//   node tests/textos/textos.mjs [--repo <tree to test>] [--tele sala|cuarto] [--solo <regex of data or screens>] [--fotos <folder>] [--a-la-vez 8] [--rompe]
// --rompe takes the lines out of the itch.io card, on purpose: then it has to fail (tools/textos.py checks that it does).
// Needs ToroHuar's Dashboard next door (Playwright and the made-up kitchen): AURORA_DASHBOARD, or ~/dev/Dashboard ToroHuar.
import { createRequire } from 'node:module'; import { execFileSync, spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { EXTREMOS, CLIMA, MANANA, APPS, ENTRADAS, receta, nota } from './datos.mjs';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const aqui = fileURLToPath(new URL('.', import.meta.url)), casa = path.resolve(aqui, '../..'), repo = path.resolve(arg('repo', casa)), fotos = arg('fotos'), SOLO = new RegExp(arg('solo', '.'), 'i');
const panel = process.env.AURORA_DASHBOARD || path.join(os.homedir(), 'dev', 'Dashboard ToroHuar'), cocina = path.join(panel, 'maquetas', 'despensa-teles');
if (!fs.existsSync(path.join(cocina, 'falsa.js'))) { console.error(`No encuentro el Dashboard en ${panel} (AURORA_DASHBOARD).`); process.exit(2); }
const { chromium } = createRequire(path.join(panel, 'package.json'))('@playwright/test');
if (fotos) fs.mkdirSync(fotos, { recursive: true });

// ---- several at once: each process takes its share of the work (--parte k/n), and this one only adds them up
const [K, N] = (arg('parte', '0/1')).split('/').map(Number); const hija = process.argv.includes('--parte');
// ---- today's numbers: kept out of git, for when the Razer doesn't answer
const guarda = path.join(casa, 'aurora.local', 'textos'), reales = {};
for (const t of ['sala', 'cuarto']) {
  const f = path.join(guarda, t + '.json');
  if (!hija) try { const r = await fetch(`${process.env.AURORA_TV || 'http://192.168.100.17:8792'}/tv/${t}.json`, { signal: AbortSignal.timeout(8000) }); const j = await r.json(); if (!j.redes) throw 0; fs.mkdirSync(guarda, { recursive: true }); fs.writeFileSync(f, JSON.stringify(j)); } catch { console.log(`(la Razer no contesta: ${t} va con los últimos datos guardados)`); }
  if (!fs.existsSync(f)) { console.error(`Sin datos reales de ${t}: la Razer no contesta y no hay guardados.`); process.exit(2); }
  reales[t] = JSON.parse(fs.readFileSync(f, 'utf8'));
}

if (!hija) {
  const n = +arg('a-la-vez', 8), t0 = Date.now(), suma = [0, 0, 0]; let falla = 0;
  await Promise.all([...Array(n).keys()].map((k) => new Promise((listo) => {
    const h = spawn(process.execPath, [fileURLToPath(import.meta.url), ...process.argv.slice(2), '--parte', `${k}/${n}`], { stdio: ['ignore', 'pipe', 'inherit'] }); let s = '';
    h.stdout.setEncoding('utf8'); h.stdout.on('data', (d) => { s += d; });
    h.on('close', (c) => { const m = s.match(/^=(\d+) (\d+) (\d+)$/m); if (m) m.slice(1).forEach((v, i) => { suma[i] += +v; }); if (!m || c) falla = 1; process.stdout.write(s.replace(/^=.*\n/m, '')); if (!m) console.log(`✗ la parte ${k + 1} de ${n} se cortó`); listo(); });
  })));
  console.log(`${suma[0]} pantallas y ${suma[1]} textos en ${Math.round((Date.now() - t0) / 1000)} s: ${suma[2] || falla ? suma[2] + ' pantallas con textos mal' : 'todos dentro de su recuadro'}`);
  process.exit(falla || suma[2] || !suma[0] ? 1 : 0);
}

// ---- the app, with a door into its insides (only here: nothing of this reaches a package)
const R = fs.mkdtempSync(path.join(os.tmpdir(), 'textos-'));
execFileSync('python', ['-c', `import sys,os; sys.path.insert(0,sys.argv[1]+'/tools'); import webapp
for p,c in webapp.files(dict(webapp.GENERIC,homeStyle='aurora',city='Lima'),'prueba').items():
    f=os.path.join(sys.argv[2],p); os.makedirs(os.path.dirname(f),exist_ok=True); open(f,'wb').write(c)`, repo, R], { stdio: ['ignore', 'inherit', 'inherit'] });
const js = path.join(R, 'aurora.js'), src = fs.readFileSync(js, 'utf8'), fin = src.lastIndexOf('})();');
fs.writeFileSync(js, src.slice(0, fin) + 'window.__A = function (s) { return eval(s); };\n' + src.slice(fin));
const CONFIG = JSON.parse(fs.readFileSync(path.join(R, 'config.js'), 'utf8').match(/window\.CONFIG = (\{.*\});/s)[1]);

// ---- the kitchen: the made-up Aurora of the Dashboard, with a recipe and notes at their longest
const { crear, C } = new Function(fs.readFileSync(path.join(cocina, 'datos.js'), 'utf8') + fs.readFileSync(path.join(cocina, 'falsa.js'), 'utf8') + ';return { crear: crearFalsa, C: COMPARTIDO }')();
C.RECETARIO.push(receta(C.COSAS)); const RECETAS = C.RECETARIO.map((r) => r.id);
const F = {}, nueva = (t, op) => { F[t] = crear({ musica: true, ...op }); };
const T = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2', '.jpg': 'image/jpeg' };
const da = (r, j) => { r.writeHead(j ? 200 : 404, { 'content-type': 'application/json' }); r.end(JSON.stringify(j)); };
const s = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]).slice(1), t = /cuarto/.test(q.headers.cookie) ? 'cuarto' : 'sala', k = u.match(/^tv\/cocina\/(\w+)$/);
  if (k && q.method === 'GET') return F[t].get(k[1], (j) => da(r, j));
  if (k) { let b = ''; q.on('data', (d) => { b += d; }); return q.on('end', () => F[t].post(k[1], JSON.parse(b), (j) => da(r, j))); }
  if (u.startsWith('tv/')) return da(r, reales[t] ?? EXTREMOS.corto);
  if (u === 'config.js') { r.writeHead(200, { 'content-type': T['.js'] }); return r.end('window.CONFIG=' + JSON.stringify({ ...CONFIG, auroraVariant: t, auroraFeed: `/tv/${t}.json`, auroraReposo: '60', auroraVoz: [] })); }
  const f = path.join(R, u); if (!f.startsWith(R) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
}).listen(0, '127.0.0.1');
await new Promise((x) => s.once('listening', x)); const O = `http://127.0.0.1:${s.address().port}`;

const b = await chromium.launch({ args: ['--mute-audio'] }); let mal = 0, pantallas = 0, textos = 0;
async function tele(t) {
  let turno = t === 'cuarto' ? 4 : 0; const mio = () => turno++ % N === K;   // each TV counts its own: every process has to share out alike
  const cuarto = t === 'cuarto', x = await b.newContext({ viewport: { width: 1920, height: 1080 } }), errores = []; await x.addCookies([{ name: 't', value: t, url: O }]);
  await x.route((u) => !u.href.startsWith(O), (r) => r.abort());   // nothing leaves this computer
  await x.addInitScript({ path: path.join(aqui, 'mide.js') });
  nueva(t, {});
  const p = await x.newPage(); p.on('pageerror', (e) => errores.push(e.message));
  const A = (c, ...v) => p.evaluate(([c, v]) => { window.__v = v; return window.__A(c); }, [c, v]);
  const hay = (n) => A(`typeof ${n} === 'function'`);
  const quieto = () => p.evaluate(() => new Promise((f) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(f)))));
  async function mira(nombre, alcance = '#aurora') {
    await quieto(); pantallas++;
    const r = await p.evaluate(([a, c]) => window.mideTextos(a, c), [alcance, cuarto]); textos += r.n;
    if (!r.n) r.mal.push('no se ve ningún texto');
    if (fotos && (r.mal.length || process.env.TODAS)) await p.screenshot({ path: path.join(fotos, `${t} ${nombre}`.replace(/[^\wáéíóúñ -]+/gi, '_').slice(0, 90) + '.png') });
    if (r.mal.length) { mal++; console.log(`✗ ${t} · ${nombre}\n    ${r.mal.slice(0, 6).join('\n    ')}${r.mal.length > 6 ? `\n    … y ${r.mal.length - 6} más` : ''}`); }
  }
  await p.goto(O + '/index.html?vuelve=1&alerta=0'); await p.waitForFunction(() => window.__A && /listo/.test(document.querySelector('#aurora').className) && window.__A('row.length && feedAt'));   // with the Razer's answer in: a late one would draw over the made-up data
  await p.addStyleTag({ content: '*,*:before,*:after{animation:none!important;transition:none!important}.chispa,.onda,.toque{display:none!important}' + (process.argv.includes('--rompe') ? '.t-itch *{white-space:nowrap!important}' : '') });
  // it moves only when told: no turns, no reading, no resting by itself
  await A(`rotaOk = function () { return false; }; loadFeed = function () {}; loadWeather = function () {}; mirarReposo = function () {}; prepaint = function () {}; clearInterval(tk.timer); unstage(); 1`);
  await p.waitForTimeout(900);
  const DATOS = Object.entries({ hoy: reales[t], ejemplo: CONFIG.auroraSample, ...EXTREMOS }).filter(([, d]) => d);
  for (const [k, d] of DATOS) {
    if (!mio()) continue;
    const si = (n) => SOLO.test(`${k} ${n}`), v = cuarto && !d.reloj ? { ...d, reloj: EXTREMOS.largo.reloj } : cuarto ? d : (({ salud, dinero, crecer, reloj, ...r }) => r)(d);
    await A(`feed = __v[0]; feedAt = Date.now(); render(feed); clearInterval(tk.timer); 1`, v);
    await A('window.__puesto = feed; 1');
    // the home: every headline, every card on each side, at the top and at the bottom of its reach
    const titulares = await A('tk.list.length'), cartas = await A('ROT.list.length');
    if (si('titular')) for (let i = 0; i < titulares; i++) { await A('turnHeadline(); clearInterval(tk.timer); 1'); await mira(`${k} titular ${i + 1}`, '.ahora .lin.ve'); }
    if (si('tarjeta')) for (let i = 0; i < cartas; i++) {
      await A(`(function () { var azar = Math.random; [0, 1].forEach(function (l) { var L = ROT.lados[l], alto = (__v[0] + l) % 2; L.alto = alto ? 0 : 3; L.cards[1 - L.on].style.opacity = 0; Math.random = function () { return alto ? .99 : 0; }; crecer(L, ROT.list[__v[0]]); }); Math.random = azar; return 1; })()`, i);
      await quieto(); await mira(`${k} tarjeta ${i + 1} ${await A('ROT.list[__v[0]].key', i)}`, '.lado, .cab, .reloj, .ahora');
    }
    if (si('grande') && await hay('panelesGrandes')) {
      await A('reposar(true); clearInterval(reposo.timer); 1'); await p.waitForTimeout(950);
      for (let i = 0, n = await A('panelesGrandes().length'); i < n; i++) { await A('reposo.L.cards[1 - reposo.L.on].style.opacity = 0; crecer(reposo.L, panelesGrandes()[__v[0]]); 1', i); await quieto(); await mira(`${k} panel grande ${i + 1} ${await A('panelesGrandes()[__v[0]].key', i)}`, '.gran'); }
      await A('reposar(false); 1'); await p.waitForTimeout(750);
    }
    if (si('tu dia')) {
      await A(`openDia('todo'); clearTimeout(diaTimer); 1`);
      for (const n of cuarto ? [0, 1, 2, 3] : [0]) { if (cuarto) await A('irPagina(__v[0]); 1', n); await mira(`${k} tu dia${cuarto ? ' ' + ['tú', 'salud', 'día', 'lo tuyo'][n] : ''}`, '.dia'); }
      await A('openDia(false); 1');
    }
    if (si('salud') && !cuarto && d.reloj && await hay('abreSalud')) { await A(`abreSalud(__v[0], ''); 1`, d.reloj); await mira(`${k} salud`, '.dia.salud'); await A('openDia(false); 1'); await p.waitForTimeout(420); }
    if (cuarto && si('despierta')) for (const [q, temas] of [['app', 'mananaDe(feed, __v[0]).temas'], ...(k === 'largo' && await hay('temaRazer') ? [['Razer', '__v[1].map(temaRazer)']] : [])]) {
      const n = await A(`(window.__t = ${temas}).length`, CLIMA, MANANA);
      for (let i = 0; i < n; i++) { await A(`__t[__v[0]].frase = fraseDe(__t[__v[0]], 9); despertar(2, {hora: '10:47', temas: __t}, __v[0]); 1`, i); await mira(`${k} despierta ${q} ${i + 1}`, '.despierta'); }
      await A(`despertar(1, {hora: '10:47', temas: [{tema: '', frase: ''}]}, 0); 1`); await mira(`${k} despierta llama`, '.despierta'); await A('mananaFin(); 1');
    }
    if (await A('feed !== __puesto')) { mal++; console.log(`✗ ${t} · ${k}: otros datos llegaron encima y no se probó nada`); }
  }
  if (mio() && SOLO.test('fijas inicio')) {
    await A(`weather = {t: -18, words: 'tormenta eléctrica con granizo fuerte'}; lastMinute = -1; tick(); flash({title: 'Administrador de archivos y dispositivos'}); 1`);
    for (const h of [9, 15, 22]) for (const n of await A('NOMBRES')) { await A(`forma = {hora: true, n: __v[1]}; saludo.innerHTML = greetingHTML(__v[0]); 1`, h, n); await mira(`saludo ${h} ${n}`, '.cab, .reloj'); }
    for (const n of await A('NOMBRES')) { await A(`forma = {hora: true, n: __v[0]}; clearWelcome(); makeGrande(); greet(); 1`, n); await p.addStyleTag({ content: '.bienvenida .l{opacity:1!important}' }); await mira(`bienvenida ${n}`, '.bienvenida'); await A(`clearWelcome(); cab.style.visibility = ''; 1`); }
    const propias = await A('allApps'), otras = await A('lastInputs');
    for (const [q, l] of [['de la tele', propias], ['largas', APPS]]) {
      await A('buildRow(__v[0], __v[1]); 1', l, ENTRADAS);
      for (let i = 0, n = await A('row.length'); i < n; i++) { await A('focus = __v[0]; showFocus(); 1', i); await mira(`fila ${q} ${i + 1}`, '.apps, .foco-cap'); }
      await A('gridFor = null; openSheet(); 1'); await mira(`todas las apps ${q}`, '.todas'); await A('gfocus = grid.length - 1; showGridFocus(); 1'); await mira(`todas las apps ${q}, al final`, '.todas'); await A('closeSheet(); 1');
    }
    for (const l of [ENTRADAS.slice(0, 4), ENTRADAS, ENTRADAS.slice(0, 1)]) { await A(`TV.inputs = function () {}; lastInputs = __v[0]; openEntradas(); 1`, l); for (let i = 0; i < l.length; i++) { await A('infocus = __v[0]; showInFocus(); 1', i); await mira(`entradas ${l.length}, ${i + 1}`, '.entradas, .foco-cap'); } await A('closeEntradas(); 1'); }
    await A('buildRow(__v[0], __v[1]); 1', propias, otras);
  }
  if (SOLO.test('cocina') && await p.evaluate(() => !!window.AuroraCocina)) {
    const llega = () => p.waitForFunction(() => { const v = document.querySelectorAll('#cocina.ve .vista, #ac.ve .vista'); return v.length && !document.querySelector('.vista.ya, .vista.sale, .ficha.fuera'); }, null, { timeout: 6000 }).catch(() => {});
    const abre = async (n, que, teclas = []) => { if (!SOLO.test('cocina ' + n)) return; await A('cocina.abrir(__v[0]); 1', que); await p.waitForTimeout(160); await llega(); for (const k of teclas) { await A('cocina.tecla(__v[0]); 1', k); await p.waitForTimeout(60); } if (teclas.length) await p.waitForTimeout(130); await llega(); await mira('cocina ' + n, / suena$/.test(n) ? '.sono' : '#cocina, #ac');   // a bell stands over the dimmed step
      await A('cocina.cerrar(); 1'); await p.waitForTimeout(60); };
    if (mio()) {
    for (const parte of ['despensa', 'recetas', 'cocino', 'hoy', 'musica']) for (const n of [0, 2, 6, 14]) await abre(`${parte} ${n}`, { parte }, Array(n).fill(parte === 'cocino' ? 39 : 40));
    nueva(t, { cancion: 'Las extraordinarias aventuras submarinas del capitán Transmogrificador y su tripulación (en vivo desde el Estadio Nacional, versión extendida)', artista: 'Orquesta Sinfónica Nacional del Perú, Los Extraordinarios Hermanos Transmogrificadores y sus invitados internacionales' }); await abre('musica larga', { parte: 'musica' });
    nueva(t, { despensa: 'vacia' }); await abre('despensa vacía', { parte: 'despensa' }); nueva(t, { vacia: true }); await abre('despensa sin revisar', { parte: 'despensa' });
    nueva(t, {}); await abre('saludo', {}); F[t].voz({ haz: 'que' }); for (let i = 0; i < RECETAS.length; i++) await abre(`elige ${i + 1}`, { voz: true }, Array(i).fill(39));
    }
    for (const r of RECETAS) for (const n of [1, 8]) {
      if (!mio()) continue;
      const notas = []; for (let q = 0; q < 10; q++) for (const v of [1, 2]) notas.push({ id: notas.length + 1, receta: r, paso: q, texto: nota(v) });
      nueva(t, n === 8 ? { notas } : {}); const pasos = C.platoDe(C.RECETARIO.find((z) => z.id === r), n).pasos;
      for (const f of ['plato', 'prepara', 'servir', 'comieron', 'cierre']) { F[t].pon(r, n, f, 1, []); if (f === 'cierre') F[t].voz({ haz: 'comieron', quienes: { tony: 1, victor: 0, nena: 0, visitas: n - 1 } }); await abre(`${r} ${n} ${f}`, { voz: true }); }
      for (let i = 0; i < pasos.length; i++) { F[t].pon(r, n, 'paso', i + 1, []); await abre(`${r} ${n} paso ${i + 1}`, { voz: true }); if (n === 8 && pasos[i].timers.length) { F[t].pon(r, n, 'paso', i + 1, pasos[i].timers.map((q) => [q, 3700])); await abre(`${r} ${n} paso ${i + 1} con reloj`, { voz: true }); F[t].pon(r, n, 'paso', i + 1, [[pasos[i].timers[0], 0]]); await abre(`${r} ${n} paso ${i + 1} suena`, { voz: true }); } }
    }
  }
  if (errores.length) { mal++; console.log(`✗ ${t} · errores de JavaScript: ${[...new Set(errores)].join(' | ')}`); }
  await x.close();
}
try { await Promise.all(['sala', 'cuarto'].filter((t) => arg('tele', t) === t).map(tele)); } finally { await b.close(); s.close(); fs.rmSync(R, { recursive: true, force: true }); }
console.log(`=${pantallas} ${textos} ${mal}`);
process.exitCode = mal ? 1 : 0;
