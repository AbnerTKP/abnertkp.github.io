// Criptografia do amigo secreto (tudo roda no navegador, com a Web Crypto API).
//
// Como o segredo é protegido:
// 1. E-mail + senha da pessoa viram (via PBKDF2) duas coisas:
//    - a "chave" = endereço da inscrição no banco (sem a senha, ninguém acha o documento);
//    - uma chave AES que tranca a chave privada da pessoa.
// 2. Cada pessoa tem um par de chaves ECDH. A pública fica no banco; a privada fica
//    trancada com a senha.
// 3. No sorteio, o navegador do organizador tranca "quem você tirou" com a chave
//    PÚBLICA de cada pessoa. Só quem tem a senha consegue abrir. Nem o organizador.

const enc = new TextEncoder();
const dec = new TextDecoder();
const subtle = crypto.subtle;
const SAL = 'amigo-secreto-familia|v1|';
const CURVA = { name: 'ECDH', namedCurve: 'P-256' };

export const b64 = (buf) => {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
};
export const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

export const sha256hex = async (txt) => hex(await subtle.digest('SHA-256', enc.encode(txt)));

export const normEmail = (e) => String(e || '').trim().toLowerCase();
// Maiúsculas, acentos e espaços nas pontas não fazem diferença (celular adora pôr maiúscula).
export const normSenha = (s) =>
  String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

/** E-mail + senha → { chave (64 hex), aes (CryptoKey), raw (bytes da AES, p/ "lembrar") } */
export async function derivar(email, senha) {
  const base = await subtle.importKey('raw', enc.encode(normSenha(senha)), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(
    await subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(SAL + normEmail(email)), iterations: 120000 },
      base,
      512,
    ),
  );
  const raw = bits.slice(32);
  return { chave: hex(bits.slice(0, 32)), aes: await importarAes(raw), raw };
}

export const importarAes = (raw) => subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);

/** Endereço público da lista de desejos (não revela a chave da pessoa). */
export const wid = (chave) => sha256hex('w|' + chave);
/** Trava de e-mail (impede inscrição duplicada). */
export const ehEmail = (email) => sha256hex('e|' + normEmail(email));

/** Cria o par de chaves da pessoa, com a privada trancada pela senha. */
export async function novoParDeChaves(aes) {
  const par = await subtle.generateKey(CURVA, true, ['deriveKey']);
  const pkcs8 = await subtle.exportKey('pkcs8', par.privateKey);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return {
    pub: b64(await subtle.exportKey('raw', par.publicKey)),
    priv: b64(await subtle.encrypt({ name: 'AES-GCM', iv }, aes, pkcs8)),
    iv: b64(iv),
  };
}

/** Destranca a chave privada. Falha se a senha estiver errada. */
export async function abrirChavePrivada(p, aes) {
  const pkcs8 = await subtle.decrypt({ name: 'AES-GCM', iv: unb64(p.iv) }, aes, unb64(p.priv));
  return subtle.importKey('pkcs8', pkcs8, CURVA, false, ['deriveKey']);
}

/** Tranca um objeto para o dono da chave pública (só ele abre). */
export async function selarPara(pubB64, obj) {
  const pub = await subtle.importKey('raw', unb64(pubB64), CURVA, false, []);
  const efemera = await subtle.generateKey(CURVA, true, ['deriveKey']);
  const k = await subtle.deriveKey({ name: 'ECDH', public: pub }, efemera.privateKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await subtle.encrypt({ name: 'AES-GCM', iv }, k, enc.encode(JSON.stringify(obj)));
  return { e: b64(await subtle.exportKey('raw', efemera.publicKey)), iv: b64(iv), ct: b64(ct) };
}

export async function abrirSelado(r, priv) {
  const epub = await subtle.importKey('raw', unb64(r.e), CURVA, false, []);
  const k = await subtle.deriveKey({ name: 'ECDH', public: epub }, priv, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  const pt = await subtle.decrypt({ name: 'AES-GCM', iv: unb64(r.iv) }, k, unb64(r.ct));
  return JSON.parse(dec.decode(pt));
}

/** Número aleatório justo em [0, n) usando o gerador criptográfico. */
export function aleatorio(n) {
  const a = new Uint32Array(1);
  const limite = Math.floor(0x100000000 / n) * n;
  let x;
  do {
    crypto.getRandomValues(a);
    x = a[0];
  } while (x >= limite);
  return x % n;
}

export function embaralhar(lista) {
  for (let i = lista.length - 1; i > 0; i--) {
    const j = aleatorio(i + 1);
    [lista[i], lista[j]] = [lista[j], lista[i]];
  }
  return lista;
}
