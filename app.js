/* Site de Produto — modelo. © 2026 Enzo Barbatto — Sparo Automações. Uso conforme LICENCA.md.
 *
 * Partes (cada uma funciona sozinha; apague a que o seu site não usar):
 *   1. abertura e menu
 *   2. revelações e títulos que se montam letra por letra
 *   3. trocador de variante: produto, flutuantes, textos e cor do "mundo" mudam juntos
 *   4 e 5. o pote que viaja com a rolagem e a chegada dos 8 sabores nos cartões
 *   6. seleção (o "+" dos cartões) e o fecho
 *   7. monte o seu: toque e o item cai no produto
 *   8. cena presa curta: a lista acende com a rolagem
 *
 * Regra de ouro: sem JavaScript ou com "reduzir movimento", a página já está
 * completa. Tudo aqui só ANIMA o que já está visível.
 */
(() => {
  "use strict";

  const raiz = document.documentElement;
  const reduzido = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const limitar = (v, a, b) => Math.min(b, Math.max(a, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const faixa = (v, a, b) => limitar((v - a) / (b - a), 0, 1);
  const suave = (t) => t * t * (3 - 2 * t);

  /* ---------- 1. abertura e menu ---------- */
  let abriu = false;
  const abrir = () => { if (!abriu) { abriu = true; raiz.classList.add("pronto"); } };
  if (reduzido) abrir();
  else {
    const primeiro = $(".viajante .produto.ativo");
    if (primeiro && !primeiro.complete) primeiro.addEventListener("load", () => setTimeout(abrir, 300), { once: true });
    else setTimeout(abrir, 300);
    setTimeout(abrir, 2200); // nunca prende a pessoa esperando
  }

  const recado = $("#recado");
  let recadoTempo;
  function avisar(texto) {
    if (!recado) return;
    recado.textContent = texto;
    recado.classList.add("visivel");
    clearTimeout(recadoTempo);
    recadoTempo = setTimeout(() => recado.classList.remove("visivel"), 2600);
  }

  const menu = $(".menu");
  if (menu) {
    const aoRolarMenu = () => menu.classList.toggle("rolou", scrollY > 40);
    addEventListener("scroll", aoRolarMenu, { passive: true });
    aoRolarMenu();
  }

  /* ---------- 2. revelações e títulos letra por letra ---------- */
  $$("[data-revela][data-atraso]").forEach((el) => { el.style.transitionDelay = el.dataset.atraso + "ms"; });
  if (!reduzido) {
    $$("[data-letras]").forEach((el) => {
      el.setAttribute("aria-label", el.textContent.replace(/\s+/g, " ").trim());
      let i = 0;
      const quebrar = (no) => {
        [...no.childNodes].forEach((filho) => {
          if (filho.nodeType === 3) {
            const frag = document.createDocumentFragment();
            filho.textContent.split(/(\s+)/).forEach((pedaco) => {
              if (!pedaco) return;
              if (/^\s+$/.test(pedaco)) { frag.append(" "); return; }
              const palavra = document.createElement("span");
              palavra.className = "p";
              palavra.setAttribute("aria-hidden", "true");
              [...pedaco].forEach((ch) => {
                const l = document.createElement("span");
                l.className = "l";
                l.style.setProperty("--i", i++);
                l.textContent = ch;
                palavra.append(l);
              });
              frag.append(palavra);
            });
            filho.replaceWith(frag);
          } else if (filho.nodeType === 1) quebrar(filho);
        });
      };
      quebrar(el);
    });
  }
  const alvosRevela = $$("[data-revela], [data-letras]");
  if (reduzido || !("IntersectionObserver" in window)) alvosRevela.forEach((el) => el.classList.add("visto"));
  else {
    const obs = new IntersectionObserver((entradas) => {
      entradas.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("visto"); obs.unobserve(e.target); } });
    }, { threshold: 0.25, rootMargin: "0px 0px -8% 0px" });
    alvosRevela.forEach((el) => obs.observe(el));
  }

  /* ---------- 3. trocador de variante ---------- */
  const topo = $("#topo");
  const botoesVariante = $$(".trocador button");

  function trocarVariante(v) {
    if (!topo || topo.dataset.variante === v) return;
    const anterior = topo.dataset.variante;
    $$(`.viajante .produto[data-v="${anterior}"]`).forEach((el) => {
      el.classList.add("saindo");
      setTimeout(() => el.classList.remove("saindo"), 760);
    });
    topo.dataset.variante = v;
    // tudo que tem data-v na página acompanha: produto que viaja, paradas, flutuantes e textos
    $$("[data-v]").forEach((el) => { if (!el.matches(".trocador button")) el.classList.toggle("ativo", el.dataset.v === v); });
    botoesVariante.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === v)));
    const botao = botoesVariante.find((b) => b.dataset.v === v);
    if (botao?.dataset.cor) raiz.style.setProperty("--mundo", botao.dataset.cor);
    if (botao?.dataset.corLuz) raiz.style.setProperty("--mundo-luz", botao.dataset.corLuz);
    raiz.dataset.mundo = v;
    carregarMel();
    medirMel();
    medir(); // a segunda cena só fica presa no Tradicional; e o pote que viaja agora vai pra outro cartão
    resumoMonte(); // o "monte o seu" passa a falar da variante nova (só roda depois que a página iniciou)
  }
  botoesVariante.forEach((b) => b.addEventListener("click", () => trocarVariante(b.dataset.v)));
  // o sabor só troca quando a pessoa clica: assim quem rola a página vê o mel cair no Tradicional

  /* profundidade: os flutuantes seguem o mouse. Cada um anda --d pixels (no HTML):
   * os do fundo quase nada, os de perto muito. O movimento desliza até o ponteiro
   * em vez de pular, e o laço para sozinho quando chega. */
  if (!reduzido && matchMedia("(pointer: fine)").matches) [topo, $(".monte"), $(".fecho")].filter(Boolean).forEach((cena) => {
    let ax = 0, ay = 0, x = 0, y = 0, laco = 0, antes = 0;
    const andar = (agora) => {
      // pelo tempo, não por quadro: mesma velocidade em tela de 60 ou 144 Hz
      const k = 1 - Math.exp(-Math.min(50, agora - antes || 16) / 170);
      antes = agora;
      x += (ax - x) * k; y += (ay - y) * k;
      const chegou = Math.abs(ax - x) + Math.abs(ay - y) < 0.002;
      if (chegou) { x = ax; y = ay; }
      cena.style.setProperty("--mx", x.toFixed(4));
      cena.style.setProperty("--my", y.toFixed(4));
      laco = chegou ? 0 : requestAnimationFrame(andar);
    };
    const mirar = (nx, ny) => { ax = nx; ay = ny; if (!laco) { antes = performance.now(); laco = requestAnimationFrame(andar); } };
    cena.addEventListener("pointermove", (e) => {
      const r = cena.getBoundingClientRect();
      mirar(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
    }, { passive: true });
    cena.addEventListener("pointerleave", () => mirar(0, 0));
  });

  /* as frutas do "Combina" começam acima da palavra e descem com a rolagem.
   * --desce vai de 0 (lá em cima) a 1 (no lugar final, que é o que vale sem JavaScript) */
  const palavraMonte = $(".monte-palavra span");
  const caem = $$(".cai");
  if (!reduzido && palavraMonte && caem.length) {
    let marcado = false;
    const descer = () => {
      marcado = false;
      const y = palavraMonte.getBoundingClientRect().top / innerHeight;
      if (y > 1.4 || y < -1) return;
      caem.forEach((el, i) => {
        const t = suave(faixa(y, 0.74 - i * 0.05, 0.26 - i * 0.03)); // uma um pouco depois da outra
        el.style.setProperty("--desce", t.toFixed(4));
      });
    };
    const pedir = () => { if (!marcado) { marcado = true; requestAnimationFrame(descer); } };
    addEventListener("scroll", pedir, { passive: true });
    addEventListener("resize", pedir);
    addEventListener("load", pedir);
    caem.forEach((el) => el.style.setProperty("--desce", "0"));
    pedir();
  }

  /* ---------- 4 e 5. a viagem do pote e a chegada nos cartões ----------
   * É UM pote só: sai da .vaga do topo, pousa na [data-parada] e termina no cartão
   * do sabor dele. A rolagem é a linha do tempo. Os outros 7 saem de trás dele,
   * e dão um pulinho quando pousam (classe .aberto).
   * Tudo é medido em coordenadas do DOCUMENTO (offsetTop/offsetLeft), que não mudam
   * enquanto os potes se mexem. No celular ninguém viaja: cada pote cai no seu cartão. */
  const viajante = $("#viajante");
  const vaga = $("#vaga");
  const parada = $("[data-parada]");
  const telaGrande = matchMedia("(min-width: 761px)");
  const potes = $$(".cartao").map((cartao) => ({
    cartao, vagaCartao: $(".cartao-produto", cartao), voo: $(".voo", cartao), estado: "",
  }));
  // a seção dos sabores fica do mesmo tamanho da seção "Combina" (sem JavaScript vale a altura do CSS)
  const linha = $("#linha");
  const monte = $(".monte");
  const igualarAltura = () => { if (linha && monte) linha.style.setProperty("--altura-combina", monte.offsetHeight + "px"); };
  igualarAltura();
  addEventListener("resize", igualarAltura);
  addEventListener("load", igualarAltura);
  document.fonts?.ready.then(igualarAltura);

  let medir = () => {};
  let mover = () => {};

  /* o mel caindo no Tradicional (img/mel/001.webp…): um vídeo cortado em quadros.
   * A segunda cena fica presa por TRECHO da tela com o pote parado; nesse trecho a rolagem
   * escolhe o quadro: desceu, o mel cai; subiu, ele volta. Nos outros sabores a cena não prende. */
  const trechoMel = $("#trecho-mel");
  const cenaMel = $("#apresenta");
  const telaMel = $("#mel-quadros");
  const TRECHO = 1.15;      // quantas alturas de tela dura a queda
  const mel = { quadros: [], total: 0, inicio: 0, dura: 0, atual: -1, pedido: false };
  const temMel = () => raiz.dataset.mundo === "1";
  const pintarMel = () => {
    if (!mel.dura) return;
    const p = temMel() ? faixa(scrollY, mel.inicio + mel.dura * 0.04, mel.inicio + mel.dura * 0.9) : 0;
    cenaMel.style.setProperty("--mel-pronto", faixa(p, 0.965, 1).toFixed(3)); // no fim assume a foto do site
    let n = p > 0 ? Math.round(p * (mel.total - 1)) : -1;
    while (n > 0 && !mel.quadros[n]?.pronto) n--; // ainda carregando: usa o mais perto que já chegou
    if (n === mel.atual) return;
    mel.atual = n;
    const ctx = telaMel.getContext("2d");
    ctx.clearRect(0, 0, telaMel.width, telaMel.height);
    if (n >= 0 && mel.quadros[n]?.pronto) ctx.drawImage(mel.quadros[n], 0, 0, telaMel.width, telaMel.height);
  };
  const carregarMel = () => {
    if (mel.pedido || !temMel()) return;
    mel.pedido = true;
    for (let i = 0; i < mel.total; i++) {
      const im = new Image();
      im.onload = () => { (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => { im.pronto = true; mel.atual = -2; pintarMel(); }); };
      im.src = `img/mel/${String(i + 1).padStart(3, "0")}.webp`;
      mel.quadros.push(im);
    }
  };
  // prende a cena no ponto em que o pote está no meio da tela (ou mais baixo, para o fio nascer no alto)
  const medirMel = () => {
    if (reduzido || !trechoMel || !telaMel || !parada) return;
    const pote = parada.offsetHeight;
    let y = parada.offsetHeight / 2, n = parada;
    while (n && n !== cenaMel) { y += n.offsetTop; n = n.offsetParent; }
    mel.dura = temMel() ? Math.round(innerHeight * TRECHO) : 0;
    const topoTrecho = trechoMel.getBoundingClientRect().top + scrollY;
    mel.meio = Math.min(innerHeight / 2, pote * 0.974 + 30);
    mel.inicio = topoTrecho + y - mel.meio;
    trechoMel.style.setProperty("--trecho", mel.dura + "px");
    cenaMel.style.top = Math.round(mel.meio - y) + "px";
    raiz.classList.add("mel-na-rolagem");
    pintarMel();
  };
  if (!reduzido && telaMel) {
    mel.total = parseInt(telaMel.dataset.total || "0", 10);
    telaMel.width = parseInt(telaMel.dataset.w || "0", 10); telaMel.height = parseInt(telaMel.dataset.h || "0", 10);
    let marcado = false;
    addEventListener("scroll", () => { if (!marcado) { marcado = true; requestAnimationFrame(() => { marcado = false; pintarMel(); }); } }, { passive: true });
    addEventListener("resize", medirMel);
    // os quadros carregam depois que o topo já apareceu
    addEventListener("load", () => { medirMel(); setTimeout(carregarMel, 300); });
    medirMel();
  }

  if (!reduzido && viajante && vaga && parada && potes.length) {
    raiz.classList.add("anima"); // a partir daqui os potes dos cartões esperam a rolagem
    const INCLINA = -15;
    const posicao = (el) => {
      let x = 0, y = 0, n = el;
      while (n) { x += n.offsetLeft; if (n !== cenaMel) y += n.offsetTop; n = n.offsetParent; }
      return { cx: x + el.offsetWidth / 2, by: y + el.offsetHeight, w: el.offsetWidth, h: el.offsetHeight };
    };
    let P = null;

    // só mexe nas classes quando o estado muda
    const marcar = (p, estado) => {
      if (p.estado === estado) return;
      p.estado = estado;
      p.cartao.classList.toggle("aberto", estado === "pousado" || estado === "lider");
      p.cartao.classList.toggle("direto", estado === "lider"); // o pote que viajou já chega aberto
      if (estado !== "voando") p.voo.style.transform = "";
      p.voo.style.opacity = estado === "escondido" ? "0" : "1";
    };

    // a fruta (ou o pegador) cresce logo depois do pouso, pela rolagem e não pelo relógio
    const soltar = (p, y, pouso) => {
      const t = faixa(y, pouso, pouso + innerHeight * 0.05);
      const v = t <= 0 ? 0 : 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2; // passa um pouquinho do tamanho e volta
      const novo = v.toFixed(3);
      if (p.solto !== novo) { p.solto = novo; p.voo.style.setProperty("--solto", novo); }
    };

    mover = () => {
      if (!P) return;
      const y = scrollY;
      const lider = potes.find((p) => p.cartao.dataset.lider === topo.dataset.variante) || potes[0];
      const A = P.parada, F = lider.alvo, o = P.vaga;
      const parte = A.rolagem + A.segura, byParte = A.by + A.segura; // de onde o pote sai rumo ao cartão
      const fim = Math.max(parte + 200, F.by - F.h / 2 - innerHeight * P.altura);
      let cx, by, w, giro;
      if (y <= A.rolagem) {
        const t = faixa(y, 0, A.rolagem), s = suave(t);
        cx = mix(o.cx, A.cx, s); by = mix(o.by, A.by, t); w = mix(o.w, A.w, s);
        giro = Math.sin(t * Math.PI) * INCLINA;
      } else if (y <= parte) {
        cx = A.cx; by = A.by + y - A.rolagem; w = A.w; giro = 0;
      } else {
        const t = faixa(y, parte, fim), s = suave(t);
        cx = mix(A.cx, F.cx, s); by = mix(byParte, F.by, t); w = mix(A.w, F.w, s);
        giro = Math.sin(t * Math.PI) * -INCLINA * 0.7;
      }
      const pousou = y >= fim;
      // o Tradicional sai do topo sem mel; depois da queda (quadros na segunda cena) segue com mel
      viajante.style.setProperty("--mel", y >= A.rolagem + A.segura / 2 ? "1" : "0");
      // com a cena presa quem aparece é o pote da própria cena (preso junto com o texto, não treme)
      const preso = A.segura > 0 && y >= A.rolagem && y <= parte;
      parada.classList.toggle("chegou", preso);
      viajante.style.opacity = pousou || preso ? "0" : "1";
      viajante.style.transform = `translate(${(cx - o.cx).toFixed(1)}px, ${(by - o.by).toFixed(1)}px) rotate(${giro.toFixed(2)}deg) scale(${(w / o.w).toFixed(4)})`;

      const trecho = fim - parte;
      let n = 0;
      potes.forEach((p) => {
        if (p === lider) { soltar(p, y, fim); marcar(p, pousou ? "lider" : "escondido"); return; }
        const sai = parte + trecho * (0.34 + 0.03 * n);
        const mesmaFileira = p.fileira <= lider.fileira;
        const chega = mesmaFileira
          ? parte + trecho * (0.8 + 0.03 * n)
          : Math.max(fim + 60, p.alvo.by - p.alvo.h / 2 - innerHeight * 0.6) + (n % 4) * 26;
        n++;
        soltar(p, y, chega);
        if (y < sai) { marcar(p, "escondido"); return; }
        if (y >= chega) { marcar(p, "pousado"); return; }
        marcar(p, "voando");
        const t = faixa(y, sai, chega), s = suave(t), alvo = p.alvo;
        const px = mix(cx, alvo.cx, s), py = mix(by - w * 0.06, alvo.by, s), pw = mix(w * 0.86, alvo.w, s);
        const pg = mix(giro, 0, s) + Math.sin(t * Math.PI) * (n % 2 ? 13 : -13);
        p.voo.style.transform = `translate(${(px - alvo.cx).toFixed(1)}px, ${(py - alvo.by).toFixed(1)}px) rotate(${pg.toFixed(2)}deg) scale(${(pw / alvo.w).toFixed(4)})`;
      });
    };

    // celular: cada pote cai de cima no próprio cartão quando ele aparece
    const obsCartao = new IntersectionObserver((entradas) => {
      if (telaGrande.matches) return;
      entradas.forEach((e) => {
        if (!e.isIntersecting) return;
        const i = potes.findIndex((p) => p.cartao === e.target);
        setTimeout(() => e.target.classList.add("aberto"), (i % 2) * 140);
        obsCartao.unobserve(e.target);
      });
    }, { threshold: 0.3 });

    medir = () => {
      if (!telaGrande.matches) {
        raiz.classList.remove("viagem");
        viajante.style.transform = ""; viajante.style.opacity = ""; viajante.style.removeProperty("--mel");
        if (P || !potes[0].olhando) potes.forEach((p) => {
          p.voo.style.transform = ""; p.voo.style.opacity = ""; p.estado = ""; p.olhando = true;
          p.cartao.classList.remove("direto");
          if (!p.cartao.classList.contains("aberto")) obsCartao.observe(p.cartao);
        });
        P = null;
        return;
      }
      raiz.classList.add("viagem");
      const A = posicao(parada);
      medirMel();
      A.rolagem = Math.max(160, A.by - A.h / 2 - (mel.meio || innerHeight / 2));
      A.segura = mel.dura; // quanto a cena fica presa (0 nos sabores sem mel)
      potes.forEach((p) => { p.alvo = posicao(p.vagaCartao); });
      const alturas = [...new Set(potes.map((p) => Math.round(p.alvo.by)))].sort((a, b) => a - b);
      potes.forEach((p) => {
        p.fileira = alturas.indexOf(Math.round(p.alvo.by));
        p.cartao.style.zIndex = String(9 - p.fileira); // quem vai pra fileira de baixo passa por trás da de cima
      });
      // numa fileira só, o pote pousa cedo, ainda na parte de baixo da tela: quando a seção
      // enche a tela, os 8 potes, as frutas e o pegador já estão todos no lugar
      P = { vaga: posicao(vaga), parada: A, altura: alturas.length === 1 ? 0.74 : 0.43 };
      mover();
    };

    let pedido = false;
    addEventListener("scroll", () => {
      if (pedido) return;
      pedido = true;
      requestAnimationFrame(() => { pedido = false; mover(); });
    }, { passive: true });
    addEventListener("resize", () => medir());
    addEventListener("load", () => medir());
    if (document.fonts?.ready) document.fonts.ready.then(() => medir());
    medir();
  }

  /* ---------- o pote do topo gira o tempo todo: vai, volta, descansa de frente e recomeça ----------
   * Os 4 sabores. O Tradicional começa meio segundo depois de o site abrir; os outros, quando a pessoa
   * escolhe o sabor (o giro de cada um só é baixado nessa hora, para o site não abrir mais pesado).
   * É o mesmo pote da foto, sem fundo, 60 quadros por segundo; cada giro começa e termina na foto,
   * por isso a emenda não aparece. Enquanto gira, a foto fica escondida (classe .escondida).
   * Rolou a página ou trocou de sabor: para de frente. Voltou ao topo: recomeça.
   * Quem não lê vídeo transparente (Safari) recebe os mesmos quadros em imagens. */
  if (!reduzido && viajante && topo) {
    const PASTAS = { 1: "img/giro", 2: "img/giro-frutas-vermelhas", 3: "img/giro-frutas-amarelas", 4: "img/giro-blueberry" };
    const ESPERA = 500, DESCANSO = 1000, DURA = 4000, QUADROS = 121;
    const passo = 1000 / 60;
    const potes = {};      // um por sabor, criado na primeira vez que ele aparece
    let aberto = document.hidden ? 0 : performance.now(); // aba aberta em segundo plano: conta quando a pessoa chegar
    let longe = scrollY >= 60;
    let semVideo = !document.createElement("video").canPlayType('video/webm; codecs="vp9"');
    const sabor = () => topo.dataset.variante;

    const criar = (v) => {
      const pasta = PASTAS[v], fotos = $$(`.viajante img.produto[data-v="${v}"]`);
      let giro = null;     // { el, tocar, apressar, parar } de quem ficou pronto: vídeo ou imagens
      let rodando = false, relogio = 0, desde = 0, desistiu = false;
      const livre = () => scrollY < 60 && sabor() === v && !document.hidden;
      const mostrar = () => { if (!rodando) return; giro.el.classList.add("visivel"); fotos.forEach((f) => f.classList.add("escondida")); };
      const foto = () => { giro?.el.classList.remove("visivel"); fotos.forEach((f) => f.classList.remove("escondida")); };
      const agendar = (ms) => {
        clearTimeout(relogio);
        desde = performance.now() + ms; // se ainda estiver baixando, começa assim que ficar pronto, nunca antes disto
        relogio = setTimeout(() => { if (giro && !rodando && livre()) { rodando = true; giro.tocar(); } }, ms);
      };
      const terminou = () => { rodando = false; if (livre()) agendar(DESCANSO); else foto(); };
      const parar = () => { clearTimeout(relogio); if (rodando) { giro.parar(); rodando = false; } foto(); };
      const pronto = (g) => { if (desistiu) return; giro = g; if (aberto) agendar(Math.max(0, desde - performance.now())); };
      const vestir = (el) => { el.className = "produto giro" + (sabor() === v ? " ativo" : ""); el.dataset.v = v; el.setAttribute("aria-hidden", "true"); viajante.append(el); };

      const comImagens = () => {
        const tela = document.createElement("canvas"), quadros = [];
        let faltam = QUADROS, t = 0, antes = 0, ritmo = 1, ultimo = -1, laco = 0;
        const carregou = () => {
          if (--faltam || desistiu) return;
          tela.width = quadros[0].naturalWidth; tela.height = quadros[0].naturalHeight;
          const ctx = tela.getContext("2d");
          const andar = (agora) => {
            t = Math.min(DURA, t + Math.max(0, agora - antes) * ritmo); antes = agora;
            const k = Math.round(t / passo), i = Math.max(0, Math.min(QUADROS - 1, k < QUADROS ? k : 2 * (QUADROS - 1) - k));
            if (i !== ultimo) { ultimo = i; ctx.clearRect(0, 0, tela.width, tela.height); ctx.drawImage(quadros[i], 0, 0); }
            mostrar();
            if (t >= DURA) terminou(); else laco = requestAnimationFrame(andar);
          };
          vestir(tela);
          pronto({
            el: tela,
            tocar: () => { t = 0; ritmo = 1; antes = performance.now(); laco = requestAnimationFrame(andar); },
            apressar: () => { if (t < DURA / 2) t = DURA - t; ritmo = 2.5; },
            parar: () => cancelAnimationFrame(laco),
          });
        };
        for (let i = 1; i <= QUADROS; i++) {
          const im = new Image();
          im.onload = () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(carregou);
          im.src = `${pasta}/${String(i).padStart(3, "0")}.webp`;
          quadros.push(im);
        }
      };

      const comVideo = () => {
        const video = document.createElement("video");
        video.muted = true; video.playsInline = true; video.preload = "auto"; video.disablePictureInPicture = true;
        let resolvido = false;
        const trocar = () => { if (!resolvido) { resolvido = true; video.remove(); comImagens(); } };
        const transparente = () => {
          try {
            const c = document.createElement("canvas"); c.width = c.height = 16;
            const x = c.getContext("2d", { willReadFrequently: true });
            x.drawImage(video, 0, 0, 16, 16);
            return x.getImageData(0, 0, 1, 1).data[3] < 10 && x.getImageData(8, 10, 1, 1).data[3] > 200;
          } catch { return false; }
        };
        video.addEventListener("error", trocar, { once: true });
        video.addEventListener("ended", () => { if (rodando) terminou(); });
        video.addEventListener("canplaythrough", () => {
          if (resolvido) return;
          if (!transparente()) { semVideo = true; trocar(); return; }
          resolvido = true;
          pronto({
            el: video,
            tocar: () => {
              video.playbackRate = 1;
              if (video.currentTime > 0) video.currentTime = 0;
              // só esconde a foto com o vídeo já na tela
              if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(mostrar); else video.addEventListener("playing", mostrar, { once: true });
              video.play().catch(() => { if (rodando) { rodando = false; foto(); } }); // o aparelho não deixou tocar: fica a foto
            },
            apressar: () => { if (video.currentTime < DURA / 2000) video.currentTime = DURA / 1000 - video.currentTime; video.playbackRate = 2.5; },
            parar: () => video.pause(),
          });
        });
        vestir(video);
        // baixa inteiro antes: assim dá para pular dentro dele em qualquer servidor
        fetch(`${pasta}/giro.webm`).then((r) => { if (!r.ok) throw 0; return r.blob(); }).then((d) => { video.src = URL.createObjectURL(d); }).catch(trocar);
      };

      if (semVideo) comImagens(); else comVideo();
      return {
        agendar, parar,
        chamar: (ms) => { if (!rodando) agendar(ms); },
        longe: () => { if (rodando) giro.apressar(); else { clearTimeout(relogio); foto(); } }, // volta mais depressa, para viajar de frente
        // o giro em imagens ocupa muita memória: ao sair do sabor ele é solto, e na volta vem do que o navegador já guardou
        sair: () => { parar(); if (semVideo) { desistiu = true; giro?.el.remove(); delete potes[v]; } },
      };
    };
    const daVez = (ms) => { const v = sabor(); if (!PASTAS[v]) return; (potes[v] ??= criar(v)).chamar(ms); };

    daVez(ESPERA);
    addEventListener("scroll", () => {
      if (scrollY < 60) { if (longe) { longe = false; daVez(ESPERA); } return; }
      if (scrollY > innerHeight * 0.9) potes[sabor()]?.parar(); // já está chegando na segunda cena
      if (longe) return;
      longe = true;
      potes[sabor()]?.longe();
    }, { passive: true });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) return;
      if (!aberto) aberto = performance.now();
      daVez(ESPERA);
    });
    botoesVariante.forEach((b) => b.addEventListener("click", () => {
      daVez(DESCANSO); // o pote novo entra, descansa de frente e começa
      // o que saiu para quando já sumiu da tela
      setTimeout(() => { for (const v in potes) if (v !== sabor()) potes[v].sair(); }, 800);
    }));
  }

  /* ---------- o iogurte escorre pela palavra VIGOR do rodapé conforme a rolagem ----------
   * A cobertura desce do alto das letras e cada gota cresce pelo próprio caminho, com a ponta redonda.
   * Subiu a página: ele volta. No fim da página fica igual à imagem pronta (img.iogurte), que é o que
   * aparece sem JavaScript, com "reduzir movimento" ou se algum arquivo falhar. */
  const palavraRodape = $(".rodape-palavra"), iogurtePronto = $("img.iogurte");
  if (!reduzido && palavraRodape && iogurtePronto && "IntersectionObserver" in window) {
    const RAPIDEZ = 1100; // ms: nunca escorre inteiro mais depressa que isto, mesmo num pulo até o fim
    const tela = document.createElement("canvas"), meio = document.createElement("canvas"), ctx = tela.getContext("2d");
    tela.className = "iogurte";
    let d = null, cobertura, gotas, atual = -1, laco = 0, antes = 0, inicio = 0, fim = 1;
    const suave = (t) => t * t * (3 - 2 * t);
    const carregar = (nome) => new Promise((ok, erro) => { const im = new Image(); im.onload = () => ok(im); im.onerror = erro; im.src = `img/iogurte/${nome}`; });

    const medirIogurte = () => {
      const r = palavraRodape.getBoundingClientRect(), max = raiz.scrollHeight - innerHeight;
      inicio = Math.min(r.top + scrollY - innerHeight * 0.92, max - 80);
      fim = max - Math.min(60, (max - inicio) * 0.12); // termina um pouco antes do fim da página
      const larg = Math.min(2268, Math.round(tela.clientWidth * Math.min(3, devicePixelRatio || 1)));
      if (d && larg && tela.width !== larg) { tela.width = larg; tela.height = Math.round(larg * d.h / d.w); meio.width = tela.width; meio.height = tela.height; atual = -1; }
    };
    const alvo = () => faixa(scrollY, inicio, fim);

    // cada letra começa um pouco depois da anterior
    const naCobertura = (letra, p) => suave(faixa(p, letra * 0.035, letra * 0.035 + 0.42));
    const desenhar = (p) => {
      const k = tela.width / d.w, e = d.escala; // k: medida → tela; e: medida → arquivo
      ctx.clearRect(0, 0, tela.width, tela.height);
      if (p <= 0) return;
      const inteiro = naCobertura(5, p) >= 1, g2 = inteiro ? ctx : meio.getContext("2d");
      if (!inteiro) g2.clearRect(0, 0, meio.width, meio.height);
      // gotas primeiro: a cobertura passa por cima da raiz delas
      d.gotas.forEach((g, n) => {
        const nasce = 0.2 + (n % 3) * 0.05 + g.letra * 0.02;
        const q = suave(faixa(p, nasce, Math.min(1, nasce + 0.42 + (g.fim - g.y0) / 1100)));
        const total = g.fim - g.y0, minimo = Math.min(total, g.ponta * 0.42);
        const L = minimo + (total - minimo) * q;             // comprimento agora
        const ponta = Math.min(g.ponta, L * 0.75), haste = L - ponta;
        const ler = (v, y) => { const i = Math.max(0, Math.min(v.length - 1.001, (y - g.inicio) / g.passo)), a = i | 0; return v[a] + (v[a + 1] - v[a]) * (i - a); };
        const eixo = (y) => ler(g.eixo, y), raizMeia = (ler(g.dir, g.y0) - ler(g.esq, g.y0)) / 2;
        // curta, a gota sai de um lábio redondo da largura da raiz; conforme estica, assume a forma verdadeira
        const forma = suave(faixa(q, 0.35, 0.9)), labio = Math.min(L * 0.8, raizMeia * 0.6);
        // de onde, na imagem, vem a altura t da gota (a ponta anda inteira; só a haste estica)
        const origem = (t) => (t < haste ? (t / haste) * (total - g.ponta) : total - g.ponta + ((t - haste) / ponta) * g.ponta);
        const desenha = (t0, t1, o0, o1, oL) => { // oL: altura que dá a largura
          const y0 = Math.round((g.y0 + t0) * k), y1 = Math.round((g.y0 + t1) * k);
          if (y1 <= y0) return;
          const a = g.y0 + o0, x = eixo(a) - g.larg, muda = eixo(g.y0 + t0) - eixo(a);
          const parte = (de, ate, para, paraAte) => { // recorte da imagem → lugar na tela, em pontos inteiros (sem emenda)
            const X0 = Math.round(para * k), X1 = Math.round(paraAte * k);
            if (X1 > X0 && ate > de) g2.drawImage(gotas, de * e, a * e, (ate - de) * e, Math.max(0.5, (o1 - o0) * e), X0, y0, X1 - X0, y1 - y0);
          };
          const E0 = ler(g.esq, a), D0 = ler(g.dir, a), real = (D0 - E0) / 2, base = oL === o0 ? real : (ler(g.dir, g.y0 + oL) - ler(g.esq, g.y0 + oL)) / 2;
          const quer = t0 >= 0 && t0 < labio ? raizMeia * Math.sqrt(1 - (t0 / labio) ** 2) : 0;
          const sobra = base - real + Math.max(0, quer - base) * (1 - forma), fimX = x + g.larg * 2;
          if (Math.abs(sobra) < 0.4) { // sem alargar: a linha vai inteira, sem arredondar, e a borda fica lisa
            g2.drawImage(gotas, x * e, a * e, g.larg * 2 * e, Math.max(0.5, (o1 - o0) * e), (x + muda) * k, y0, g.larg * 2 * k, y1 - y0);
            return;
          }
          // alarga só o iogurte; a sombra dos lados apenas acompanha
          parte(x, E0, x + muda - sobra, E0 + muda - sobra);
          parte(E0, D0, E0 + muda - sobra, D0 + muda + sobra);
          parte(D0, fimX, D0 + muda + sobra, fimX + muda + sobra);
        };
        const faixaTela = Math.max(1, Math.round(k)) / k;
        desenha(-9, 0, -9, 0, -9);
        // a haste usa o iogurte do próprio lugar (não desliza nem espreme); perto da ponta, funde com o da ponta
        const troca = Math.min(22, haste * 0.6);
        for (let t = 0; t < L; t += faixaTela) {
          const b = Math.min(L, t + faixaTela), o = origem(t);
          if (t >= haste) { desenha(t, b, o, origem(b), o); continue; }
          desenha(t, b, t, b, o);
          const f = (t - haste + troca) / troca, op = total - g.ponta - haste;
          if (f > 0 && q < 1) { g2.globalAlpha = f; desenha(t, b, op + t, op + b, o); g2.globalAlpha = 1; }
        }
      });
      g2.drawImage(cobertura, 0, 0, tela.width, tela.height);
      if (inteiro) return;
      // no começo, cada coluna do iogurte cresce a partir da borda da letra, para cima e para baixo
      const larg = d.passo / e * k;
      for (let i = 0; i < d.nasce.length; i++) {
        const s = naCobertura(d.letra[i], p);
        if (s <= 0) continue;
        const x0 = Math.round(i * larg), x1 = Math.min(tela.width, Math.round((i + 1) * larg)), n = d.nasce[i] / e * k, f = 0.2 + 0.8 * s;
        if (x1 <= x0) continue;
        // onde duas letras se encostam, só aparece quando já há iogurte dos dois lados (senão vira um pontinho solto)
        const divisa = d.letra[Math.max(0, i - 2)] !== d.letra[Math.min(d.letra.length - 1, i + 2)];
        ctx.globalAlpha = divisa ? faixa(s, 0.5, 0.9) : Math.min(1, s / 0.06);
        ctx.drawImage(meio, x0, 0, x1 - x0, meio.height, x0, n - n * f, x1 - x0, meio.height * f);
      }
      ctx.globalAlpha = 1;
    };
    const andar = (agora) => {
      const dt = Math.min(64, agora - antes); antes = agora;
      const a = alvo(), falta = a - atual;
      const novo = Math.abs(falta) < 0.0008 ? a : atual + Math.sign(falta) * Math.min(Math.abs(falta) * (1 - Math.exp(-dt / 90)), dt / RAPIDEZ);
      if (novo !== atual) { atual = novo; desenhar(atual); }
      laco = atual === a ? 0 : requestAnimationFrame(andar);
    };
    const pedir = () => { if (d && !laco) { antes = performance.now(); laco = requestAnimationFrame(andar); } };
    const refazer = () => { if (!d) return; medirIogurte(); if (atual < 0) { atual = alvo(); desenhar(atual); } pedir(); };

    palavraRodape.classList.add("escorre"); // esconde a imagem pronta: a palavra chega limpa
    palavraRodape.append(tela);
    const obs = new IntersectionObserver((v) => {
      if (!v.some((x) => x.isIntersecting)) return;
      obs.disconnect();
      Promise.all([fetch("img/iogurte/dados.json").then((r) => { if (!r.ok) throw 0; return r.json(); }), carregar("cobertura.webp"), carregar("gotas.webp")]).then(([dados, c, g]) => {
        cobertura = c;cobertura = c; gotas = g; d = dados;
        refazer();
        addEventListener("scroll", pedir, { passive: true });
        addEventListener("resize", refazer, { passive: true });
        new ResizeObserver(refazer).observe(document.body); // a página muda de altura (fontes, sabores): mede de novo
      }).catch(() => { palavraRodape.classList.remove("escorre"); tela.remove(); });
    }, { rootMargin: "1200px 0px" });
    obs.observe(palavraRodape);
  }

  /* ---------- 6. seleção e fecho ---------- */
  const selecao = new Set();
  const conta = $("#conta-selecao");
  const menuSelecao = $(".menu-selecao");
  const fechoSelecao = $("#fecho-selecao");
  function atualizarSelecao() {
    if (conta) conta.textContent = selecao.size;
    if (menuSelecao) {
      menuSelecao.classList.toggle("tem", selecao.size > 0);
      menuSelecao.classList.add("pulo");
      setTimeout(() => menuSelecao.classList.remove("pulo"), 300);
    }
    if (fechoSelecao) {
      fechoSelecao.textContent = selecao.size
        ? "Sua seleção: " + [...selecao].join(", ") + "."
        : "Sua seleção está vazia. Toque no + de um sabor pra guardar.";
    }
  }
  $$(".mais").forEach((b) => b.addEventListener("click", () => {
    const item = b.dataset.item;
    const entrou = !selecao.has(item);
    entrou ? selecao.add(item) : selecao.delete(item);
    b.setAttribute("aria-pressed", String(entrou));
    b.setAttribute("aria-label", (entrou ? "Tirar " : "Pôr ") + item + (entrou ? " da seleção" : " na seleção"));
    atualizarSelecao();
    avisar(entrou ? item + " entrou na sua seleção" : item + " saiu da seleção");
  }));
  $("#copiar-selecao")?.addEventListener("click", async () => {
    if (!selecao.size) { avisar("Sua seleção ainda está vazia"); return; }
    const texto = "Minha seleção: " + [...selecao].join(", ");
    try { await navigator.clipboard.writeText(texto); avisar("Seleção copiada. É só colar nas suas notas."); }
    catch { avisar(texto); }
  });

  /* ---------- 7. monte o seu ---------- */
  const zona = $("#monte-zona");
  const monteProduto = $(".monte-produto");
  const monteTexto = $("#monte-texto");
  const montados = [];
  const LIMITE = 9; // dá pra pôr os 9 ingredientes de uma vez
  // o nome da base é o da variante escolhida no topo (texto do botão do trocador)
  const base = () => botoesVariante.find((b) => b.getAttribute("aria-pressed") === "true")?.textContent.trim()
    || monteTexto?.dataset.base || "";
  function resumoMonte() {
    if (!monteTexto) return;
    const nomes = [...new Set(montados)];
    monteTexto.textContent = nomes.length ? base() + " + " + nomes.join(" + ") : base() + ", puro";
  }
  if (zona) {
    $$(".opcoes button").forEach((b) => b.addEventListener("click", () => {
      if (montados.length >= LIMITE) { avisar("Já está cheio. Comece de novo pra trocar."); return; }
      const img = document.createElement("img");
      img.className = "caido";
      img.src = b.dataset.img;
      img.alt = "";
      img.style.left = (14 + Math.random() * 72).toFixed(1) + "%";
      img.style.top = (15 + Math.random() * 70).toFixed(1) + "%";
      img.style.setProperty("--r0", (Math.random() * 120 - 60).toFixed(0) + "deg");
      img.style.setProperty("--r1", (Math.random() * 50 - 25).toFixed(0) + "deg");
      img.style.zIndex = String(Math.round(parseFloat(img.style.top)));
      zona.append(img);
      montados.push(b.dataset.nome);
      resumoMonte();
      if (reduzido) { img.classList.add("pousou"); return; }
      requestAnimationFrame(() => requestAnimationFrame(() => img.classList.add("pousou")));
      setTimeout(() => {
        monteProduto.classList.remove("tremeu");
        void monteProduto.offsetWidth;
        monteProduto.classList.add("tremeu");
      }, 430);
    }));
    $("#monte-limpar")?.addEventListener("click", () => {
      $$(".caido", zona).forEach((img) => { img.classList.add("saiu"); setTimeout(() => img.remove(), 420); });
      montados.length = 0;
      resumoMonte();
    });
    $("#monte-guardar")?.addEventListener("click", () => {
      const nomes = [...new Set(montados)];
      const item = nomes.length ? base() + " com " + nomes.join(", ") : base();
      selecao.add(item);
      atualizarSelecao();
      avisar("Guardado: " + item);
    });
  }

  /* ---------- 8. cena presa curta: a lista acende ----------
   * <section data-presa data-telas="2.6" data-etapas="4"> com um .palco dentro.
   * O palco fica preso enquanto a seção passa. O produto continua em cena
   * (nada de cena presa onde só um vídeo muda). Use no máximo UMA por site. */
  if (!reduzido) {
    $$("[data-presa]").forEach((secao) => {
      const etapas = parseInt(secao.dataset.etapas || "0", 10);
      const itens = $$(".acende li", secao);
      secao.style.setProperty("--telas", secao.dataset.telas || "2.6");
      secao.setAttribute("data-etapa", "0");
      const atualizar = () => {
        const r = secao.getBoundingClientRect();
        const percurso = secao.offsetHeight - innerHeight;
        const prog = percurso > 0 ? limitar(-r.top / percurso, 0, 1) : 1;
        secao.style.setProperty("--progresso", prog.toFixed(4));
        const etapa = etapas ? limitar(Math.floor(prog * etapas + 0.35), 0, etapas) : 0;
        if (secao.dataset.etapa !== String(etapa)) {
          secao.dataset.etapa = String(etapa);
          itens.forEach((li, i) => li.classList.toggle("acesa", i < etapa));
        }
      };
      addEventListener("scroll", () => requestAnimationFrame(atualizar), { passive: true });
      addEventListener("resize", atualizar);
      atualizar();
    });
    medir(); // a cena presa mudou a altura da página
  }

  /* ao recarregar, volta ao mesmo lugar: a altura da página só fica certa depois das medidas acima,
   * e o navegador às vezes tentava voltar antes disso e parava no caminho */
  try {
    const guardado = JSON.parse(sessionStorage.getItem("rolagem") || "null");
    sessionStorage.removeItem("rolagem");
    const tipo = performance.getEntriesByType("navigation")[0]?.type;
    if (guardado && guardado.onde === location.href && (tipo === "reload" || tipo === "back_forward")) {
      let mexeu = false;
      ["wheel", "touchstart", "keydown", "pointerdown"].forEach((e) => addEventListener(e, () => { mexeu = true; }, { once: true, passive: true }));
      const voltar = () => { if (!mexeu) scrollTo({ top: guardado.y, behavior: "instant" }); };
      voltar();
      addEventListener("load", () => { voltar(); requestAnimationFrame(voltar); history.scrollRestoration = "auto"; });
    }
    addEventListener("pagehide", () => {
      sessionStorage.setItem("rolagem", JSON.stringify({ onde: location.href, y: scrollY }));
      history.scrollRestoration = "manual";
    });
  } catch { /* sem armazenamento: fica como o navegador fizer */ }
})();
