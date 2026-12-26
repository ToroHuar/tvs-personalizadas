// What the TVs may have to write: made-up data at its worst (very long names, words without spaces, big numbers, Spanish and
// English). Nothing here is his. The lengths are the ones the Razer allows (tv_datos.py, manana_tv.py) or beyond.
const LARGO = 'Las extraordinarias aventuras submarinas del capitán Transmogrificador y su tripulación', INGLES = 'The Extraordinary Underwater Adventures of Captain Transmogrifier — Definitive Anniversary Edition';
const PEGADO = 'Transmogrificadorextraordinariodelaprofundidadsubmarina', RUTA = 'FreeMyTV-despensa-126c5f2-definitiva-con-alarma.apk';
const veces = (n, f) => [...Array(n).keys()].map(f);

function datos(nombre, detalle, titular, n, em) {
  return {
    dice: `Hoy te toca **${nombre}**.`,
    redes: [['YouTube', em[0]], ['YouTube', em[1]], ['itch.io', em[2]], ['TikTok', em[3]], ['Instagram', em[0]], ['LinkedIn', em[4]], ['CrazyGames', em[1]], ['Playgama', em[2]]]
      .map(([red, e], i) => ({ red, v: n * (i + 1), em: e, d: i % 2 ? `+${n} ${em[5]} · 336 ${em[6]}` : `${n} ${em[6]} · ${em[7]}`, oro: i === 2, principal: !i })),
    pendientes: { meta: '25 · 8', items: veces(8, (i) => ({ ti: nombre, su: detalle, tipo: ['hoy', 'toca', 'afuera'][i % 3] })) },
    videos: { meta: 'YouTube', items: veces(5, (i) => ({ ti: `${nombre} 🔦 ${detalle.slice(0, 100 - nombre.length)}${i % 2 ? ' #shorts' : ''}`, dur: '1:02:31', vistas: n, hoy: n, notorio: i % 2 ? '' : em[7] })) },
    itch: { meta: 'itch.io', items: veces(6, (i) => ({ ti: nombre, vistas: n, descargas: i % 2 ? 0 : n, hoy: i % 3 ? n : 0 })) },
    noticias: { meta: 'Radar', items: veces(12, (i) => ({ k: i % 2 ? 'Mundo y Perú · France 24 en Español' : 'Radar · Tecnología', ti: titular, mp: !!(i % 2), top: i < 3 })) },
    volumen: { minimo_dia: 20, minimo_noche: 20 },
    salud: { dia: 'Día 128 · semana 19', peso: { inicio: 188.8, actual: 184.4, meta: 177.7, metaFecha: '30 de septiembre de 2027', dias: 240, serie: veces(9, (i) => ({ n: i * 4, v: 188.8 - i * .5 })) },
      ahora: 'c2', linea: veces(6, (i) => ({ clave: 'c' + i, hora: `1${i}:30`, ti: nombre.slice(0, 44), de: detalle.slice(0, 64), hecho: i < 2 })), proteina: { llevas: 1128, meta: 1160 },
      rachas: [{ dias: 1128, ti: 'entrenamiento' }, { dias: 365, ti: 'alimentación' }, { dias: 128, ti: 'hidratación' }], sueno: { dormir: '23:58', levantar: '10:47' }, pasos: { ayer: 123456, meta: 10000 } },
    dinero: { mes: 'septiembre', diaDelMes: 28, diasMes: 30, casaPct: 88, suscripciones: 128, semanas: [80, 100, 40, 66, 20], anillo: { pct: 100, de: 'pagos del mes al día · 128 de 128' },
      pagos: ['atrasado', 'urgente', 'pronto', 'pagado'].map((estado, i) => ({ ti: nombre.slice(0, 30), cuando: 'mié 30 sep', estado, dias: 12 + i })) },
    crecer: { ypp: { subs: n, subsMeta: 1000, horas: n, horasMeta: 4000, subidas: 128, subidasMeta: 3, shorts: n * 9, shortsMeta: 10000000 },
      portales: veces(3, (i) => ({ red: ['CrazyGames', 'GameDistribution', 'Playgama'][i], v: n, em: em[2], d: `${n} ${em[6]} · ${em[7]}` })),
      web: { visitas: n, d: em[7], origen: [{ de: 'youtube.com', pct: 100 }, { de: 'duckduckgo.com', pct: 88 }, { de: 'linkedin.com', pct: 77 }] } },
    reloj: { noche: { v: '10 h 48', su: 'de 23:58 a 10:47 · iPhone', cuando: 'miércoles 30 de septiembre', fases: [['ligero', 1430, 90], ['profundo', 80, 60], ['rem', 140, 80], ['despierto', 220, 12], ['ligero', 232, 200]],
      partes: [['profundo', 'Profundo'], ['rem', 'REM'], ['ligero', 'Ligero'], ['despierto', 'Despierto']].map(([f, ti]) => ({ f, ti, v: '10 h 48', p: 88 })) },
      noches: veces(7, (i) => ({ d: 'lmmjvsd'[i], m: i % 3 ? 648 : null })), pulso: { horas: veces(20, (i) => [i, 60 + i * 5]), v: '102–188', su: 'lpm · reloj' }, reposo: { v: 102, su: 'ayer · reloj' },
      oxigeno: { v: 100, su: 'ayer, 23:58 · reloj' }, pasos: { v: 123456, su: 'miércoles 30 · iPhone y reloj' }, presion: { v: '188/128', su: 'miércoles 30, 23:58 · tensiómetro' },
      ecg: { v: 'no concluyente', su: 'miércoles 30 · app ECG del reloj' }, clinica: { ti: 'Hemoglobina glicosilada (HbA1c)', v: '12,8 %', su: 'miércoles 30 de septiembre · clínica', cuantos: 28 },
      medico: ['presión en la referencia de alta o por encima', 'lo que dijo el ECG', 'Hemoglobina glicosilada (HbA1c), fuera del rango del papel (y 12 más)'] },
  };
}
const ES = ['suscriptores', 'reproducciones', 'visitas', 'seguidores', 'impresiones en 7 días', 'esta semana', 'descargas', 'leído hace 12 días'];
const EN = ['subscribers', 'impressions', 'page views', 'followers', 'impressions in 7 days', 'this week', 'downloads', 'read 12 days ago'];
export const EXTREMOS = {
  largo: datos(LARGO, 'ToroHuar decide qué fotografías y secciones cambiar en la página principal y elige las ideas de la segunda ronda', 'En 1966, el ejército soltó billones de bacterias en el metropolitano de Nueva York: un millón de personas las respiraron sin saberlo, según la investigación', 4330, ES),
  pegado: datos(PEGADO, `Instalar ${RUTA} cuando Tony prenda la tele`, `Publican ${RUTA} con ${PEGADO}: https://ejemplo.com/${PEGADO}/${PEGADO}`, 88888, ES),
  numeros: datos('Transmogrified', 'esperar la respuesta del soporte (~30 días)', 'Perú: 1,234,567,890 visitas en 24 h', 1234567890, ES),
  ingles: datos(INGLES, 'Waiting for the store review: screenshots, trailer and localized descriptions are already uploaded', 'Scientists straightforwardly demonstrate counterintuitive superconductivity breakthroughs at room temperature, researchers say in peer-reviewed study', 1288888, EN),
  corto: datos('Uno', 'ya', 'Sí.', 1, ['sub', 'vista', 'visita', 'seguidor', 'vista', 'hoy', 'baja', 'hoy']),
};
export const CLIMA = { current: { temperature_2m: -18 }, daily: { temperature_2m_max: [38], precipitation_probability_max: [100], weather_code: [96] }, hourly: { temperature_2m: Array(24).fill(-18) } };
/** The morning the Razer writes, at its longest: [subject, …] as in manana_tv.py. */
const T = (v, em, c) => ({ v, em, c });
export const MANANA = [
  { clave: 'clima', tema: 'Clima · para ti y tus plantas', partes: ['En Lima hay 18 grados y hoy llega a 28, con tormenta eléctrica en la tarde.', 'Hay 88 por ciento de probabilidad de lluvia, así que hoy no riegues las plantas del balcón ni las de la sala.', 'Si sales, lleva casaca.'], fichas: [T('18°', 'ahora'), T('28°', 'máxima', 'oro'), T('100%', 'lluvia')] },
  { clave: 'sueno', tema: 'Cómo dormiste', partes: ['Dormiste 10 horas y 48 minutos, de las 11 y 58 de la noche a las 10 y 47 de la mañana.', 'Tu puntaje de sueño es de 88 sobre 100, el mejor de las últimas dos semanas.', 'Te despertaste 12 veces, casi todas de madrugada.'], anillo: { v: 100, partes: [50, 30, 20] }, nota: 'de Aurora, no de Apple · duración, horario y despertares',
    noche: { de: '23:58', a: '10:47', fases: [['ligero', 90], ['profundo', 60], ['rem', 80], ['despierto', 12]], partes: [['profundo', 'Profundo'], ['rem', 'REM'], ['ligero', 'Ligero'], ['despierto', 'Despierto']].map(([f, ti]) => ({ f, ti, v: '10 h 48' })) } },
  { clave: 'sueno', falta: true, tema: 'Cómo dormiste', partes: ['Tu sueño de anoche todavía no llega.'], fichas: [T('sin dato', 'sueño', 'no'), T('sin dato', 'pulso', 'no'), T('sin dato', 'oxígeno', 'no')] },
  { clave: 'cuerpo', tema: 'Tu cuerpo', partes: ['Tu pulso en reposo fue de 102, y tu oxígeno de 100 por ciento.', 'Tu última presión fue 188 con 128, del miércoles 30 de septiembre: que la vea tu médico.'], fichas: [T('102', 'en reposo', 'rosa'), T('188/128', 'presión', 'rojo'), T('100%', 'oxígeno'), T('123,456', 'pasos ayer')] },
  ...['largo', 'ingles', 'pegado'].map((k, i) => ({ clave: 'noticias' + (i + 1), tema: `Noticias · ${i + 1} de 3`, intro: i ? undefined : 'Las noticias:', partes: [...(i ? [] : ['Las noticias:']), 'Una.', 'Dos.'],
    noti: [['Radar · Tecnología', EXTREMOS[k].noticias.items[0].ti.slice(0, 150)], ['Mundo y Perú · France 24 en Español', EXTREMOS[k].noticias.items[0].ti.slice(0, 150)]] })),
  { clave: 'nuestro', tema: 'Lo que terminamos', intro: 'Ayer terminamos tres cosas:', partes: ['Ayer terminamos tres cosas:', 'a', 'b', 'c'], noti: veces(3, () => ['Aurora en las teles de la casa', 'La receta guiada ya se puede seguir con el control o con la voz, en las dos teles.']) },
  { clave: 'numeros', tema: 'Vistas e ingresos', partes: ['Ayer sumaste 1,234,567 visitas en itch y 88,888 vistas en YouTube.', 'Tu juego más visto fue ' + LARGO + '.'], fichas: [T('+1,234,567', 'visitas en itch', 'oro'), T('+88,888', 'vistas'), T('+88,888', 'partidas'), T('+4,330', 'descargas')] },
  { clave: 'pagos', urge: true, tema: 'Pagos que vienen', partes: ['Oye, ToroHuar, esto es importante.', 'El miércoles 30 de septiembre vence el servicio de internet y telefonía. Faltan 12 días, no te olvides de pagarlo.', 'El jueves 31 vence la tarjeta de crédito.'], fichas: [T('12', 'días · internet y telefonía fija', 'rojo'), T('28', 'días · tarjeta de crédito'), T('30', 'días · mantenimiento')] },
  { clave: 'hoy', tema: 'Para hoy', partes: ['Hoy te toca ' + LARGO + '.', 'Y recuerda: el servicio de internet y telefonía vence el miércoles 30 de septiembre.'] },
];
export const APPS = ['Free My TV', 'Transmogrificadorextraordinario', 'Biblioteca de contenido multimedia', 'Movistar TV App Latinoamérica', 'HBO Max', 'Administrador de archivos y dispositivos', 'Google Play Juegos', 'Apple TV', 'Configuración avanzada de imagen', 'Paramount+', 'Crunchyroll', 'Reproductor multimedia VLC for Android TV'].map((title, i) => ({ id: 'app.' + i, title, color: '#4fd8ff' }));
export const ENTRADAS = [['hdmi1', 'PS4 Consola de videojuegos'], ['hdmi2', 'Nintendo Switch OLED'], ['hdmi3', 'Decodificador'], ['hdmi4', 'Transmogrificador'], ['av', 'Reproductor de Blu-ray']].map(([key, label], i) => ({ id: 'in.' + key, key, label: i === 2 ? '' : label, symbol: 'hdmi', plugged: i !== 3 }));
/** A recipe to come, with everything long, and the longest notes. */
export const receta = (cosas) => ({ id: 'larga', nombre: 'Lomo saltado de la abuela con papas amarillas y arroz con choclo', cuando: ['almuerzo', 'cena'], minutos: 95, kcal: 1240, proteina: 104, carbos: 128, grasa: 42, porciones: 1,
  ingredientes: cosas.slice(0, 16).map((c) => ({ cosa: c.id, cuanto: '2 cdas', texto: c.nombre })), timers: [{ paso: 1, nombre: 'Carne dorada por tandas', segundos: 180 }],
  pasos: ['Corta la carne en tiras de dos centímetros, sécala muy bien con papel de cocina y sálala recién antes de llevarla a la sartén, que tiene que estar humeando. Dórala por tandas chicas durante 3 minutos, sin moverla, y resérvala tapada en un plato hondo para que no pierda su jugo.', 'Junta todo y sirve.'] });
export const nota = (v) => `Nota ${v} de prueba: la mamá dice que la cebolla se corta en gajos gruesos, que el fuego tiene que estar bien alto y que no se mueve hasta que suene parejo.`;
