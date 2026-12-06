// Onde os dados ficam guardados.
// - Com o Firebase configurado (config.js): banco Firestore grátis, protegido por regras.
// - Sem configuração: MODO DEMONSTRAÇÃO, tudo no próprio aparelho (localStorage).
//
// Coleções:
//   config/estado  -> público: status, dados do evento, nomes de quem entrou
//   p/{chave}      -> inscrição (só acha quem sabe e-mail + senha)
//   w/{wid}        -> lista de desejos
//   e/{hash}       -> trava de e-mail (evita duplicado)
//   r/{chave}      -> resultado do sorteio, criptografado para a pessoa
//   admin/dados    -> só organizador (restrições)

const FIREBASE_V = '12.6.0';

export async function criarStore(cfg) {
  if (!cfg || !cfg.apiKey) return storeDemo();
  return storeFirebase(cfg);
}

/* ======================= Firebase ======================= */
async function storeFirebase(cfg) {
  const base = `https://www.gstatic.com/firebasejs/${FIREBASE_V}/`;
  const [{ initializeApp }, F, A] = await Promise.all([
    import(base + 'firebase-app.js'),
    import(base + 'firebase-firestore.js'),
    import(base + 'firebase-auth.js'),
  ]);
  const app = initializeApp(cfg);
  const db = F.getFirestore(app);
  const auth = A.getAuth(app);
  const ref = (c, id) => F.doc(db, c, id);
  const EST = () => ref('config', 'estado');

  // Executa operações em lotes atômicos (limite do Firestore: 500 por lote)
  async function emLotes(ops) {
    for (let i = 0; i < ops.length; i += 450) {
      const b = F.writeBatch(db);
      ops.slice(i, i + 450).forEach((op) => op(b));
      await b.commit();
    }
  }

  return {
    modo: 'firebase',
    onEstado: (cb, onErr) => F.onSnapshot(EST(), (s) => cb(s.exists() ? s.data() : null), onErr),
    get: async (c, id) => {
      const s = await F.getDoc(ref(c, id));
      return s.exists() ? s.data() : null;
    },
    emailExiste: async (eh) => (await F.getDoc(ref('e', eh))).exists(),
    registrar: async ({ chave, wid, eh, ent, p, w }) => {
      const b = F.writeBatch(db);
      b.set(ref('e', eh), { em: Date.now() });
      b.set(ref('p', chave), p);
      b.set(ref('w', wid), w);
      b.update(EST(), { nomes: F.arrayUnion(ent) });
      await b.commit();
    },
    atualizarDesejo: (wid, d) => F.updateDoc(ref('w', wid), { d, em: Date.now() }),
    marcarVisto: (chave) => F.updateDoc(ref('p', chave), { viuEm: Date.now() }),

    // ---- organizador ----
    onAuth: (cb) => A.onAuthStateChanged(auth, (u) => cb(u ? { email: u.email } : null)),
    login: (email, senha) => A.signInWithEmailAndPassword(auth, email, senha),
    logout: () => A.signOut(auth),
    listar: async (c) => (await F.getDocs(F.collection(db, c))).docs.map((d) => ({ id: d.id, ...d.data() })),
    iniciarEstado: (evento) =>
      F.setDoc(EST(), { status: 'aberto', evento, nomes: [], sorteadoEm: 0, criadoEm: Date.now() }),
    salvarEstado: (patch) => F.updateDoc(EST(), patch),
    getAdmin: async () => {
      const s = await F.getDoc(ref('admin', 'dados'));
      return s.exists() ? s.data() : { restricoes: [] };
    },
    salvarAdmin: (dados) => F.setDoc(ref('admin', 'dados'), dados),
    gravarSorteio: (resultados, chaves) =>
      emLotes([
        ...resultados.map((r) => (b) => b.set(ref('r', r.chave), r.sel)),
        ...chaves.map((c) => (b) => b.update(ref('p', c), { viuEm: 0 })),
        (b) => b.update(EST(), { status: 'sorteado', sorteadoEm: Date.now() }),
      ]),
    limparSorteio: (chaves) =>
      emLotes([
        ...chaves.map((c) => (b) => b.delete(ref('r', c))),
        (b) => b.update(EST(), { status: 'aberto', sorteadoEm: 0 }),
      ]),
    remover: ({ chave, wid, eh }, nomes) =>
      emLotes([
        (b) => b.delete(ref('p', chave)),
        (b) => b.delete(ref('w', wid)),
        (b) => b.delete(ref('e', eh)),
        (b) => b.delete(ref('r', chave)),
        (b) => b.update(EST(), { nomes }),
      ]),
    zerar: async () => {
      const ops = [];
      for (const c of ['p', 'w', 'e', 'r']) {
        (await F.getDocs(F.collection(db, c))).docs.forEach((d) => ops.push((b) => b.delete(d.ref)));
      }
      ops.push((b) => b.update(EST(), { status: 'aberto', nomes: [], sorteadoEm: 0 }));
      ops.push((b) => b.set(ref('admin', 'dados'), { restricoes: [] }));
      await emLotes(ops);
    },
  };
}

/* ================= Modo demonstração (localStorage) ================= */
function storeDemo() {
  const K = 'amigo-secreto-demo';
  const KA = K + '-admin';
  const vazio = () => ({ config: {}, p: {}, w: {}, e: {}, r: {}, admin: {} });
  const clone = (v) => (v == null ? null : JSON.parse(JSON.stringify(v)));
  const ler = () => {
    try {
      return JSON.parse(localStorage.getItem(K)) || vazio();
    } catch {
      return vazio();
    }
  };
  const ouvintes = new Set();
  const avisar = () => {
    const e = clone(ler().config.estado);
    ouvintes.forEach((f) => f(e));
  };
  const gravar = (db) => {
    localStorage.setItem(K, JSON.stringify(db));
    setTimeout(avisar);
  };
  const mudar = async (fn) => {
    await espera(150);
    const db = ler();
    fn(db);
    gravar(db);
  };
  window.addEventListener('storage', (ev) => {
    if (ev.key === K) avisar();
  });
  const negado = () => Object.assign(new Error('permission-denied'), { code: 'permission-denied' });

  const authOuv = new Set();
  const usuario = () => JSON.parse(sessionStorage.getItem(KA) || 'null');
  const avisarAuth = () => authOuv.forEach((f) => f(usuario()));

  return {
    modo: 'demo',
    onEstado: (cb) => {
      ouvintes.add(cb);
      setTimeout(() => cb(clone(ler().config.estado)));
      return () => ouvintes.delete(cb);
    },
    get: async (c, id) => {
      await espera(120);
      return clone(ler()[c]?.[id]);
    },
    emailExiste: async (eh) => !!ler().e[eh],
    registrar: ({ chave, wid, eh, ent, p, w }) =>
      mudar((db) => {
        const est = db.config.estado;
        if (!est || est.status !== 'aberto' || db.e[eh] || db.p[chave]) throw negado();
        db.e[eh] = { em: Date.now() };
        db.p[chave] = p;
        db.w[wid] = w;
        est.nomes.push(ent);
      }),
    atualizarDesejo: (wid, d) =>
      mudar((db) => {
        if (!db.w[wid]) throw negado();
        Object.assign(db.w[wid], { d, em: Date.now() });
      }),
    marcarVisto: (chave) =>
      mudar((db) => {
        if (db.p[chave]) db.p[chave].viuEm = Date.now();
      }),

    onAuth: (cb) => {
      authOuv.add(cb);
      setTimeout(() => cb(usuario()));
      return () => authOuv.delete(cb);
    },
    login: async (email, senha) => {
      await espera(300);
      if (senha !== 'demo') throw Object.assign(new Error('auth'), { code: 'auth/invalid-credential' });
      sessionStorage.setItem(KA, JSON.stringify({ email: email || 'organizador@demo' }));
      avisarAuth();
    },
    logout: async () => {
      sessionStorage.removeItem(KA);
      avisarAuth();
    },
    listar: async (c) => {
      await espera(150);
      return Object.entries(ler()[c] || {}).map(([id, v]) => ({ id, ...clone(v) }));
    },
    iniciarEstado: (evento) =>
      mudar((db) => {
        db.config.estado = { status: 'aberto', evento, nomes: [], sorteadoEm: 0, criadoEm: Date.now() };
      }),
    salvarEstado: (patch) =>
      mudar((db) => {
        Object.assign(db.config.estado, clone(patch));
      }),
    getAdmin: async () => clone(ler().admin.dados) || { restricoes: [] },
    salvarAdmin: (dados) =>
      mudar((db) => {
        db.admin.dados = clone(dados);
      }),
    gravarSorteio: (resultados, chaves) =>
      mudar((db) => {
        resultados.forEach((r) => (db.r[r.chave] = r.sel));
        chaves.forEach((c) => db.p[c] && (db.p[c].viuEm = 0));
        Object.assign(db.config.estado, { status: 'sorteado', sorteadoEm: Date.now() });
      }),
    limparSorteio: (chaves) =>
      mudar((db) => {
        chaves.forEach((c) => delete db.r[c]);
        Object.assign(db.config.estado, { status: 'aberto', sorteadoEm: 0 });
      }),
    remover: ({ chave, wid, eh }, nomes) =>
      mudar((db) => {
        delete db.p[chave];
        delete db.w[wid];
        delete db.e[eh];
        delete db.r[chave];
        db.config.estado.nomes = clone(nomes);
      }),
    zerar: () =>
      mudar((db) => {
        Object.assign(db, { p: {}, w: {}, e: {}, r: {} });
        db.admin.dados = { restricoes: [] };
        Object.assign(db.config.estado, { status: 'aberto', nomes: [], sorteadoEm: 0 });
      }),
  };
}

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
