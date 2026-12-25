// LORYANE Ritual Mind · backend uniquement · Node.js 20+
// Le serveur appelant doit autoriser l'écoute avant toute émission de lien.
// Ne jamais journaliser l'URL signée. Aucun accès réseau au simple import.
import { AwsClient } from 'aws4fetch';
import { pathToFileURL } from 'node:url';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';

const BUCKET = 'loryane-ritual-mind-audio';
// MP3 et tailles Git LFS du commit 8bc6b9d. Les tailles ne servent qu'au diagnostic.
const catalogue = [
  ["01_Janvier.mp3", 6241845],
  ["02_Fevrier.mp3", 5953453],
  ["03_Mars.mp3", 7297610],
  ["04_Avril.mp3", 6817375],
  ["05_Mai.mp3", 6817375],
  ["06_Juin.mp3", 7489453],
  ["07_Juillet.mp3", 7489453],
  ["08_Aout.mp3", 7489453],
  ["09_Septembre.mp3", 9685620],
  ["10_Octobre.mp3", 13813385],
  ["11_Novembre.mp3", 9697532],
  ["12_Decembre.mp3", 10021659],
];

class DiagnosticError extends Error {}

function storage(env) {
  const account = env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY?.trim();
  if (!account || !/^[a-f0-9]{32}$/i.test(account)) throw new DiagnosticError('ID de compte Cloudflare invalide.');
  if (!accessKeyId || !secretAccessKey) throw new DiagnosticError('Identifiants S3 incomplets.');
  if (env.R2_BUCKET_NAME !== BUCKET) throw new DiagnosticError('Nom du compartiment inattendu.');
  const client = new AwsClient({ accessKeyId, secretAccessKey, service: 's3', region: 'auto' });
  const base = 'https://' + account + '.r2.cloudflarestorage.com/' + BUCKET + '/';
  return { client, base };
}

export async function practiceLink(id, env = process.env) {
  const match = /^(2027)-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.exec(id);
  const discovery = /^decouverte-(2027)-(0[1-9]|1[0-2])$/.exec(id);
  if (!match && !discovery) throw new RangeError("Rituel invalide");
  const path = match ? 'rituels/' + match.slice(1).join('/') : 'decouvertes/' + discovery.slice(1).join('/');
  const { client, base } = storage(env);
  const uri = new URL(base + path + '.mp3');
  const head = await client.sign(uri.href, { method: 'HEAD' });
  const result = await fetch(head, { signal: AbortSignal.timeout(4000), redirect: "error" });
  if (result.status === 404) return null;
  if (!result.ok || !(Number(result.headers.get("content-length")) > 0)) throw new Error("Audio indisponible");
  uri.searchParams.set('X-Amz-Expires', '1800');
  return (await client.sign(uri.href, { method: 'GET', aws: { signQuery: true } })).url;
}

export function createMeditationSigner(env = process.env) {
  const { client, base } = storage(env);
  return async function signMeditation(month, ttlSeconds = 1800) {
    if (!Number.isInteger(month) || month < 1 || month > 12) throw new RangeError('Mois invalide.');
    if (!Number.isInteger(ttlSeconds) || ttlSeconds < 1 || ttlSeconds > 3600) throw new RangeError('Durée invalide.');
    const uri = new URL(base + 'meditations/' + catalogue[month-1][0]);
    uri.searchParams.set('X-Amz-Expires', String(ttlSeconds));
    const request = await client.sign(uri.href, { method: 'GET', aws: { signQuery: true } });
    return request.url;
  };
}

async function ask() {
  const { stdin: input, stdout: output } = process;
  if (!input.isTTY || !output.isTTY) throw new DiagnosticError('Lancer dans un terminal interactif.');
  const silent = new Writable({ write(_chunk, _encoding, done) { done(); } });
  const rl = createInterface({ input, output: silent, terminal: true, historySize: 0 });
  rl.on('SIGINT', () => rl.close());
  const config = { R2_BUCKET_NAME: BUCKET };
  console.log('Contrôle R2 en lecture seule. Saisie masquée. Colle chaque valeur puis appuie sur Entrée.');
  try {
    for (const [name, label] of [
      ['R2_ACCOUNT_ID','ID du compte Cloudflare'],
      ['R2_ACCESS_KEY_ID',"Identifiant de clé S3 (Access Key ID)"],
      ['R2_SECRET_ACCESS_KEY','Clé secrète S3 (Secret Access Key)']
    ]) {
      output.write(label + ' > ');
      config[name] = (await rl.question('')).trim();
      output.write('\n');
      if (!config[name]) throw new DiagnosticError('Saisie vide. Relance le test.');
    }
    return config;
  } finally { rl.close(); }
}

async function check(sign) {
  let ok = 0;
  let total = 0;
  for (const [index, [name, size]] of catalogue.entries()) {
    const url = await sign(index + 1, 120);
    const response = await fetch(url, {
      method: 'GET', headers: { Range: 'bytes=0-15' }, redirect: 'error',
      signal: AbortSignal.timeout(15000)
    });
    if (response.status !== 206) {
      await response.body?.cancel();
      console.log(name + ' — HTTP ' + response.status + ' (206 attendu)');
      if ([401,403,429].includes(response.status)) break;
      continue;
    }
    const expected = 'bytes 0-15/' + size;
    if (response.headers.get('content-range') !== expected) {
      await response.body?.cancel();
      console.log(name + ' — plage ou taille différente de la référence GitHub.');
      continue;
    }
    const sample = new Uint8Array(await response.arrayBuffer());
    if (sample.length !== 16) {
      console.log(name + ' — extrait incomplet.');
      continue;
    }
    ok++;
    total += size;
    console.log(name + ' — OK');
  }
  console.log('Bilan R2 : ' + ok + '/12 liens lisibles et tailles conformes (' + total + ' octets référencés).');
  if (ok !== catalogue.length) process.exitCode = 1;
}

// La saisie interactive reste séparée du code appelé par le serveur.
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    await check(createMeditationSigner(await ask()));
  } catch (error) {
    console.error(error instanceof DiagnosticError ? error.message :
      error?.name === 'TimeoutError' ? 'R2 : délai dépassé.' :
      'Test interrompu ou erreur de connexion. Aucune URL affichée.');
    process.exitCode = 1;
  }
}
