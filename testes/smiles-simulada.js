// Página simulada da tela "Dados dos viajantes" da Smiles, para os testes do preenchimento.
// Estrutura (ids, classes, rótulos, listas) copiada das páginas reais salvas com Ctrl+S em 30/11/2026, nacional e
// internacional, SEM nenhum dado de conta ou de passageiro. O comportamento (abrir lista, escolher opção, "Concluir e
// continuar", renumerar) é imitado aqui; o que não foi visto na página real está marcado como SUPOSIÇÃO.
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");

const RAIZ = path.join(__dirname, "..");
const LISTAS = require("./listas-smiles.json");
const TIPOS = {
  Adulto: "<strong>Pessoa adulta</strong> a partir de 12 anos",
  Criança: "<strong>Criança</strong> de 2 a 11 anos",
  Bebê: "<strong>Bebê</strong> até 23 meses",
};

const opcoes = (itens) => `<ul class="dropdown-menu">${itens.map(([id, t]) => `<li id="${id}" class="list-group-item"><button type="button" class=""><div class="smls-ignore-click" tabindex="-1"><div class="smls-list-main-content"><p>${t}</p></div><div class="smls-list-text"><p></p></div></div></button></li>`).join("")}</ul>`;
const texto = (id, rotulo, extra = "") => `<div class="input-group"><label for="${id}">${rotulo}</label><div><input id="${id}" name="${id.replace(/^\w+-input-/, "")}" type="text" class="form-control" value="" ${extra}></div><div class="input-error"></div></div>`;
const lista = (id, rotulo, itens, readonly = true) => `<div class="input-dropdown"><div class="input-group"><label for="${id}">${rotulo}</label><div class="dropdown"><div class="dropdown-toggle"><input id="${id}" ${readonly ? 'readonly=""' : ""} autocomplete="off" type="text" class="form-control" value=""><i class="material-icons notranslate">expand_more</i></div>${opcoes(itens)}</div><div class="input-error"></div></div></div>`;

function cartao(n, tipo, internacional, aberto) {
  const doc = internacional
    ? texto("text-input-personalData.documentNumberBpeta", "Passaporte", 'placeholder="Informe o passaporte" maxlength="15"') +
      texto("date-input-personalData.passportExpirationDate", "Vencimento do passaporte", 'placeholder="DD/MM/AAAA" maxlength="10"') +
      lista("dropdown-input-personalData.passportIssuingCountry", "País emissor do passaporte", LISTAS.paises, false)
    : lista("dropdown-input-personalData.documentTypeBpeta", "Tipo de documento", [["RG", "RG"], ["Passaporte", "Passaporte"], ["Outros", "Outro Documento Oficial"]]) +
      texto("text-input-personalData.documentNumberBpeta", "Número do documento", 'maxlength="20"');
  return `<div class="accordion-item${aberto ? " open" : ""}"><div id="TravelerDataAccordionItem-change-open-${n}" class="accordion-header"><div class="accordion-header-left"><div class="accordion-header-left-icon"></div><h5>Informar viajante ${n}</h5></div><div><i class="accordion-arrow"></i></div><div class="passenger-description">${TIPOS[tipo]}</div></div>
<div class="accordion-main"><div><form class="passenger-data-form"><div class="auto-fill-frame"><p>Escolha entre a pessoa titular da conta ou da lista de viajantes favoritos.</p></div>
${texto("text-input-personalData.firstName", "Nome", 'maxlength="24"')}${texto("text-input-personalData.lastName", "Último sobrenome", 'maxlength="24"')}
${texto("text-input-personalData.federalId", "CPF (opcional)", 'maxlength="14"')}${texto("date-input-personalData.birthDate", "Data de nascimento", 'maxlength="10"')}
${lista("dropdown-input-personalData.gender", "Gênero", [["F", "Feminino"], ["M", "Masculino"]])}${doc}
<div class="input-group input-contact"><label for="input-text">Telefone</label><div><input id="phone-input-contact.phone" maxlength="15" value="+55"></div><div class="input-error"></div></div>
${texto("text-input-contact.email", "E-mail", 'maxlength="80"')}
<div class="pessenger-custon without-error custom-checkbox custom-control"><input id="receiveWhatsapp" type="checkbox" checked=""><label><span class="smls-chk-label-caption">Desejo receber notificações pelo WhatsApp caso o voo seja alterado</span></label></div>
<div class="passenger-data-form-button" data-testid="btn-save-submit"><div class="new-button"><button type="submit" class="button button-primary" id="saveButton"><span>Concluir e continuar</span></button></div><div class="new-button"><button type="reset" id="TravelerDataForm-clearButton"><span>Limpar dados</span></button></div></div>
</form></div></div></div>`;
}

function html({ internacional = false, viajantes, datas = ["16/02/27"], abertos = 1 }) {
  const resumo = datas.map((d, i) => `<div class="flight-summary"><div class="header"><span>Passagem de ${i ? "volta" : "ida"}</span><div class="flight-date">Ter, ${d}</div></div></div>`).join("");
  return `<!doctype html><html><body><div class="traveler-data-page"><summary><h4>Dados da emissão</h4><div class="purchase-summary">${resumo}</div></summary>
<main><div class="details-passenger"><div class="details-passenger-header"><div class="details-passenger-header-title">Dados dos viajantes</div></div><div class="details-passenger-content">
${viajantes.map((t, i) => cartao(i + 1, t, internacional, i < abertos)).join("\n")}</div></div>
<div class="new-button"><button type="button" class="button button-primary"><span>Ir para pagamento</span></button></div></main></div></body></html>`; // SUPOSIÇÃO: botão de pagamento no fim (marcação não vista)
}

// Tela de busca: o seletor de viajantes real ("8 Viajantes" -> Pessoas adultas / Crianças 2 a 11 anos / Bebês Até 23 meses).
function htmlBusca({ adultos = 1, criancas = 0, bebes = 0 } = {}) {
  const linha = (titulo, desc, v) => `<li class="smls-multisearch-input-dropdown-list-item-wrapper"><div class="smls-multisearch-input-dropdown-list-item"><article class="smls-multisearch-input-dropdown-list-item-text-wrapper select-travelers-dropdown"><span class="smls-multisearch-input-dropdown-list-item-text-title">${titulo}</span>${desc ? `<span class="smls-multisearch-input-dropdown-list-item-text-description">${desc}</span>` : ""}</article><div class="smls-multisearch-input-dropdown-list-item-select-action"><div class="smls-quantity-selector"><button type="button" class="smls-quantity-selector__action">−</button><span class="smls-quantity-selector__value">${v}</span><button type="button" class="smls-quantity-selector__action">+</button></div></div></div></li>`;
  return `<!doctype html><html><body><div id="smiles-react-flight-search-tab"><section class="smls-multisearch-input-dropdown-wrapper"><button type="button" class="smls-multisearch-input-dropdown-button" aria-haspopup="listbox" aria-expanded="false" aria-controls="search-input-dropdown-counter-travelers"><span class="smls-multisearch-input-dropdown-list-item-text-title">${adultos + criancas + bebes} Viajantes</span></button>
<section class="smls-multisearch-input-dropdown-container" id="search-input-dropdown-counter-travelers"><ul class="smls-multisearch-input-dropdown-list" role="listbox">${linha("Pessoas adultas", "", adultos)}${linha("Crianças", "2 a 11 anos", criancas)}${linha("Bebês", "Até 23 meses", bebes)}</ul>
<div class="smls-multisearch-input-information-wrapper"><span class="smls-multisearch-input-information">Considere a idade de <strong>bebês e crianças</strong> ao fim da viagem</span></div></section></section><button type="button" id="buscar">Buscar</button></div></body></html>`;
}
// SUPOSIÇÃO (regra comum, não vista na página salva): mínimo 1 adulto, no máximo 9 viajantes e 1 bebê por adulto.
function imitarBusca(w) {
  const d = w.document;
  w.smiles = w.smiles || { cliques: {} };
  w.smiles.cliques.buscar = 0;
  d.addEventListener("click", (ev) => {
    if (ev.target.closest("#buscar")) return w.smiles.cliques.buscar++;
    const abrir = ev.target.closest('[aria-controls="search-input-dropdown-counter-travelers"]');
    if (abrir) return abrir.setAttribute("aria-expanded", "true");
    const b = ev.target.closest(".smls-quantity-selector__action");
    if (!b) return;
    const vals = [...d.querySelectorAll(".smls-quantity-selector__value")];
    const n = vals.map((v) => Number(v.textContent));
    const i = vals.indexOf(b.parentElement.querySelector(".smls-quantity-selector__value"));
    const novo = [...n]; novo[i] += b.textContent === "+" ? 1 : -1;
    const [a, c, be] = novo;
    if (a < 1 || c < 0 || be < 0 || a + c + be > 9 || be > a) return;
    vals[i].textContent = String(novo[i]);
  }, true);
}

// Comportamento imitado da Smiles (React) dentro da página simulada.
function imitarSmiles(w, { renderizaDeNovo = false } = {}) {
  const d = w.document;
  const setter = Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype, "value").set;
  const OBRIGATORIOS = ["text-input-personalData.firstName", "text-input-personalData.lastName", "date-input-personalData.birthDate",
    "dropdown-input-personalData.gender", "text-input-personalData.documentNumberBpeta", "text-input-contact.email",
    "date-input-personalData.passportExpirationDate", "dropdown-input-personalData.passportIssuingCountry", "dropdown-input-personalData.documentTypeBpeta"];
  w.smiles = { cliques: { concluir: 0, pagamento: 0 } };
  d.addEventListener("click", (ev) => {
    const alvo = ev.target;
    const cab = alvo.closest(".accordion-header");
    if (cab) return cab.parentElement.classList.toggle("open");
    const entrada = alvo.closest(".dropdown-toggle input");
    if (entrada) return entrada.closest(".dropdown").querySelector("ul").classList.add("show");
    const opcao = alvo.closest(".dropdown-menu li button");
    if (opcao) {
      const dd = opcao.closest(".dropdown"), campo = dd.querySelector("input");
      const valor = opcao.querySelector("p").textContent;
      dd.querySelector("ul").classList.remove("show");
      if (renderizaDeNovo) {
        // SUPOSIÇÃO: o React troca o <input> por outro ao escolher (a referência antiga fica com valor vazio).
        const novo = campo.cloneNode(); setter.call(novo, valor); campo.replaceWith(novo);
      } else setter.call(campo, valor);
      return;
    }
    const botao = alvo.closest("button");
    if (botao && /Ir para pagamento/i.test(botao.textContent)) w.smiles.cliques.pagamento++;
    if (botao?.id === "saveButton") {
      ev.preventDefault();
      w.smiles.cliques.concluir++;
      const item = botao.closest(".accordion-item");
      let ok = true;
      for (const id of OBRIGATORIOS) {
        const c = item.querySelector(`[id="${id}"]`);
        if (!c) continue;
        const vazio = !c.value.trim();
        c.closest(".input-group").querySelector(".input-error").textContent = vazio ? "Campo obrigatório" : "";
        if (vazio) ok = false;
      }
      if (!ok) return;
      // Confirmado: o cartão fecha com o nome no título e os "Informar viajante" que faltam são renumerados.
      item.classList.remove("open"); item.classList.add("concluido");
      item.querySelector("h5").textContent = `${item.querySelector('[id="text-input-personalData.firstName"]').value} (confirmado)`;
      [...d.querySelectorAll(".accordion-item:not(.concluido) h5")].forEach((h, i) => { h.textContent = `Informar viajante ${i + 1}`; });
    }
  }, true);
}

// Abre a página simulada com a extensão carregada (nomes.js, leitor.js, painel.js), como o Chrome faria.
function abrir(opcoes, { renderizaDeNovo, armazenamento = {}, ia = async () => ({ erro: "sem IA no teste" }), guardado: compartilhado } = {}) {
  const dom = new JSDOM(opcoes.busca ? htmlBusca(opcoes.busca) : html(opcoes), { runScripts: "outside-only", url: "https://www.smiles.com.br/restrito/emissao-passagem/dados-viajantes", pretendToBeVisual: true });
  const w = dom.window;
  // "Hoje" fixo (30/11/2026, meio-dia): as idades dos testes não podem mudar com o calendário.
  const Real = w.Date, AGORA = new Real(2026, 10, 30, 12).getTime();
  w.Date = class extends Real { constructor(...a) { super(...(a.length ? a : [AGORA])); } static now() { return AGORA; } };
  // jsdom não tem innerText nem layout: innerText = texto visível aproximado.
  Object.defineProperty(w.HTMLElement.prototype, "innerText", { get() { return this.textContent; }, configurable: true });
  w.HTMLElement.prototype.scrollIntoView = () => {};
  const tempo = w.setTimeout.bind(w);
  w.setTimeout = (f, ms = 0, ...a) => tempo(f, Math.min(ms, 5), ...a); // esperas da extensão bem mais curtas no teste
  w.URL.createObjectURL = (b) => { w.ultimoArquivo = b; return "blob:teste"; }; w.URL.revokeObjectURL = () => {};
  const guardado = compartilhado || { local: { ...armazenamento }, session: {} };
  const area = (k) => ({ get: async (ch) => (typeof ch === "string" ? { [ch]: guardado[k][ch] } : { ...guardado[k] }), set: async (o) => Object.assign(guardado[k], o), remove: async (ch) => { [].concat(ch).forEach((c) => delete guardado[k][c]); } });
  w.chrome = { runtime: { getManifest: () => ({ version: "teste" }), sendMessage: async (m) => m.tipo === "ler" ? ia(m)
    : m.tipo === "padrao" ? { email: guardado.local.email_padrao || "", telefone: guardado.local.telefone_padrao || "" } : { ok: true } }, storage: { local: area("local"), session: area("session"), onChanged: { addListener() {} } } };
  w.registros = [];
  const clicar = w.HTMLAnchorElement.prototype.click;
  w.HTMLAnchorElement.prototype.click = function () { if (this.download) w.registros.push({ nome: this.download, arquivo: w.ultimoArquivo }); else clicar.call(this); };
  imitarSmiles(w, { renderizaDeNovo });
  imitarBusca(w);
  for (const f of require(path.join(RAIZ, "manifest.json")).content_scripts[0].js) w.eval(fs.readFileSync(path.join(RAIZ, f), "utf8"));
  return { w, d: w.document, painel: w.document.getElementById("pp-raiz").shadowRoot, guardado };
}

const esperarAte = async (cond, ms = 20000) => {
  const fim = Date.now() + ms;
  while (!cond()) { if (Date.now() > fim) throw new Error("tempo esgotado esperando a página"); await new Promise((r) => setTimeout(r, 10)); }
};

// Cola o texto no painel, lê e clica em "Preencher todos"; devolve os valores de cada cartão da Smiles.
async function preencherTodos(pagina, textoColado, { antes } = {}) {
  const { painel, d } = pagina;
  painel.querySelector(".abrir").click();
  painel.querySelector("textarea").value = textoColado;
  painel.querySelector(".ler").click();
  await esperarAte(() => painel.querySelector(".saida").textContent.trim());
  if (antes) await antes(painel);
  const todos = [...painel.querySelectorAll(".saida button")].find((b) => /Preencher todos/.test(b.textContent));
  if (!todos) throw new Error("Painel não leu: " + painel.querySelector(".saida").textContent.slice(0, 300));
  todos.click();
  await esperarAte(() => !todos.disabled && /Pronto|Preenchi todos/.test(todos.textContent));
  return { resumo: todos.textContent, cartoes: valores(d), avisos: [...painel.querySelectorAll(".pax .res")].map((r) => r.textContent) };
}

function valores(d) {
  return [...d.querySelectorAll(".accordion-item")].map((c) => {
    const v = (id) => c.querySelector(`[id="${id}"]`)?.value ?? null;
    return {
      titulo: c.querySelector("h5").textContent, nome: v("text-input-personalData.firstName"), sobrenome: v("text-input-personalData.lastName"),
      cpf: v("text-input-personalData.federalId"), nascimento: v("date-input-personalData.birthDate"), genero: v("dropdown-input-personalData.gender"),
      tipoDoc: v("dropdown-input-personalData.documentTypeBpeta"), documento: v("text-input-personalData.documentNumberBpeta"),
      vencimento: v("date-input-personalData.passportExpirationDate"), pais: v("dropdown-input-personalData.passportIssuingCountry"),
      telefone: v("phone-input-contact.phone"), email: v("text-input-contact.email"), confirmado: c.classList.contains("concluido"),
    };
  });
}

// Só lê (sem "Preencher todos"): devolve o painel com os cartões de conferência.
async function ler(pagina, textoColado) {
  const { painel } = pagina;
  painel.querySelector(".abrir").click();
  painel.querySelector("textarea").value = textoColado;
  painel.querySelector(".ler").click();
  await esperarAte(() => painel.querySelector(".saida").textContent.trim());
  return painel;
}

module.exports = { abrir, preencherTodos, ler, valores, esperarAte, html };
