import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

// ============ COLA AQUI OS TEUS DADOS DO SUPABASE ============
// Supabase > Project Settings > API (ou "API Keys")
const SUPABASE_URL = "https://gqtsnxfcljxghjapbmjd.supabase.co";
const SUPABASE_KEY = "sb_publishable_s5OULBZAdlWJDrNCV_t5ng_8U6hDBr0";
// =============================================================

// Ficheiros de som, pela ordem das palavras (1 a 12).
// Para trocar um som, substitui o ficheiro na pasta "sons" com o mesmo nome.
const SONS = {
  1: "sons/1.bambu_alegria.mp3",
  2: "sons/2.ailanthus_resistencia.mp3",
  3: "sons/3.abacateiro_nostalgia.mp3",
  4: "sons/4.bambu_leveza.mp3",
  5: "sons/5.ailanthus_ansiedade.mp3",
  6: "sons/6.abacateiro_serenidade.mp3",
  7: "sons/7.bambu_criativo.mp3",
  8: "sons/8.ailanthus_forca.mp3",
  9: "sons/9.abacateiro_paciencia.mp3",
  10: "sons/10.bambu_frescura.mp3",
  11: "sons/11.ailanthus_inquietacao.mp3",
  12: "sons/12.abacateiro_abrigo.mp3",
};

// Folha de cada som (1, 4, 7, 10 → folha-1; 2, 5, 8, 11 → folha-2; 3, 6, 9, 12 → folha-3)
const folhaDe = (som) => `imagens/folha-${((som - 1) % 3) + 1}.png`;

const MAX_SONS_POR_VISITA = 8;   // evita que alguém encha o mapa de uma vez
const MAX_SONS_NO_MAPA = 300;    // quantos sons mostrar (os mais recentes)

const configurado = !SUPABASE_URL.includes("O-TEU-PROJETO");
const supabase = configurado ? createClient(SUPABASE_URL, SUPABASE_KEY) : null;
if (!configurado) console.warn("Supabase ainda não configurado: os sons e histórias não ficam guardados.");

// =============================================================
//  JOGO
// =============================================================
const mapa = document.getElementById("mapa");
const marcas = document.getElementById("marcas");
const msgJogo = document.getElementById("mensagem-jogo");
const botoes = [...document.querySelectorAll(".som")];

let somEscolhido = null;      // modo "toca na palavra, depois toca no mapa"
let deixadosNestaVisita = 0;
let audioAtual = null;
let elementoATocar = null;
let marcaSelecionada = null;

// ---- quem pode mexer em quê ----
// Cada telemóvel/computador tem uma chave secreta própria, guardada no browser.
// Com ela, o visitante pode mover ou retirar os sons que ele próprio deixou.
function chaveDoVisitante() {
  try {
    let c = localStorage.getItem("patio_dono");
    if (!c) { c = crypto.randomUUID(); localStorage.setItem("patio_dono", c); }
    return c;
  } catch {
    return (window.__patioDono ||= crypto.randomUUID());
  }
}
const DONO = chaveDoVisitante();
let senhaAdmin = null;                 // preenchida no modo de edição (?editar)
const chave = () => senhaAdmin || DONO;
const meusSons = new Set();            // ids dos sons deste visitante

function tocar(som, elemento) {
  if (audioAtual) audioAtual.pause();
  if (elementoATocar) elementoATocar.classList.remove("a-tocar");
  audioAtual = new Audio(SONS[som]);
  elementoATocar = elemento;
  elemento?.classList.add("a-tocar");
  audioAtual.addEventListener("ended", () => elemento?.classList.remove("a-tocar"));
  audioAtual.play().catch(() => {});
}

const podeEditar = (marca) => !!senhaAdmin || meusSons.has(marca._som.id);

function selecionar(marca) {
  if (marcaSelecionada && marcaSelecionada !== marca) marcaSelecionada.classList.remove("selecionada");
  marcaSelecionada = marca;
  marca?.classList.add("selecionada");
}

function atualizarEditavel(marca) {
  marca.classList.toggle("editavel", podeEditar(marca));
}

function desenharMarca(s, nova = false) {
  const b = document.createElement("div");
  b.className = "marca" + (nova ? " nova" : "");
  b._som = s;
  b.style.left = s.x * 100 + "%";
  b.style.top = s.y * 100 + "%";
  b.tabIndex = 0;
  b.setAttribute("role", "button");
  b.setAttribute("aria-label", "Ouvir som " + s.som);

  const num = document.createElement("span");
  num.className = "marca__num";
  num.textContent = s.som + ".";
  b.appendChild(num);

  const img = document.createElement("img");
  img.src = folhaDe(s.som);
  img.alt = "";
  b.appendChild(img);

  const x = document.createElement("button");
  x.className = "marca__retirar";
  x.type = "button";
  x.setAttribute("aria-label", "Retirar este som");
  x.textContent = "×";
  x.addEventListener("pointerdown", (e) => e.stopPropagation());
  x.addEventListener("click", (e) => { e.stopPropagation(); retirarSom(b); });
  b.appendChild(x);

  ligarMarca(b);
  atualizarEditavel(b);
  marcas.appendChild(b);
  return b;
}

// tocar = ouvir (e selecionar, se for teu); arrastar = mover (se for teu)
function ligarMarca(b) {
  b.addEventListener("click", (e) => e.stopPropagation());
  b.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tocar(b._som.som, b); if (podeEditar(b)) selecionar(b); }
    if ((e.key === "Delete" || e.key === "Backspace") && podeEditar(b)) retirarSom(b);
  });

  b.addEventListener("pointerdown", (e) => {
    if (e.button && e.button !== 0) return;
    e.stopPropagation();
    const inicioX = e.clientX, inicioY = e.clientY;
    const antes = { x: b._som.x, y: b._som.y };
    let aArrastar = false;
    b.setPointerCapture(e.pointerId);

    const mover = (ev) => {
      if (!podeEditar(b)) return;
      if (!aArrastar && Math.hypot(ev.clientX - inicioX, ev.clientY - inicioY) > 8) {
        aArrastar = true;
        b.classList.add("a-arrastar");
      }
      if (aArrastar) {
        const r = mapa.getBoundingClientRect();
        const x = Math.min(0.98, Math.max(0.02, (ev.clientX - r.left) / r.width));
        const y = Math.min(0.98, Math.max(0.03, (ev.clientY - r.top) / r.height));
        b.style.left = x * 100 + "%";
        b.style.top = y * 100 + "%";
      }
    };

    const largar = async (ev) => {
      b.removeEventListener("pointermove", mover);
      b.removeEventListener("pointerup", largar);
      b.removeEventListener("pointercancel", largar);
      b.classList.remove("a-arrastar");

      if (!aArrastar) {
        if (ev.type === "pointerup") {
          tocar(b._som.som, b);
          if (podeEditar(b)) selecionar(b === marcaSelecionada ? null : b);
        }
        return;
      }
      const x = +(parseFloat(b.style.left) / 100).toFixed(4);
      const y = +(parseFloat(b.style.top) / 100).toFixed(4);
      const ok = await moverSom(b, x, y);
      if (!ok) {                                   // volta ao sítio onde estava
        b.style.left = antes.x * 100 + "%";
        b.style.top = antes.y * 100 + "%";
      }
    };

    b.addEventListener("pointermove", mover);
    b.addEventListener("pointerup", largar);
    b.addEventListener("pointercancel", largar);
  });
}

async function moverSom(b, x, y) {
  if (!configurado || !b._som.id) { b._som.x = x; b._som.y = y; return true; }
  const { data, error } = await supabase.rpc("mover_som", { p_id: b._som.id, p_chave: chave(), p_x: x, p_y: y });
  if (error || !data) {
    console.error(error);
    mensagem(msgJogo, "Não foi possível mudar o som de sítio.", "erro");
    return false;
  }
  b._som.x = x; b._som.y = y;
  mensagem(msgJogo, "Som mudado de sítio.", "sucesso");
  return true;
}

async function retirarSom(b) {
  if (configurado && b._som.id) {
    const { data, error } = await supabase.rpc("retirar_som", { p_id: b._som.id, p_chave: chave() });
    if (error || !data) {
      console.error(error);
      mensagem(msgJogo, "Não foi possível retirar o som.", "erro");
      return;
    }
  }
  if (meusSons.delete(b._som.id) && deixadosNestaVisita > 0) deixadosNestaVisita--;
  if (marcaSelecionada === b) marcaSelecionada = null;
  b.remove();
  mensagem(msgJogo, "Som retirado do pátio.", "");
}

async function carregarSons() {
  if (!configurado) return;
  const [{ data, error }, meus] = await Promise.all([
    supabase.from("sons_patio").select("id, som, x, y")
      .order("criado_em", { ascending: false }).limit(MAX_SONS_NO_MAPA),
    supabase.rpc("meus_sons", { p_chave: DONO }),
  ]);
  if (error) { console.error(error); return; }
  (meus.data || []).forEach((r) => meusSons.add(typeof r === "object" ? r.meus_sons ?? r.id : r));
  data.reverse().forEach((s) => desenharMarca(s));
}

async function deixarSom(som, x, y) {
  if (deixadosNestaVisita >= MAX_SONS_POR_VISITA && !senhaAdmin) {
    mensagem(msgJogo, "Já deixaste muitos sons. Obrigada!", "");
    return;
  }
  deixadosNestaVisita++;
  const s = { id: null, som, x, y };
  const marca = desenharMarca(s, true);
  tocar(som, marca);
  mensagem(msgJogo, "O teu som ficou no pátio. Podes arrastá-lo para outro sítio, ou tocar nele e retirá-lo no ×.", "sucesso");

  if (!configurado) { s.id = "local-" + Math.random(); meusSons.add(s.id); atualizarEditavel(marca); return; }
  const { data, error } = await supabase.from("sons_patio")
    .insert({ som, x, y, dono: DONO }).select("id").single();
  if (error) {
    console.error(error);
    marca.remove();
    deixadosNestaVisita--;
    mensagem(msgJogo, "Não foi possível guardar o som. (" + (error.message || error.code) + ")", "erro");
    return;
  }
  s.id = data.id;
  meusSons.add(s.id);
  atualizarEditavel(marca);
}

// posição relativa (0 a 1) dentro do mapa, ou null se estiver fora
function posicaoNoMapa(clientX, clientY) {
  const r = mapa.getBoundingClientRect();
  const x = (clientX - r.left) / r.width;
  const y = (clientY - r.top) / r.height;
  if (x < 0.02 || x > 0.98 || y < 0.03 || y > 0.98) return null;
  return { x: +x.toFixed(4), y: +y.toFixed(4) };
}

function escolher(botao) {
  botoes.forEach((b) => b.classList.toggle("ativo", b === botao));
  somEscolhido = botao ? +botao.dataset.som : null;
  mapa.classList.toggle("a-escolher", !!botao);
}

// ---- arrastar as palavras para o mapa (rato e dedo) ----
botoes.forEach((botao) => {
  const som = +botao.dataset.som;

  botao.addEventListener("pointerdown", (e) => {
    if (e.button && e.button !== 0) return;
    const inicioX = e.clientX, inicioY = e.clientY;
    let fantasma = null;
    botao.setPointerCapture(e.pointerId);

    const mover = (ev) => {
      if (!fantasma && Math.hypot(ev.clientX - inicioX, ev.clientY - inicioY) > 8) {
        fantasma = document.createElement("img");
        fantasma.src = folhaDe(som);
        fantasma.className = "fantasma";
        document.body.appendChild(fantasma);
      }
      if (fantasma) {
        fantasma.style.left = ev.clientX + "px";
        fantasma.style.top = ev.clientY + "px";
        mapa.classList.toggle("alvo", !!posicaoNoMapa(ev.clientX, ev.clientY));
      }
    };

    const largar = (ev) => {
      botao.removeEventListener("pointermove", mover);
      botao.removeEventListener("pointerup", largar);
      botao.removeEventListener("pointercancel", largar);
      mapa.classList.remove("alvo");

      if (fantasma) {
        fantasma.remove();
        const p = ev.type === "pointerup" && posicaoNoMapa(ev.clientX, ev.clientY);
        if (p) { escolher(null); deixarSom(som, p.x, p.y); }
      } else if (ev.type === "pointerup") {
        tocar(som, botao);
        escolher(somEscolhido === som ? null : botao);
        if (somEscolhido) mensagem(msgJogo, "Agora toca no pátio para deixar o som, ou arrasta a palavra.", "");
      }
    };

    botao.addEventListener("pointermove", mover);
    botao.addEventListener("pointerup", largar);
    botao.addEventListener("pointercancel", largar);
  });

  botao.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      tocar(som, botao);
      escolher(somEscolhido === som ? null : botao);
    }
  });
});

// ---- tocar no mapa: deixa o som escolhido, ou tira a seleção ----
mapa.addEventListener("click", (e) => {
  if (!somEscolhido) { selecionar(null); return; }
  const p = posicaoNoMapa(e.clientX, e.clientY);
  if (!p) return;
  const som = somEscolhido;
  escolher(null);
  deixarSom(som, p.x, p.y);
});
document.addEventListener("pointerdown", (e) => {
  if (marcaSelecionada && !marcaSelecionada.contains(e.target)) selecionar(null);
});

// ---- modo de edição (só para ti): abre a página com ?editar no fim ----
async function entrarModoEdicao() {
  let senha = null;
  try { senha = sessionStorage.getItem("patio_senha"); } catch {}
  if (!senha) senha = prompt("Palavra-passe do modo de edição:");
  if (!senha) return;
  if (configurado) {
    const { data, error } = await supabase.rpc("verificar_senha", { p_senha: senha });
    if (error || !data) {
      try { sessionStorage.removeItem("patio_senha"); } catch {}
      alert("Palavra-passe errada.");
      return;
    }
  }
  try { sessionStorage.setItem("patio_senha", senha); } catch {}
  senhaAdmin = senha;
  document.body.classList.add("modo-edicao");
  const aviso = document.createElement("div");
  aviso.className = "aviso-edicao";
  aviso.innerHTML = 'Modo de edição: podes mover e retirar qualquer som. <a href="?">Sair</a>';
  aviso.querySelector("a").addEventListener("click", () => { try { sessionStorage.removeItem("patio_senha"); } catch {} });
  document.body.appendChild(aviso);
  marcas.querySelectorAll(".marca").forEach(atualizarEditavel);
}

carregarSons().then(() => {
  if (new URLSearchParams(location.search).has("editar")) entrarModoEdicao();
});

// Botão "voltar à experiência": volta à mesma árvore e retoma o AR
const paramsAR = new URLSearchParams(location.search);
paramsAR.delete("editar");
document.getElementById("voltar").href = "../" + (paramsAR.toString() ? "?" + paramsAR : "");

// =============================================================
//  HISTÓRIAS (publicadas logo, sem palavrões)
// =============================================================
const formulario = document.getElementById("formulario");
const msgHistoria = document.getElementById("mensagem-historia");
const lista = document.getElementById("lista");
const OBRIGADA = "Obrigada! A tua história já está no pátio.";
const AVISO_PALAVRAS = "A tua história tem palavras que não podemos publicar. Podes reescrevê-la?";

// Mesma lista que está no Supabase (supabase-publicar.sql). Se mudares uma, muda a outra.
const PALAVROES = /\b(fod[aeio]\w*|fodas[e]?|caralh\w*|crl|krl|merd\w*|putas?|putedo|putefia|puta\w*|pqp|fdp|vtnc|cabr[ao]o|cabroes|cornos?|cornud\w*|paneleir\w*|panasc\w*|cona|conas|punhet\w*|broche|porra|cu|vadia|vagabund\w*|rameira|galderia|otari\w*|idiot\w*|estupid\w*|imbecil\w*|cretin\w*|atrasad[oa]s? mental\w*|retardad\w*|mongoloide\w*|fuck\w*|shit\w*|bitch\w*|cunt\w*|asshole\w*|bastard\w*|motherfuck\w*)\b/;

function temPalavrao(texto) {
  const limpo = texto.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return PALAVROES.test(limpo);
}

async function carregarHistorias() {
  if (!configurado) { lista.innerHTML = '<p class="lista__vazia">Ainda não há histórias.</p>'; return; }
  const { data, error } = await supabase
    .from("historias")
    .select("texto, criada_em")
    .order("criada_em", { ascending: false })
    .limit(100);

  lista.innerHTML = "";
  if (error) {
    console.error(error);
    lista.innerHTML = '<p class="lista__vazia">Não foi possível carregar as histórias.</p>';
    return;
  }
  if (!data.length) {
    lista.innerHTML = '<p class="lista__vazia">Ainda não há histórias. Sê a primeira pessoa a contar uma.</p>';
    return;
  }
  for (const h of data) {
    const art = document.createElement("article");
    art.className = "partilha";
    const p = document.createElement("p");
    p.className = "partilha__texto";
    p.textContent = h.texto;
    const t = document.createElement("time");
    t.className = "partilha__data";
    t.dateTime = h.criada_em;
    t.textContent = new Date(h.criada_em).toLocaleDateString("pt-PT", { day: "numeric", month: "long", year: "numeric" });
    art.append(p, t);
    lista.appendChild(art);
  }
}

formulario.addEventListener("submit", async (e) => {
  e.preventDefault();
  const dados = new FormData(formulario);
  const texto = (dados.get("texto") || "").trim();

  if (dados.get("site")) {            // bot apanhado pela armadilha
    formulario.reset();
    mensagem(msgHistoria, OBRIGADA, "sucesso");
    return;
  }
  if (temPalavrao(texto)) {
    mensagem(msgHistoria, AVISO_PALAVRAS, "erro");
    return;
  }
  if (!configurado) {
    mensagem(msgHistoria, "O envio ainda não está ligado ao Supabase.", "erro");
    return;
  }

  const botao = formulario.querySelector("button");
  botao.disabled = true;
  mensagem(msgHistoria, "A enviar…", "");

  const { error } = await supabase.from("historias").insert({ texto });

  botao.disabled = false;
  if (error) {
    console.error(error);
    if (error.code === "23514" && /palavr/.test(error.message)) {
      mensagem(msgHistoria, AVISO_PALAVRAS, "erro");
    } else {
      mensagem(msgHistoria, "Algo correu mal. (" + (error.message || error.code) + ")", "erro");
    }
    return;
  }
  formulario.reset();
  mensagem(msgHistoria, OBRIGADA, "sucesso");
  await carregarHistorias();
  lista.scrollTop = 0;
});

carregarHistorias();

function mensagem(el, texto, tipo) {
  el.textContent = texto;
  el.className = "mensagem" + (tipo ? " mensagem--" + tipo : "");
}
