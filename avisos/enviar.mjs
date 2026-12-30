// Lo ejecuta GitHub solo. Avisa a las 21:00 y a las 23:00 (hora de España)
// a quien ese día todavía no haya metido ninguna moneda.
import {initializeApp, cert} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import * as webpush from 'web-push';

const HORAS = [21, 23];
const TEXTOS = {
  21: {titulo: 'Toca hucha', texto: 'Hoy todavía no has metido nada. Elige una moneda y márcala.'},
  23: {titulo: 'Último aviso de hoy', texto: 'Aún estás a tiempo de meter tu moneda en la hucha.'},
  prueba: {titulo: 'Prueba de la hucha', texto: 'Los avisos funcionan. Te avisaré a las 21:00 y a las 23:00.'}
};

export function ahoraEnEspana(f = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', hourCycle: 'h23'}).formatToParts(f).map(x => [x.type, x.value]));
  return {dia: `${p.year}-${p.month}-${p.day}`, hora: +p.hour};
}
export function avisoQueToca({dia, hora}, ultimo) {
  const h = HORAS.filter(x => x <= hora).pop();
  return !h || (ultimo?.dia === dia && ultimo.hora >= h) ? null : h;
}

export async function ejecutar(db, {prueba = false, ahora = new Date(), enviar = webpush.sendNotification, web = 'https://github.com'} = {}) {
  // La primera vez crea las claves de los avisos. La privada no la puede leer nadie desde la app.
  const priv = db.doc('privado/push');
  let k = (await priv.get()).data();
  if (!k) { k = webpush.generateVAPIDKeys(); await priv.set(k); }
  await db.doc('publico/push').set({clave: k.publicKey});

  const t = ahoraEnEspana(ahora), marca = db.doc('privado/envios');
  const toca = prueba ? 'prueba' : avisoQueToca(t, (await marca.get()).data());
  if (!toca) return {toca: null, enviados: 0, fallos: 0};

  const subs = (await db.collection('avisos').get()).docs, cumplio = new Set();
  if (!prueba) for (const d of (await db.collection('monedas').where('d', '==', t.dia).get()).docs) cumplio.add(d.data().u);
  let enviados = 0, fallos = 0;
  for (const d of subs) {
    const v = d.data();
    if (cumplio.has(v.u)) continue;
    try {
      await enviar(JSON.parse(v.s), JSON.stringify(TEXTOS[toca]),
        {vapidDetails: {subject: web, publicKey: k.publicKey, privateKey: k.privateKey}, TTL: 3600, urgency: 'high'});
      enviados++;
    } catch (e) {
      fallos++;
      console.log('Un aviso no ha salido. Código:', e.statusCode || e.name);
      if (e.statusCode === 404 || e.statusCode === 410) await d.ref.delete(); // ese móvil ya no los quiere
    }
  }
  if (!prueba) await marca.set({dia: t.dia, hora: toca});
  return {toca, enviados, fallos, moviles: subs.length};
}

if (process.env.CUENTA_FIREBASE !== undefined) {
  let c;
  try { c = JSON.parse(process.env.CUENTA_FIREBASE); } catch {
    console.error('Falta el secreto CUENTA_FIREBASE, o no se pegó el archivo entero.');
    process.exit(1);
  }
  const app = initializeApp({credential: cert(c)});
  const r = await ejecutar(getFirestore(app), {prueba: process.env.PRUEBA === 'si', web: 'https://github.com/' + process.env.GITHUB_REPOSITORY});
  console.log(r);
  process.exit(r.fallos && !r.enviados ? 1 : 0);
}
