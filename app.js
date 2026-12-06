import { firebaseConfig } from './config.js';
import * as C from './cripto.js';
import { criarStore } from './store.js';

/* =================== utilidades =================== */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const app = document.getElementById('app');
const URL_SITE = location.origin + location.pathname;

let store = null;
let estado = null; // config/estado (público)
let sessao = null; // { email, chave, aes, nome } de quem entrou neste aparelho
let limpar = []; // funções para desligar ouvintes ao trocar de tela
const ouvintesEstado = new Set();

function aoMudarEstado(fn) {
  ouvintesEstado.add(fn);
  limpar.push(() => ouvintesEstado.delete(fn));
}

const CATS = [
  ['roupas', '👕', 'Roupas'],
  ['calcados', '👟', 'Calçados'],
  ['acessorios', '👜', 'Bolsas e acessórios'],
  ['beleza', '💄', 'Beleza e perfumes'],
  ['livros', '📚', 'Livros'],
  ['eletronicos', '🎧', 'Eletrônicos'],
  ['games', '🎮', 'Games'],
  ['casa', '🏠', 'Casa e decoração'],
  ['cozinha', '🍳', 'Cozinha'],
  ['bebidas', '🍷', 'Bebidas'],
  ['doces', '🍫', 'Chocolates e doces'],
  ['esporte', '⚽', 'Esporte e fitness'],
  ['brinquedos', '🧸', 'Brinquedos'],
  ['plantas', '🌿', 'Plantas e jardim'],
  ['papelaria', '✏️', 'Papelaria'],
  ['pet', '🐶', 'Pet'],
  ['experiencias', '🎟️', 'Experiências'],
  ['vale', '💳', 'Vale-presente'],
];
const CAT = Object.fromEntries(CATS.map((c) => [c[0], c]));

const ICON = {
  voltar: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>`,
  olho: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>`,
  zap: '💬',
};

const GIFT = `<svg class="gift" viewBox="0 0 120 120" aria-hidden="true">
  <g class="caixa">
    <rect x="18" y="54" width="84" height="56" rx="7" fill="#b8322a"/>
    <rect x="18" y="54" width="84" height="10" fill="#000" opacity=".12"/>
    <rect x="53" y="54" width="14" height="56" fill="#d9a441"/>
  </g>
  <g class="tampa">
    <path d="M60 40 C 44 14, 22 24, 38 40 Z" fill="#e0b25a"/>
    <path d="M60 40 C 76 14, 98 24, 82 40 Z" fill="#e0b25a"/>
    <rect x="12" y="38" width="96" height="20" rx="6" fill="#93231c"/>
    <rect x="53" y="38" width="14" height="20" fill="#d9a441"/>
    <circle cx="60" cy="38" r="6" fill="#c08a2c"/>
  </g>
</svg>`;

function toast(msg) {
  $$('.toast').forEach((t) => t.remove());
  const t = document.createElement('div');
  t.className = 'toast';
  t.setAttribute('role', 'status');
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.classList.add('sai'), 2800);
  setTimeout(() => t.remove(), 3200);
}

function ocupado(btn, texto) {
  const orig = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = `<span class="spin-sm"></span> ${esc(texto)}`;
  return () => {
    btn.disabled = false;
    btn.innerHTML = orig;
  };
}

function confirmar({ titulo, texto, ok = 'Confirmar', perigo = false }) {
  return new Promise((res) => {
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<div class="modal" role="dialog" aria-modal="true">
      <h3>${esc(titulo)}</h3><p class="muted">${texto}</p>
      <div class="linha"><button class="btn ghost" data-n>Cancelar</button><button class="btn ${perigo ? 'perigo' : 'primary'}" data-s>${esc(ok)}</button></div>
    </div>`;
    const fim = (v) => {
      bg.remove();
      res(v);
    };
    bg.addEventListener('click', (e) => {
      if (e.target === bg || e.target.closest('[data-n]')) fim(false);
      else if (e.target.closest('[data-s]')) fim(true);
    });
    document.body.appendChild(bg);
    $('[data-s]', bg).focus();
  });
}

function cor(nome) {
  let h = 7;
  for (const ch of nome) h = (h * 31 + ch.codePointAt(0)) % 360;
  return `hsl(${h} 45% 40%)`;
}
function avatar(nome, cls = '') {
  const n = String(nome || '?').trim() || '?';
  return `<span class="av ${cls}" style="background:${cor(n)}" aria-hidden="true">${esc([...n][0].toUpperCase())}</span>`;
}
const primeiroNome = (n) => String(n || '').trim().split(/\s+/)[0];

function confete() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = document.createElement('canvas');
  cv.className = 'confete';
  document.body.appendChild(cv);
  const ctx = cv.getContext('2d');
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const W = (cv.width = innerWidth * dpr);
  const H = (cv.height = innerHeight * dpr);
  const cores = ['#b8322a', '#1e5b47', '#d9a441', '#f1dfbd', '#e76f51', '#2d7d61'];
  const ps = Array.from({ length: 150 }, () => ({
    x: W / 2 + (Math.random() - 0.5) * W * 0.4,
    y: H * 0.42,
    vx: (Math.random() - 0.5) * 20 * dpr,
    vy: (-Math.random() * 17 - 6) * dpr,
    s: (5 + Math.random() * 6) * dpr,
    r: Math.random() * 6,
    vr: (Math.random() - 0.5) * 0.35,
    c: cores[(Math.random() * cores.length) | 0],
  }));
  const t0 = performance.now();
  (function quadro(t) {
    ctx.clearRect(0, 0, W, H);
    for (const p of ps) {
      p.vy += 0.42 * dpr;
      p.vx *= 0.985;
      p.x += p.vx;
      p.y += p.vy;
      p.r += p.vr;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.r);
      ctx.fillStyle = p.c;
      ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      ctx.restore();
    }
    if (t - t0 < 3200) requestAnimationFrame(quadro);
    else cv.remove();
  })(t0);
}

function msgErro(e) {
  const c = String(e?.code || e?.message || e || '');
  if (c === 'restricoes') return 'Com essas restrições não dá para sortear. Remova alguma e tente de novo.';
  if (c.includes('permission-denied') || c.includes('insufficient permissions'))
    return 'Sem permissão para fazer isso agora (as inscrições podem estar fechadas).';
  if (c.includes('unavailable') || c.includes('network') || c.includes('Failed to fetch'))
    return 'Sem conexão. Confira sua internet e tente de novo.';
  if (/auth\/(invalid-credential|wrong-password|user-not-found|invalid-email|invalid-login)/.test(c))
    return 'E-mail ou senha de organizador incorretos.';
  if (c.includes('auth/too-many-requests')) return 'Muitas tentativas. Espere um pouco e tente de novo.';
  return 'Algo deu errado: ' + (e?.message || c);
}

/* ---------- sessão do participante neste aparelho ---------- */
const K_SESSAO = 'amigo-secreto-sessao';
function salvarSessao(s, raw) {
  localStorage.setItem(K_SESSAO, JSON.stringify({ email: s.email, chave: s.chave, nome: s.nome, k: C.b64(raw) }));
}
async function restaurarSessao() {
  try {
    const j = JSON.parse(localStorage.getItem(K_SESSAO) || 'null');
    if (!j) return null;
    return { email: j.email, chave: j.chave, nome: j.nome, aes: await C.importarAes(C.unb64(j.k)) };
  } catch {
    return null;
  }
}
function sair() {
  sessao = null;
  localStorage.removeItem(K_SESSAO);
}

/* ---------- evento ---------- */
const ev = () => (estado && estado.evento) || {};
const nomeEvento = () => ev().nome || 'Amigo Secreto da Família';
function fmtData(d) {
  if (!d) return '';
  const x = new Date(d + 'T12:00:00');
  return isNaN(x) ? d : x.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
}
const fmtHora = (h) => (h ? h.replace(/:00$/, 'h').replace(':', 'h') : '');
const fmtQuando = (ms) =>
  ms ? new Date(ms).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', ' às') : '';
function diasPara(d) {
  if (!d) return null;
  const alvo = new Date(d + 'T00:00:00');
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  return Math.round((alvo - hoje) / 864e5);
}
function contagem(d) {
  const n = diasPara(d);
  if (n == null || isNaN(n) || n < 0) return '';
  if (n === 0) return '<b>É hoje!</b> 🎉';
  if (n === 1) return 'É <b>amanhã</b>! 🤩';
  return `Faltam <b>${n}</b> dias`;
}
const linkWhats = (t) => `https://wa.me/?text=${encodeURIComponent(t)}`;
const textoConvite = () =>
  `🎁 *${nomeEvento()}*\n\nEntra no link pra participar do amigo secreto e contar o que você quer ganhar:\n${URL_SITE}` +
  (ev().data ? `\n\n📅 ${fmtData(ev().data)}${ev().hora ? ' · ' + fmtHora(ev().hora) : ''}` : '') +
  (ev().valor ? `\n💰 ${ev().valor}` : '');
const textoSorteado = () =>
  `🎉 O sorteio do *${nomeEvento()}* foi feito!\n\nEntra no link com seu e-mail e senha pra descobrir quem você tirou (só você vê 🤫):\n${URL_SITE}`;
const textoLembrete = (faltam) =>
  `🎁 Lembrete do *${nomeEvento()}*!\n\nAinda falta ver quem tirou: ${faltam.map((p) => p.nome).join(', ')}.\nEntra aqui com seu e-mail e senha:\n${URL_SITE}`;

/* ---------- pedaços de tela ---------- */
const topbar = (titulo, voltar = '#/') =>
  `<header class="topbar"><a class="voltar" href="${voltar}" aria-label="Voltar">${ICON.voltar}</a><span class="tb-t">${esc(titulo)}</span><span class="tb-sp"></span></header>`;
const rodape = () =>
  `<footer class="rodape"><p>Feito com carinho para a família 🎄</p><a href="#/admin">Área do organizador</a></footer>`;
const campoSenha = (ac, nome = 'senha') =>
  `<div class="senha"><input name="${nome}" type="password" autocomplete="${ac}" autocapitalize="off" autocorrect="off" spellcheck="false" required><button type="button" class="olho" aria-label="Mostrar senha">${ICON.olho}</button></div>`;
function ligarOlhos(raiz) {
  $$('.olho', raiz).forEach((b) => {
    b.onclick = () => {
      const i = b.previousElementSibling;
      i.type = i.type === 'password' ? 'text' : 'password';
    };
  });
}

function hero() {
  const e = ev();
  const c = contagem(e.data);
  const ano = e.data ? e.data.slice(0, 4) : new Date().getFullYear();
  return `<header class="hero"><div class="neve" aria-hidden="true"></div><div class="hero-in">
    <span class="selo">🎄 Amigo secreto ${esc(ano)}</span>
    <h1>${esc(nomeEvento())}</h1>
    ${c ? `<p class="contagem">${c}</p>` : ''}
  </div></header>`;
}

function infoEvento() {
  const e = ev();
  const itens = [];
  if (e.data) itens.push(['📅', 'Quando', fmtData(e.data) + (e.hora ? ` · ${fmtHora(e.hora)}` : '')]);
  if (e.local) itens.push(['📍', 'Onde', e.local]);
  if (e.valor) itens.push(['💰', 'Valor do presente', e.valor]);
  if (!itens.length && !e.mensagem) return '';
  return `<section class="card info">
    ${itens.map(([i, k, v]) => `<div class="info-l"><span class="info-i">${i}</span><div><small>${k}</small><b>${esc(v)}</b></div></div>`).join('')}
    ${e.mensagem ? `<p class="recado">${esc(e.mensagem)}</p>` : ''}
  </section>`;
}

const comoFunciona = () => `<section class="card"><h3 class="h3">Como funciona</h3><ol class="passos">
  <li><b>Entre e conte o que quer ganhar</b><span>Até 3 ideias de presente ou as categorias que você curte.</span></li>
  <li><b>O organizador faz o sorteio</b><span>Automático, embaralhado e sem ninguém tirar a si mesmo.</span></li>
  <li><b>Veja quem você tirou</b><span>Com seu e-mail e senha. Só você vê — nem o organizador sabe quem tirou quem. 🤫</span></li>
</ol></section>`;

/* ---------- lista de desejos ---------- */
const linkOk = (l) => /^https?:\/\/[^\s<>"]+$/i.test(l || '');
function corrigeLink(l) {
  l = String(l || '').trim();
  if (!l) return '';
  if (/^https?:\/\//i.test(l)) return l;
  return /^[^\s]+\.[^\s]+$/.test(l) ? 'https://' + l : '';
}

function renderDesejo(d) {
  if (!d) return '<p class="muted">Ainda sem lista de desejos.</p>';
  let h = '';
  if (d.modo === 'surpresa') {
    const cats = (d.cats || []).filter((id) => CAT[id]);
    h += `<p class="small muted" style="margin:0">🎁 Quer ser surpreendido(a) com algo de:</p>
      <div class="chips">${cats.map((id) => `<span class="chip">${CAT[id][1]} ${CAT[id][2]}</span>`).join('')}</div>`;
  } else if (d.ideias && d.ideias.length) {
    h += `<ol class="ideias-v">${d.ideias
      .map((x) => `<li><span>${esc(x.t)}</span>${linkOk(x.l) ? `<a class="lnk" href="${esc(x.l)}" target="_blank" rel="noopener noreferrer">ver exemplo ↗</a>` : ''}</li>`)
      .join('')}</ol>`;
  } else h += '<p class="muted">Ainda sem ideias de presente.</p>';
  const det = [];
  if (d.roupa) det.push(['👕', 'Roupa', d.roupa]);
  if (d.calcado) det.push(['👟', 'Calçado', d.calcado]);
  if (d.gosto) det.push(['💚', 'Curte', d.gosto]);
  if (d.evitar) det.push(['🚫', 'Evitar', d.evitar]);
  if (det.length) h += `<ul class="det">${det.map(([e, k, v]) => `<li><span>${e}</span><span><b>${k}:</b> ${esc(v)}</span></li>`).join('')}</ul>`;
  return h;
}

function validarDesejo(d) {
  if (d.modo === 'ideias' && !d.ideias.length) return 'Escreva pelo menos uma ideia de presente — ou toque em "Me surpreenda".';
  if (d.modo === 'surpresa' && !d.cats.length) return 'Escolha pelo menos uma categoria que você curte — ou toque em "Já sei o que quero".';
  return '';
}

const contaCats = (n) => (n === 0 ? 'nenhuma ainda' : n === 1 ? '1 escolhida' : `${n} escolhidas`);

/** Monta o editor de desejos dentro de `el` e devolve uma função que lê o valor. */
function editorDesejo(el, d0) {
  d0 = d0 || {};
  const d = {
    modo: d0.modo === 'ideias' ? 'ideias' : 'surpresa',
    ideias: (d0.ideias && d0.ideias.length ? d0.ideias : [{ t: '', l: '' }]).map((x) => ({ t: x.t || '', l: x.l || '' })),
    cats: [...(d0.cats || [])],
    roupa: d0.roupa || '',
    calcado: d0.calcado || '',
    gosto: d0.gosto || '',
    evitar: d0.evitar || '',
  };
  let extrasAberto = !!(d.roupa || d.calcado || d.gosto || d.evitar);
  const EX = ['Ex.: Fone de ouvido sem fio', 'Ex.: Livro de receitas', 'Ex.: Camiseta do meu time'];

  const desenhar = () => {
    el.innerHTML = `
      <div class="seg" role="tablist">
        <button type="button" role="tab" data-modo="surpresa" class="${d.modo === 'surpresa' ? 'on' : ''}" aria-selected="${d.modo === 'surpresa'}">🎁 Me surpreenda</button>
        <button type="button" role="tab" data-modo="ideias" class="${d.modo === 'ideias' ? 'on' : ''}" aria-selected="${d.modo === 'ideias'}">🎯 Já sei o que quero</button>
      </div>
      ${
        d.modo === 'ideias'
          ? `<p class="muted small">Coloque até 3 opções de presente — quem te tirar escolhe uma.</p>
        <div>${d.ideias
          .map(
            (x, i) => `<div class="ideia">
            <div class="ideia-n">${i + 1}</div>
            <div class="ideia-f">
              <input data-i="${i}" data-k="t" value="${esc(x.t)}" maxlength="100" placeholder="${EX[i]}" aria-label="Ideia ${i + 1}">
              <input data-i="${i}" data-k="l" value="${esc(x.l)}" maxlength="400" inputmode="url" autocapitalize="off" class="link" placeholder="Link de exemplo (opcional)" aria-label="Link da ideia ${i + 1}">
            </div>
            ${d.ideias.length > 1 ? `<button type="button" class="x" data-rm="${i}" aria-label="Remover ideia ${i + 1}">✕</button>` : ''}
          </div>`,
          )
          .join('')}</div>
        ${d.ideias.length < 3 ? `<button type="button" class="btn ghost small mais" data-add>+ Adicionar outra opção</button>` : ''}`
          : `<div class="multi">
          <span class="multi-ic" aria-hidden="true">✨</span>
          <div class="multi-tx">
            <div class="multi-top"><b>Pode escolher várias!</b><span class="multi-n ${d.cats.length ? 'tem' : ''}" data-cont aria-live="polite">${contaCats(d.cats.length)}</span></div>
            Toque em todas as categorias que você curte.
          </div>
        </div>
        <div class="cats">${CATS.map(
          ([id, emo, nome]) => `<button type="button" class="cat ${d.cats.includes(id) ? 'on' : ''}" data-cat="${id}" aria-pressed="${d.cats.includes(id)}"><span>${emo}</span>${nome}</button>`,
        ).join('')}</div>`
      }
      <details class="extras" ${extrasAberto ? 'open' : ''}>
        <summary>Tamanhos e preferências <span class="muted small" style="font-weight:500">(opcional)</span></summary>
        <div class="grade2">
          <label class="campo"><span>Roupa</span><select data-x="roupa">${['', 'PP', 'P', 'M', 'G', 'GG', 'XG', 'XGG', 'Infantil']
            .map((s) => `<option value="${s}" ${d.roupa === s ? 'selected' : ''}>${s || '—'}</option>`)
            .join('')}</select></label>
          <label class="campo"><span>Calçado</span><input data-x="calcado" inputmode="numeric" maxlength="6" value="${esc(d.calcado)}" placeholder="Ex.: 38"></label>
        </div>
        <label class="campo"><span>Curto / meu estilo</span><input data-x="gosto" maxlength="120" value="${esc(d.gosto)}" placeholder="Ex.: cores neutras, coisas de café"></label>
        <label class="campo"><span>Por favor, evite</span><input data-x="evitar" maxlength="120" value="${esc(d.evitar)}" placeholder="Ex.: perfume doce, chocolate amargo"></label>
      </details>`;
  };

  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || !el.contains(b)) return;
    if (b.dataset.modo) {
      d.modo = b.dataset.modo;
      desenhar();
    } else if ('add' in b.dataset) {
      d.ideias.push({ t: '', l: '' });
      desenhar();
      $(`[data-i="${d.ideias.length - 1}"][data-k="t"]`, el)?.focus();
    } else if (b.dataset.rm != null) {
      d.ideias.splice(+b.dataset.rm, 1);
      desenhar();
    } else if (b.dataset.cat) {
      const id = b.dataset.cat;
      const i = d.cats.indexOf(id);
      if (i >= 0) d.cats.splice(i, 1);
      else d.cats.push(id);
      b.classList.toggle('on', i < 0);
      b.setAttribute('aria-pressed', String(i < 0));
      const cont = $('[data-cont]', el);
      if (cont) {
        cont.textContent = contaCats(d.cats.length);
        cont.classList.toggle('tem', d.cats.length > 0);
      }
    }
  });
  const aoDigitar = (e) => {
    const t = e.target;
    if (t.dataset.i != null) d.ideias[+t.dataset.i][t.dataset.k] = t.value;
    else if (t.dataset.x) d[t.dataset.x] = t.value;
  };
  el.addEventListener('input', aoDigitar);
  el.addEventListener('change', aoDigitar);
  el.addEventListener('toggle', (e) => e.target.matches?.('details.extras') && (extrasAberto = e.target.open), true);
  desenhar();

  return () => {
    const o = { modo: d.modo, roupa: d.roupa, calcado: d.calcado.trim(), gosto: d.gosto.trim(), evitar: d.evitar.trim() };
    if (d.modo === 'ideias') o.ideias = d.ideias.map((x) => ({ t: x.t.trim(), l: corrigeLink(x.l) })).filter((x) => x.t);
    else o.cats = d.cats.filter((id) => CAT[id]);
    return o;
  };
}

/* =================== TELAS =================== */

/* ---------- início ---------- */
function vHome() {
  let qtdAnterior = null;
  const desenhar = () => {
    if (!estado) {
      app.innerHTML = `${hero()}<main class="wrap sobe"><section class="card center">
        <div class="emoji-g pula">🎅</div><h2>Quase lá!</h2>
        <p class="muted">O organizador ainda está preparando o amigo secreto. Volte daqui a pouquinho.</p>
      </section></main>${rodape()}`;
      return;
    }
    const sorteado = estado.status === 'sorteado';
    const nomes = estado.nomes || [];
    const novos = qtdAnterior == null ? 0 : Math.max(0, nomes.length - qtdAnterior);
    qtdAnterior = nomes.length;

    let cta;
    if (sorteado)
      cta = `<section class="card cta festa">
        <div class="emoji-g pula">🎁</div>
        <h2>${sessao ? `${esc(primeiroNome(sessao.nome))}, o sorteio foi feito!` : 'O sorteio foi feito!'}</h2>
        <p class="muted">${sessao ? 'Seu presente está esperando por você.' : 'Entre com seu e-mail e senha para descobrir quem você tirou.'}</p>
        <a class="btn primary big" href="#/minha">Ver quem eu tirei</a>
      </section>`;
    else if (sessao)
      cta = `<section class="card cta">
        <div class="ok-l">${avatar(sessao.nome, 'grande')}<div><b>Oi, ${esc(sessao.nome)}!</b><span class="muted small">Você já está participando ✅</span></div></div>
        <p class="muted small">Quando o sorteio for feito, é só voltar neste link.</p>
        <a class="btn green" href="#/minha">Minha área · editar meus desejos</a>
      </section>`;
    else
      cta = `<section class="card cta">
        <h2>Bora participar?</h2>
        <p class="muted">Leva 1 minutinho: seu nome, e-mail e o que você gostaria de ganhar.</p>
        <a class="btn primary big" href="#/participar">Quero participar 🎁</a>
        <a class="btn ghost" href="#/entrar">Já participo · entrar</a>
      </section>`;

    app.innerHTML = `${hero()}<main class="wrap sobe">
      ${cta}
      ${infoEvento()}
      <section class="card">
        <h3 class="h3">Quem já está participando <span class="pill">${nomes.length}</span></h3>
        ${
          nomes.length
            ? `<div class="pessoas">${nomes
                .map((n, i) => `<span class="pessoa ${i >= nomes.length - novos ? 'pop' : ''}">${avatar(n.n)}${esc(n.n)}</span>`)
                .join('')}</div>`
            : `<p class="muted" style="margin:0">Ninguém ainda — seja o primeiro! 🙋</p>`
        }
      </section>
      ${comoFunciona()}
    </main>${rodape()}`;
  };
  desenhar();
  aoMudarEstado(desenhar);
}

/* ---------- participar ---------- */
function vParticipar() {
  if (!estado) return (location.hash = '#/');
  if (estado.status !== 'aberto') {
    app.innerHTML = `${topbar('Participar')}<main class="wrap"><section class="card center">
      <div class="emoji-g">🔒</div><h2>Inscrições encerradas</h2>
      <p class="muted">O sorteio já foi feito. Se você já participa, entre para ver quem tirou.</p>
      <a class="btn primary" href="#/entrar">Ver quem eu tirei</a>
    </section></main>`;
    return;
  }
  if (sessao) return (location.hash = '#/minha');

  app.innerHTML = `${topbar('Participar')}<main class="wrap">
    <form id="f" class="wrap" style="padding:0" novalidate>
      <section class="card">
        <h2 class="passo"><i>1</i> Quem é você?</h2>
        <label class="campo"><span>Seu nome</span><input name="nome" required maxlength="40" autocomplete="given-name" placeholder="Como a família te chama"></label>
        <label class="campo"><span>Seu e-mail</span><input name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" required placeholder="voce@email.com"></label>
      </section>
      <section class="card">
        <h2 class="passo"><i>2</i> O que você quer ganhar?</h2>
        <div id="editor"></div>
      </section>
      <section class="card">
        <h2 class="passo"><i>3</i> Crie sua senha secreta</h2>
        <p class="muted small">É com seu e-mail + essa senha que você vai ver quem tirou. Ninguém mais consegue ver — nem o organizador.</p>
        <label class="campo"><span>Senha (mínimo 4 caracteres)</span>${campoSenha('new-password')}
          <small class="dica">Maiúsculas e acentos não fazem diferença. Use algo fácil de lembrar!</small></label>
        <label class="check" style="margin-top:14px"><input type="checkbox" name="lembrar" checked> Lembrar de mim neste celular</label>
      </section>
      <p class="erro" id="erro" role="alert"></p>
      <button class="btn primary big" type="submit">Entrar no amigo secreto 🎁</button>
    </form>
  </main>`;

  const lerDesejo = editorDesejo($('#editor'), null);
  ligarOlhos(app);
  const f = $('#f');
  const erro = (m) => {
    $('#erro').textContent = m;
    if (m) $('#erro').scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    erro('');
    const el = f.elements;
    const nome = el.nome.value.trim().replace(/\s+/g, ' ');
    const email = C.normEmail(el.email.value);
    const senha = el.senha.value;
    const d = lerDesejo();
    if (nome.length < 2) return erro('Coloque seu nome.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return erro('Esse e-mail não parece certo. Confere?');
    const m = validarDesejo(d);
    if (m) return erro(m);
    if (C.normSenha(senha).length < 4) return erro('A senha precisa ter pelo menos 4 caracteres.');

    const btn = f.querySelector('[type=submit]');
    const fim = ocupado(btn, 'Guardando…');
    try {
      const eh = await C.ehEmail(email);
      if (await store.emailExiste(eh)) {
        fim();
        return erro('Esse e-mail já está participando! Volte ao início e toque em "Já participo · entrar".');
      }
      const { chave, aes, raw } = await C.derivar(email, senha);
      const wid = await C.wid(chave);
      const kp = await C.novoParDeChaves(aes);
      const agora = Date.now();
      const ent = { n: nome, t: agora };
      await store.registrar({
        chave,
        wid,
        eh,
        ent,
        p: { nome, email, eh, pub: kp.pub, priv: kp.priv, iv: kp.iv, ent, criadoEm: agora, viuEm: 0 },
        w: { n: nome, d, em: agora },
      });
      sessao = { email, chave, aes, nome };
      if (el.lembrar.checked) salvarSessao(sessao, raw);
      telaSucesso(nome, email, senha);
    } catch (err) {
      console.error(err);
      fim();
      erro(msgErro(err));
    }
  });
}

function telaSucesso(nome, email, senha) {
  app.innerHTML = `${topbar('Pronto!')}<main class="wrap"><section class="card center">
    <div class="emoji-g pula">🎉</div>
    <h2>Você está no amigo secreto, ${esc(primeiroNome(nome))}!</h2>
    <p class="muted">Quando o organizador fizer o sorteio, volte neste link e toque em <b>Ver quem eu tirei</b>.</p>
    <div class="lembrete">
      <small class="muted" style="font-weight:700;text-transform:uppercase;letter-spacing:.06em">Guarde seu acesso</small>
      <div><span>E-mail</span><b>${esc(email)}</b></div>
      <div><span>Senha</span><b class="borrado" tabindex="0" role="button" aria-label="Mostrar senha">${esc(senha)}</b></div>
      <small class="muted">Toque na senha para mostrar. Dica: tire um print desta tela! 📸</small>
    </div>
    <a class="btn primary" href="#/minha">Ir para minha área</a>
    <a class="btn ghost" href="#/">Voltar ao início</a>
  </section></main>`;
  $('.borrado').onclick = (e) => e.currentTarget.classList.toggle('ver');
  window.scrollTo(0, 0);
  confete();
}

/* ---------- entrar ---------- */
function vEntrar() {
  if (sessao) return (location.hash = '#/minha');
  app.innerHTML = `${topbar('Entrar')}<main class="wrap"><form id="f" class="card pilha" novalidate>
    <div class="center"><div class="emoji-g">🔐</div><h2>Entre para ver quem você tirou</h2>
      <p class="muted small" style="margin:0">Use o mesmo e-mail e senha de quando você entrou no amigo secreto.</p></div>
    <label class="campo"><span>Seu e-mail</span><input name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" required></label>
    <label class="campo"><span>Sua senha</span>${campoSenha('current-password')}</label>
    <label class="check"><input type="checkbox" name="lembrar" checked> Lembrar de mim neste celular</label>
    <p class="erro" id="erro" role="alert"></p>
    <button class="btn primary big" type="submit">Entrar</button>
    <details class="faq"><summary>Esqueci minha senha</summary>
      <p>Fale com o organizador. Por segurança, ninguém consegue ver sua senha — nem ele. Ele pode apagar sua inscrição para você se inscrever de novo (se o sorteio já tiver sido feito, ele precisa refazer).</p></details>
    ${estado?.status === 'aberto' ? `<a class="btn ghost" href="#/participar">Ainda não participo</a>` : ''}
  </form></main>`;
  ligarOlhos(app);
  const f = $('#f');
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const erro = (m) => ($('#erro').textContent = m);
    erro('');
    const email = C.normEmail(f.elements.email.value);
    const senha = f.elements.senha.value;
    if (!email || !senha) return erro('Preencha e-mail e senha.');
    const fim = ocupado(f.querySelector('[type=submit]'), 'Conferindo…');
    try {
      const { chave, aes, raw } = await C.derivar(email, senha);
      const p = await store.get('p', chave);
      if (!p) {
        fim();
        return erro('E-mail ou senha não conferem. Confira e tente de novo.');
      }
      await C.abrirChavePrivada(p, aes); // garante que a senha abre a chave
      sessao = { email, chave, aes, nome: p.nome };
      if (f.elements.lembrar.checked) salvarSessao(sessao, raw);
      location.hash = '#/minha';
    } catch (err) {
      console.error(err);
      fim();
      erro(msgErro(err));
    }
  });
}

/* ---------- minha área ---------- */
async function vMinha() {
  if (!sessao) return (location.hash = '#/entrar');
  app.innerHTML = `${topbar('Minha área')}<main class="wrap"><section class="card"><div class="spinner"></div></section></main>`;
  const minhaSessao = sessao;
  let p, w, wid;
  try {
    p = await store.get('p', minhaSessao.chave);
    if (!p) {
      sair();
      toast('Não encontramos sua inscrição. Entre de novo.');
      return (location.hash = '#/entrar');
    }
    wid = await C.wid(minhaSessao.chave);
    w = await store.get('w', wid);
  } catch (e) {
    $('main').innerHTML = `<section class="card center"><p class="erro">${esc(msgErro(e))}</p><br><button class="btn ghost" onclick="location.reload()">Tentar de novo</button></section>`;
    return;
  }
  if (sessao !== minhaSessao || !location.hash.startsWith('#/minha')) return; // trocou de tela

  app.innerHTML = `${topbar('Minha área')}<main class="wrap">
    <section class="card ola">${avatar(p.nome, 'grande')}<div><h2>Oi, ${esc(primeiroNome(p.nome))}!</h2><span class="muted small">${esc(minhaSessao.email)}</span></div>
      <button class="btn ghost small" id="sair">Sair</button></section>
    <section class="card" id="resultado"></section>
    <section class="card" id="meudesejo"></section>
    ${infoEvento()}
  </main>`;
  $('#sair').onclick = () => {
    sair();
    toast('Você saiu deste aparelho.');
    location.hash = '#/';
  };

  let assinatura = null;
  const desenharRes = () => {
    const s = `${estado?.status}|${estado?.sorteadoEm}`;
    if (s === assinatura) return;
    assinatura = s;
    const caixa = $('#resultado');
    if (!caixa) return;
    if (estado?.status === 'sorteado') revelacao(caixa, p);
    else
      caixa.innerHTML = `<div class="center"><div class="emoji-g balanca">⏳</div><h3>O sorteio ainda não foi feito</h3>
        <p class="muted small" style="margin:0">Assim que o organizador sortear, seu amigo secreto aparece aqui. Pode deixar esta tela aberta! 😉</p></div>`;
  };
  desenharRes();
  aoMudarEstado(desenharRes);
  meuDesejo($('#meudesejo'), wid, w);
}

async function abrirResultado(p) {
  const r = await store.get('r', sessao.chave);
  if (!r) throw new Error('sem-resultado');
  const priv = await C.abrirChavePrivada(p, sessao.aes);
  const x = await C.abrirSelado(r, priv);
  let d = null;
  try {
    d = (await store.get('w', x.w))?.d || null;
  } catch {}
  return { nome: x.n, d };
}

function revelacao(el, p) {
  el.innerHTML = `<div class="revela">
    <p class="kicker">Seu amigo secreto</p>
    <button class="presente" type="button" aria-label="Abrir presente e ver quem você tirou">${GIFT}<span>Toque no presente para abrir</span></button>
    <div class="resultado" hidden></div>
  </div>`;
  const btn = $('.presente', el);
  const res = $('.resultado', el);
  btn.onclick = async () => {
    if (btn.classList.contains('abrindo')) return;
    btn.classList.add('abrindo');
    $('span', btn).textContent = 'Abrindo…';
    try {
      const [dados] = await Promise.all([abrirResultado(p), espera(1500)]);
      btn.hidden = true;
      $('.kicker', el).textContent = 'Você tirou';
      res.hidden = false;
      res.innerHTML = `<h2 class="tirou">${esc(dados.nome)}</h2>
        <div class="desejo-box"><h4>🎁 O que ${esc(dados.nome)} quer ganhar</h4>${renderDesejo(dados.d)}</div>
        <p class="psiu">🤫 Psiu! Não conte pra ninguém.</p>
        <button class="btn ghost small" type="button" data-esconder>🙈 Esconder</button>`;
      $('[data-esconder]', res).onclick = () => revelacao(el, p);
      confete();
      if (!p.viuEm) {
        p.viuEm = Date.now();
        store.marcarVisto(sessao.chave).catch(() => {});
      }
    } catch (e) {
      console.error(e);
      btn.classList.remove('abrindo');
      $('span', btn).textContent = 'Toque no presente para abrir';
      toast(e.message === 'sem-resultado' ? 'Seu resultado ainda não está pronto. Tente de novo em instantes.' : msgErro(e));
    }
  };
}

function meuDesejo(el, wid, w) {
  const ver = () => {
    el.innerHTML = `<div class="cab"><h3 class="h3">Minha lista de desejos</h3><button class="btn ghost small" data-editar>✏️ Editar</button></div>
      ${renderDesejo(w?.d)}
      <p class="muted small" style="margin:12px 0 0">Pode mudar quando quiser — quem te tirou vê sempre a versão mais nova.</p>`;
    $('[data-editar]', el).onclick = editar;
  };
  const editar = () => {
    el.innerHTML = `<h3 class="h3">Editar lista de desejos</h3><div id="ed"></div>
      <p class="erro" role="alert" style="margin-top:12px"></p>
      <div class="linha" style="margin-top:14px"><button class="btn ghost" data-cancelar>Cancelar</button><button class="btn primary" data-salvar>Salvar</button></div>`;
    const ler = editorDesejo($('#ed', el), w?.d);
    $('[data-cancelar]', el).onclick = ver;
    $('[data-salvar]', el).onclick = async (e) => {
      const btn = e.currentTarget;
      const d = ler();
      const m = validarDesejo(d);
      if (m) return ($('.erro', el).textContent = m);
      const fim = ocupado(btn, 'Salvando…');
      try {
        await store.atualizarDesejo(wid, d);
        w = { ...(w || {}), d };
        toast('Lista de desejos atualizada! ✨');
        ver();
      } catch (err) {
        fim();
        $('.erro', el).textContent = msgErro(err);
      }
    };
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  ver();
}

/* =================== ORGANIZADOR =================== */
function formEvento(e = {}) {
  return `
    <label class="campo"><span>Nome do amigo secreto</span><input name="nome" maxlength="60" value="${esc(e.nome || 'Amigo Secreto da Família')}"></label>
    <div class="grade2">
      <label class="campo"><span>Dia da troca</span><input name="data" type="date" value="${esc(e.data || '')}"></label>
      <label class="campo"><span>Horário</span><input name="hora" type="time" value="${esc(e.hora || '')}"></label>
    </div>
    <label class="campo"><span>Local</span><input name="local" maxlength="80" value="${esc(e.local || '')}" placeholder="Ex.: Casa da vó"></label>
    <label class="campo"><span>Valor do presente</span><input name="valor" maxlength="40" value="${esc(e.valor || '')}" placeholder="Ex.: Até R$ 100"></label>
    <label class="campo"><span>Recado para a família</span><textarea name="mensagem" rows="3" maxlength="300" placeholder="Ex.: Tragam o presente embrulhado 🎀">${esc(e.mensagem || '')}</textarea></label>`;
}
const lerEvento = (f) => {
  const el = f.elements;
  return {
    nome: el.nome.value.trim() || 'Amigo Secreto da Família',
    data: el.data.value,
    hora: el.hora.value,
    local: el.local.value.trim(),
    valor: el.valor.value.trim(),
    mensagem: el.mensagem.value.trim(),
  };
};

async function carregarAdmin() {
  const [ps, ws, ad] = await Promise.all([store.listar('p'), store.listar('w'), store.getAdmin()]);
  const mapaW = Object.fromEntries(ws.map((w) => [w.id, w]));
  for (const p of ps) {
    p.wid = await C.wid(p.id);
    p.w = mapaW[p.wid];
  }
  ps.sort((a, b) => (a.criadoEm || 0) - (b.criadoEm || 0));
  const ids = new Set(ps.map((p) => p.id));
  const restricoes = (ad.restricoes || []).filter((r) => ids.has(r.a) && ids.has(r.b));
  return { ps, restricoes };
}

/** Sorteio: tenta formar uma roda única (A→B→C→…→A); se as restrições não deixarem, faz um sorteio livre. */
function calcularPares(ids, proibidos) {
  const pode = (a, b) => a !== b && !proibidos.has(a + '|' + b);
  for (let t = 0; t < 4000; t++) {
    const o = C.embaralhar(ids.slice());
    if (o.every((a, i) => pode(a, o[(i + 1) % o.length]))) return new Map(o.map((a, i) => [a, o[(i + 1) % o.length]]));
  }
  for (let t = 0; t < 20000; t++) {
    const alvo = C.embaralhar(ids.slice());
    if (ids.every((a, i) => pode(a, alvo[i]))) return new Map(ids.map((a, i) => [a, alvo[i]]));
  }
  return null;
}

async function executarSorteio(ps, restricoes) {
  const proibidos = new Set();
  restricoes.forEach(({ a, b }) => {
    proibidos.add(a + '|' + b);
    proibidos.add(b + '|' + a);
  });
  const ids = ps.map((p) => p.id);
  const pares = calcularPares(ids, proibidos);
  if (!pares) throw new Error('restricoes');
  const porId = Object.fromEntries(ps.map((p) => [p.id, p]));
  // Cada resultado é trancado com a chave pública de quem vai ver. O mapa "pares" some depois daqui.
  const resultados = await Promise.all(
    ids.map(async (g) => {
      const rec = porId[pares.get(g)];
      return { chave: g, sel: await C.selarPara(porId[g].pub, { n: rec.nome, w: rec.wid }) };
    }),
  );
  await store.gravarSorteio(resultados, ids);
}

function animacaoSorteio(nomes) {
  const bg = document.createElement('div');
  bg.className = 'modal-bg meio';
  bg.innerHTML = `<div class="modal sorteando"><div class="emoji-g gira">🎲</div><h3>Embaralhando os nomes…</h3><p class="nome-giro"></p></div>`;
  document.body.appendChild(bg);
  const alvo = $('.nome-giro', bg);
  const t = setInterval(() => (alvo.textContent = nomes[(Math.random() * nomes.length) | 0]), 85);
  return (ok) => {
    clearInterval(t);
    if (!ok) return bg.remove();
    $('.modal', bg).innerHTML = `<div class="emoji-g pula">🎉</div><h3>Sorteio feito!</h3>
      <p class="muted small">Ninguém — nem você — sabe quem tirou quem. Agora é avisar a família!</p>
      <a class="btn whats" target="_blank" rel="noopener" href="${linkWhats(textoSorteado())}">${ICON.zap} Avisar no WhatsApp</a>
      <button class="btn ghost" data-fechar>Fechar</button>`;
    $('[data-fechar]', bg).onclick = () => bg.remove();
    confete();
  };
}

async function copiar(txt) {
  try {
    await navigator.clipboard.writeText(txt);
  } catch {
    const i = document.createElement('textarea');
    i.value = txt;
    document.body.appendChild(i);
    i.select();
    document.execCommand('copy');
    i.remove();
  }
  toast('Link copiado! 📋');
}

function vAdmin() {
  let user = null;
  let aba = 'pessoas';
  let dados = null;
  let carregando = 0;
  let assinatura = '';
  app.innerHTML = `${topbar('Organizador')}<main class="wrap" id="adm"><section class="card"><div class="spinner"></div></section></main>`;
  const main = () => $('#adm');

  const telaLogin = () => {
    main().innerHTML = `<form class="card pilha" id="fl" novalidate>
      <div class="center"><div class="emoji-g">🎅</div><h2>Área do organizador</h2>
      <p class="muted small" style="margin:0">${
        store.modo === 'demo'
          ? 'Modo demonstração: use qualquer e-mail e a senha <b>demo</b>.'
          : 'Entre com o e-mail e a senha de organizador que você cadastrou no Firebase.'
      }</p></div>
      <label class="campo"><span>E-mail</span><input name="email" type="email" inputmode="email" autocomplete="username" autocapitalize="off" spellcheck="false" required></label>
      <label class="campo"><span>Senha</span>${campoSenha('current-password')}</label>
      <p class="erro" role="alert"></p>
      <button class="btn primary big" type="submit">Entrar</button>
    </form>`;
    ligarOlhos(main());
    const f = $('#fl');
    f.onsubmit = async (e) => {
      e.preventDefault();
      const fim = ocupado(f.querySelector('[type=submit]'), 'Entrando…');
      try {
        await store.login(f.elements.email.value.trim(), f.elements.senha.value);
      } catch (err) {
        fim();
        $('.erro', f).textContent = msgErro(err);
      }
    };
  };

  const telaSetup = () => {
    main().innerHTML = `<form class="card" id="fs" novalidate>
      <div class="center" style="margin-bottom:16px"><div class="emoji-g">🎄</div><h2>Vamos montar o amigo secreto</h2>
      <p class="muted small" style="margin:0">Você pode mudar tudo isso depois.</p></div>
      ${formEvento()}
      <p class="erro" role="alert" style="margin-top:12px"></p>
      <button class="btn primary big" type="submit" style="margin-top:16px">Abrir inscrições 🎁</button>
    </form>`;
    const f = $('#fs');
    f.onsubmit = async (e) => {
      e.preventDefault();
      const fim = ocupado(f.querySelector('[type=submit]'), 'Criando…');
      try {
        await store.iniciarEstado(lerEvento(f));
        toast('Inscrições abertas! Agora é só mandar o link. 🎉');
      } catch (err) {
        fim();
        $('.erro', f).textContent = semPermissao(err);
      }
    };
  };

  const semPermissao = (err) =>
    String(err?.code || err?.message || '').includes('permission')
      ? `Esse login não tem permissão de organizador. Confira se o e-mail ${user?.email || ''} está nas regras do Firestore (LEIAME, parte 1, passo 4).`
      : msgErro(err);

  const recarregar = async () => {
    const meu = ++carregando;
    try {
      const d = await carregarAdmin();
      if (meu !== carregando || !$('#adm')) return;
      dados = d;
      desenhar();
    } catch (err) {
      console.error(err);
      if (!$('#adm')) return;
      main().innerHTML = `<section class="card center"><div class="emoji-g">⚠️</div><p class="erro">${esc(semPermissao(err))}</p><br>
        <button class="btn ghost" data-sair>Sair</button></section>`;
      $('[data-sair]', main()).onclick = () => store.logout();
    }
  };

  const atualizar = () => {
    if (!$('#adm')) return;
    if (user === undefined) return;
    if (!user) return telaLogin();
    if (!estado) return telaSetup();
    const s = JSON.stringify([user.email, estado.status, estado.sorteadoEm, (estado.nomes || []).length]);
    if (s !== assinatura || !dados) {
      assinatura = s;
      recarregar();
    }
  };

  const desenhar = () => {
    const { ps } = dados;
    const sorteado = estado.status === 'sorteado';
    const viram = ps.filter((p) => p.viuEm).length;
    const rolagem = window.scrollY;
    main().innerHTML = `
      <section class="card adm-top"><div><small class="muted">Organizador</small><b>${esc(user.email)}</b></div>
        <button class="btn ghost small" data-sair>Sair</button></section>
      <div class="stats">
        <div class="stat"><b>${ps.length}</b><span>participantes</span></div>
        <div class="stat"><b>${sorteado ? '✅' : '📝'}</b><span>${sorteado ? 'sorteio feito' : 'inscrições abertas'}</span></div>
        <div class="stat"><b>${sorteado ? `${viram}/${ps.length}` : '—'}</b><span>já viram quem tiraram</span></div>
      </div>
      <nav class="abas">${[
        ['pessoas', '👥 Pessoas'],
        ['sorteio', '🎲 Sorteio'],
        ['evento', '⚙️ Evento'],
      ]
        .map(([k, t]) => `<button class="${aba === k ? 'on' : ''}" data-aba="${k}">${t}</button>`)
        .join('')}</nav>
      <div id="aba"></div>`;
    $('[data-sair]', main()).onclick = () => store.logout();
    $$('[data-aba]', main()).forEach(
      (b) =>
        (b.onclick = () => {
          aba = b.dataset.aba;
          desenhar();
        }),
    );
    ({ pessoas: abaPessoas, sorteio: abaSorteio, evento: abaEvento })[aba]($('#aba'));
    window.scrollTo(0, rolagem);
  };

  const abaPessoas = (el) => {
    const { ps } = dados;
    const sorteado = estado.status === 'sorteado';
    el.innerHTML = `
      <section class="card">
        <h3 class="h3">Convide a família</h3>
        <div class="link-box"><input readonly value="${esc(URL_SITE)}" aria-label="Link do site"><button class="btn green small" data-copiar>Copiar</button></div>
        <a class="btn whats" target="_blank" rel="noopener" href="${linkWhats(textoConvite())}">${ICON.zap} Enviar convite no WhatsApp</a>
      </section>
      <section class="card">
        <h3 class="h3">Quem já entrou <span class="pill">${ps.length}</span></h3>
        ${
          ps.length
            ? ps
                .map(
                  (p) => `<div class="pcard">
            <div class="prow">${avatar(p.nome)}<div class="pinfo"><b>${esc(p.nome)}</b><span>${esc(p.email)}</span><span>entrou em ${fmtQuando(p.criadoEm)}</span></div>
              ${sorteado ? (p.viuEm ? `<span class="tag ok">👀 viu</span>` : `<span class="tag pend">⏳ não viu</span>`) : ''}</div>
            <details><summary>Lista de desejos</summary>${renderDesejo(p.w?.d)}</details>
            <div class="acoes"><button class="lixo" data-remover="${p.id}">Remover</button></div>
          </div>`,
                )
                .join('')
            : `<p class="muted" style="margin:0">Ninguém entrou ainda. Mande o link no grupo da família! 📲</p>`
        }
        <p class="muted small" style="margin:14px 0 0">💡 Alguém sem celular? Inscreva a pessoa pelo seu mesmo, em "Quero participar" — só desmarque "Lembrar de mim".</p>
      </section>`;
    $('[data-copiar]', el).onclick = () => copiar(URL_SITE);
    $$('[data-remover]', el).forEach(
      (b) =>
        (b.onclick = async () => {
          const p = ps.find((x) => x.id === b.dataset.remover);
          const ok = await confirmar({
            titulo: `Remover ${p.nome}?`,
            texto: sorteado
              ? 'O sorteio já foi feito — remover alguém <b>desfaz o sorteio</b> e reabre as inscrições. Depois é só sortear de novo.'
              : 'A inscrição e a lista de desejos dessa pessoa serão apagadas. Ela pode se inscrever de novo depois.',
            ok: 'Remover',
            perigo: true,
          });
          if (!ok) return;
          try {
            const nomes = (estado.nomes || []).filter((n) => !(n.t === p.ent?.t && n.n === p.ent?.n));
            await store.remover({ chave: p.id, wid: p.wid, eh: p.eh }, nomes);
            if (sorteado) await store.limparSorteio(ps.filter((x) => x.id !== p.id).map((x) => x.id));
            toast(`${p.nome} foi removido(a).`);
          } catch (err) {
            toast(msgErro(err));
          }
        }),
    );
  };

  const abaSorteio = (el) => {
    const { ps, restricoes } = dados;
    const sorteado = estado.status === 'sorteado';
    const viram = ps.filter((p) => p.viuEm).length;
    const faltam = ps.filter((p) => !p.viuEm);
    const nome = (id) => ps.find((p) => p.id === id)?.nome || '?';
    const opcoes = ps.map((p) => `<option value="${p.id}">${esc(p.nome)}</option>`).join('');
    el.innerHTML = `
      ${
        sorteado
          ? `<section class="card center">
          <div class="emoji-g">✅</div><h3>Sorteio feito!</h3>
          <p class="muted small">Em ${fmtQuando(estado.sorteadoEm)}. Cada pessoa só consegue abrir o próprio resultado com a senha dela — nem você consegue ver quem tirou quem.</p>
          <div class="progresso"><div class="bar"><i style="width:${ps.length ? (viram / ps.length) * 100 : 0}%"></i></div>
            <small class="muted">${viram} de ${ps.length} já viram quem tiraram</small></div>
          ${
            faltam.length
              ? `<p class="small" style="text-align:left">Ainda não viram: <b>${faltam.map((p) => esc(p.nome)).join(', ')}</b></p>
                 <a class="btn whats" target="_blank" rel="noopener" href="${linkWhats(textoLembrete(faltam))}">${ICON.zap} Mandar lembrete</a>`
              : `<p class="small" style="margin:0">Todo mundo já viu! 🎉</p>`
          }
          <a class="btn ghost" target="_blank" rel="noopener" href="${linkWhats(textoSorteado())}">${ICON.zap} Avisar que o sorteio saiu</a>
        </section>
        <section class="card">
          <h3 class="h3">Precisa mudar algo?</h3>
          <button class="btn ghost" data-refazer>🔁 Refazer o sorteio</button>
          <button class="btn ghost" data-reabrir>🔓 Reabrir inscrições (desfaz o sorteio)</button>
        </section>`
          : `<section class="card center">
          <div class="emoji-g">🎲</div><h3>Pronto para sortear?</h3>
          <p class="muted small">${ps.length} pessoa(s) inscrita(s). ${
            ps.length < 3 ? 'Precisa de pelo menos 3 para sortear.' : 'Depois do sorteio as inscrições fecham e cada um pode ver quem tirou.'
          }</p>
          <button class="btn primary big" data-sortear ${ps.length < 3 ? 'disabled' : ''}>Sortear agora</button>
        </section>`
      }
      <section class="card">
        <h3 class="h3">Quem não pode tirar quem</h3>
        <p class="muted small">Ex.: casais ou quem mora junto. Vale para os dois lados.</p>
        ${
          restricoes.length
            ? `<ul class="restr">${restricoes
                .map((r, i) => `<li><span>${esc(nome(r.a))}<i>↔</i>${esc(nome(r.b))}</span><button class="x" data-rmr="${i}" aria-label="Remover restrição">✕</button></li>`)
                .join('')}</ul>`
            : ''
        }
        ${
          ps.length >= 2
            ? `<div class="restr-add"><select data-ra aria-label="Pessoa"><option value="">Pessoa…</option>${opcoes}</select>
               <select data-rb aria-label="Não pode tirar"><option value="">Não tira…</option>${opcoes}</select>
               <button class="btn green small" data-addr>Adicionar restrição</button></div>`
            : '<p class="muted small" style="margin:0">Precisa de pelo menos 2 pessoas inscritas.</p>'
        }
        ${sorteado ? '<p class="muted small" style="margin:12px 0 0">Mudanças aqui só valem se você refizer o sorteio.</p>' : ''}
      </section>`;

    const sortear = async () => {
      const fimAnim = animacaoSorteio(ps.map((p) => p.nome));
      try {
        await Promise.all([executarSorteio(ps, restricoes), espera(2200)]);
        fimAnim(true);
      } catch (err) {
        console.error(err);
        fimAnim(false);
        toast(msgErro(err));
      }
    };
    const bS = $('[data-sortear]', el);
    if (bS) bS.onclick = sortear;
    const bR = $('[data-refazer]', el);
    if (bR)
      bR.onclick = async () => {
        const ok = await confirmar({
          titulo: 'Refazer o sorteio?',
          texto: `Todo mundo vai tirar uma pessoa nova. ${viram ? `<b>${viram} pessoa(s) já viram</b> o resultado atual — avise a família!` : ''}`,
          ok: 'Refazer',
          perigo: true,
        });
        if (ok) sortear();
      };
    const bA = $('[data-reabrir]', el);
    if (bA)
      bA.onclick = async () => {
        const ok = await confirmar({
          titulo: 'Reabrir inscrições?',
          texto: 'O sorteio atual será apagado para que mais gente possa entrar. Depois você sorteia de novo.',
          ok: 'Reabrir',
          perigo: true,
        });
        if (!ok) return;
        try {
          await store.limparSorteio(ps.map((p) => p.id));
          toast('Inscrições reabertas.');
        } catch (err) {
          toast(msgErro(err));
        }
      };
    const salvarRestr = async (lista) => {
      try {
        await store.salvarAdmin({ restricoes: lista });
        dados.restricoes = lista;
        desenhar();
      } catch (err) {
        toast(msgErro(err));
      }
    };
    const bAdd = $('[data-addr]', el);
    if (bAdd)
      bAdd.onclick = () => {
        const a = $('[data-ra]', el).value;
        const b = $('[data-rb]', el).value;
        if (!a || !b) return toast('Escolha as duas pessoas.');
        if (a === b) return toast('Escolha duas pessoas diferentes.');
        if (restricoes.some((r) => (r.a === a && r.b === b) || (r.a === b && r.b === a))) return toast('Essa restrição já existe.');
        salvarRestr([...restricoes, { a, b }]);
      };
    $$('[data-rmr]', el).forEach((b) => (b.onclick = () => salvarRestr(restricoes.filter((_, i) => i !== +b.dataset.rmr))));
  };

  const abaEvento = (el) => {
    el.innerHTML = `
      <form class="card" id="fe" novalidate>
        <h3 class="h3">Dados do evento</h3>
        ${formEvento(ev())}
        <button class="btn primary" type="submit" style="margin-top:16px">Salvar</button>
      </form>
      <section class="card zona">
        <h3 class="h3">Ano que vem 🎄</h3>
        <p class="muted small">Apaga todas as inscrições, desejos e o sorteio para começar um amigo secreto novo. Os dados do evento continuam.</p>
        <button class="btn ghost texto-perigo" data-zerar>Começar do zero</button>
      </section>`;
    const f = $('#fe', el);
    f.onsubmit = async (e) => {
      e.preventDefault();
      const fim = ocupado(f.querySelector('[type=submit]'), 'Salvando…');
      try {
        await store.salvarEstado({ evento: lerEvento(f) });
        toast('Evento atualizado! ✨');
      } catch (err) {
        toast(msgErro(err));
      }
      fim();
    };
    $('[data-zerar]', el).onclick = async () => {
      const ok = await confirmar({
        titulo: 'Começar do zero?',
        texto: `Isso apaga <b>todas as ${dados.ps.length} inscrições</b>, listas de desejos e o sorteio. Não dá para desfazer.`,
        ok: 'Apagar tudo',
        perigo: true,
      });
      if (!ok) return;
      try {
        await store.zerar();
        toast('Tudo limpo. Inscrições abertas de novo!');
      } catch (err) {
        toast(msgErro(err));
      }
    };
  };

  user = undefined;
  limpar.push(
    store.onAuth((u) => {
      user = u;
      dados = null;
      assinatura = '';
      atualizar();
    }),
  );
  aoMudarEstado(atualizar);
}

/* =================== início do app =================== */
const ROTAS = { '': vHome, participar: vParticipar, entrar: vEntrar, minha: vMinha, admin: vAdmin };

function rota() {
  limpar.forEach((f) => {
    try {
      f();
    } catch {}
  });
  limpar = [];
  $$('.modal-bg').forEach((m) => m.remove());
  const nome = location.hash.replace(/^#\/?/, '').split(/[?/]/)[0];
  window.scrollTo(0, 0);
  (ROTAS[nome] || vHome)();
}

function telaErro(msg, err) {
  app.innerHTML = `<main class="wrap"><section class="card center" style="margin-top:40px">
    <div class="emoji-g">⚠️</div><h2>Ops!</h2><p>${msg}</p>
    <p class="muted small">${esc(err?.code || err?.message || '')}</p>
    <button class="btn ghost" onclick="location.reload()">Tentar de novo</button></section></main>`;
}

async function iniciar() {
  try {
    store = await criarStore(firebaseConfig);
  } catch (e) {
    console.error(e);
    return telaErro('Não foi possível carregar o banco de dados. Confira sua internet e o arquivo <b>config.js</b>.', e);
  }
  if (store.modo === 'demo') {
    document.body.insertAdjacentHTML(
      'afterbegin',
      `<div class="demo-bar">🧪 Modo demonstração — os dados ficam só neste aparelho. <a href="#/admin">Organizador: senha <b>demo</b></a></div>`,
    );
  }
  sessao = await restaurarSessao();
  let pronto = false;
  store.onEstado(
    (e) => {
      estado = e;
      document.title = nomeEvento();
      if (!pronto) {
        pronto = true;
        rota();
        window.addEventListener('hashchange', rota);
      } else ouvintesEstado.forEach((f) => f(e));
    },
    (err) => {
      console.error(err);
      if (!pronto) {
        pronto = true;
        telaErro('Não consegui ler os dados do amigo secreto. Se você é o organizador, confira os passos 3 e 4 do LEIAME (banco e regras).', err);
      } else toast('Conexão perdida. Recarregue a página.');
    },
  );
}

/* =================== atualização automática =================== */
// O GitHub Pages manda o celular guardar os arquivos por 10 minutos.
// Cada publicação troca o "?v=" no index.html; aqui o site confere se já
// existe versão nova e, se existir, abre de novo buscando os arquivos novos.
const VERSAO = new URL(import.meta.url).searchParams.get('v') || '';
let mexeu = false; // a pessoa já digitou algo nesta tela? então não recarrega sozinho
document.addEventListener('input', () => (mexeu = true), true);

async function versaoNoAr() {
  try {
    const r = await fetch(`${location.pathname}?checar=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return '';
    return ((await r.text()).match(/app\.js\?v=([\w.-]+)/) || [])[1] || '';
  } catch {
    return '';
  }
}

function abrirVersao(v) {
  const u = new URL(location.href);
  u.searchParams.set('v', v);
  location.replace(u.href);
}

async function checarAtualizacao() {
  if (!VERSAO) return;
  const v = await versaoNoAr();
  if (!v || v === VERSAO) return;
  let jaTentou = false;
  try {
    jaTentou = sessionStorage.getItem('amigo-secreto-v') === v;
    sessionStorage.setItem('amigo-secreto-v', v);
  } catch {}
  if (!mexeu && !jaTentou) return abrirVersao(v);
  if ($('.atualizar')) return;
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'atualizar';
  b.textContent = '🔄 Tem novidade no site. Toque para atualizar';
  b.onclick = () => abrirVersao(v);
  document.body.appendChild(b);
}

checarAtualizacao();
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && checarAtualizacao());

iniciar();
