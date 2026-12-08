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

function tocar(som, elemento) {
  if (audioAtual) audioAtual.pause();
  if (elementoATocar) elementoATocar.classList.remove("a-tocar");
  audioAtual = new Audio(SONS[som]);
  elementoATocar = elemento;
  elemento?.classList.add("a-tocar");
  audioAtual.addEventListener("ended", () => elemento?.classList.remove("a-tocar"));
  audioAtual.play().catch(() => {});
}

function desenharMarca({ som, x, y }, nova = false) {
  const b = document.createElement("button");
  b.className = "marca" + (nova ? " nova" : "");
  b.style.left = x * 100 + "%";
  b.style.top = y * 100 + "%";
  b.setAttribute("aria-label", "Ouvir som " + som);
  const img = document.createElement("img");
  img.src = folhaDe(som);
  img.alt = "";
  b.appendChild(img);
  b.addEventListener("click", (e) => { e.stopPropagation(); tocar(som, b); });
  marcas.appendChild(b);
  return b;
}

async function carregarSons() {
  if (!configurado) return;
  const { data, error } = await supabase
    .from("sons_patio")
    .select("som, x, y")
    .order("criado_em", { ascending: false })
    .limit(MAX_SONS_NO_MAPA);
  if (error) { console.error(error); return; }
  data.reverse().forEach((s) => desenharMarca(s));
}

async function deixarSom(som, x, y) {
  if (deixadosNestaVisita >= MAX_SONS_POR_VISITA) {
    mensagem(msgJogo, "Já deixaste muitos sons. Obrigada!", "");
    return;
  }
  deixadosNestaVisita++;
  const marca = desenharMarca({ som, x, y }, true);
  tocar(som, marca);
  mensagem(msgJogo, "O teu som ficou no pátio.", "sucesso");

  if (!configurado) return;
  const { error } = await supabase.from("sons_patio").insert({ som, x, y });
  if (error) {
    console.error(error);
    marca.remove();
    deixadosNestaVisita--;
    mensagem(msgJogo, "Não foi possível guardar o som. (" + (error.message || error.code) + ")", "erro");
  }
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

// ---- arrastar (rato e dedo) ----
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
        // foi só um toque: ouvir e escolher
        tocar(som, botao);
        escolher(somEscolhido === som ? null : botao);
        if (somEscolhido) mensagem(msgJogo, "Agora toca no pátio para deixar o som, ou arrasta a palavra.", "");
      }
    };

    botao.addEventListener("pointermove", mover);
    botao.addEventListener("pointerup", largar);
    botao.addEventListener("pointercancel", largar);
  });

  // teclado: Enter/Espaço ouve e escolhe
  botao.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      tocar(som, botao);
      escolher(somEscolhido === som ? null : botao);
    }
  });
});

// ---- tocar no mapa com um som escolhido ----
mapa.addEventListener("click", (e) => {
  if (!somEscolhido) return;
  const p = posicaoNoMapa(e.clientX, e.clientY);
  if (!p) return;
  const som = somEscolhido;
  escolher(null);
  deixarSom(som, p.x, p.y);
});

carregarSons();

// Botão "voltar à experiência": volta à mesma árvore e retoma o AR
document.getElementById("voltar").href = "../" + location.search;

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
