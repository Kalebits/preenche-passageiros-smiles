// Painel dentro do site da Smiles: texto colado -> leitor.js (no navegador; IA só se a pessoa pedir) -> passageiros para conferir -> preenche
// o cartão "Informar viajante N". Com tudo certo, clica em "Concluir e continuar" DAQUELE viajante (confirma os dados
// dele). NUNCA clica em "Ir para pagamento": o pagamento é sempre você.
(() => {
  if (window.top !== window || document.getElementById("pp-raiz")) return;

  // ---------- registro (log) do "Preencher todos" ----------
  // Vai para quem mantém a extensão: SEM dados pessoais. Valores aparecem só como "preenchido"/"sem dado";
  // entram as opções escolhidas (tipo de documento, gênero), os tipos dos cartões e os erros.
  let diario = null;
  const anotar = (texto) => diario?.push(`${new Date().toLocaleTimeString("pt-BR")}  ${texto}`);
  const tem = (v) => (v ? "preenchido" : "sem dado");

  // Começa um registro (em toda leitura que falha, erro da IA e preenchimento): versão, página, navegador e a FORMA do
  // texto colado (letras viram A/a e números 9; só os rótulos ficam), para repetir o erro sem nenhum dado real.
  function comecarRegistro(evento) {
    diario = [];
    anotar(`Preenche Passageiros v${chrome.runtime.getManifest().version} | ${new Date().toLocaleDateString("pt-BR")} | ${evento}`);
    anotar(`Página: ${location.pathname} | Navegador: ${navigator.userAgent}`);
    const texto = (sombra.querySelector("textarea")?.value || "").trim();
    if (texto) diario.push("Forma do texto colado (letras = A/a, números = 9; só os rótulos ficam):", ...formaDoTexto(texto).split("\n").map((l) => `  | ${l}`));
  }
  function fecharRegistro() { const nome = baixarRegistro(); diario = null; return nome; }
  const notaRegistro = (nome) => aviso("nota", `Registro salvo em Downloads: ${nome}. Se algo deu errado, mande esse arquivo (não tem dados pessoais).`);

  function baixarRegistro() {
    const agora = new Date();
    const dois = (n) => String(n).padStart(2, "0"); // horário local no nome
    const nome = `preenche-passageiros-registro-${agora.getFullYear()}-${dois(agora.getMonth() + 1)}-${dois(agora.getDate())}-${dois(agora.getHours())}${dois(agora.getMinutes())}${dois(agora.getSeconds())}.txt`;
    const url = URL.createObjectURL(new Blob([diario.join("\n") + "\n"], { type: "text/plain;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: nome });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return nome;
  }

  // ---------- regras dos dados e leitura do texto: leitor.js ----------
  const { semAcento, digitos, telefone, dividirNome, lerTextoLocal, problemasDoTexto, paisDaNacionalidade, formaDoTexto } = globalThis.PP_LEITOR;

  // ---------- preencher a página ----------
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const ID = (id) => `[id="${id}"]`;
  const cartoes = () => [...document.querySelectorAll(ID("text-input-personalData.firstName"))].map((campo) => {
    let c = campo;
    while (c && !/^\s*Informar viajante\s*\d/i.test(c.innerText || "")) c = c.parentElement;
    return c;
  }).filter(Boolean);
  const norm = (x) => (x || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

  // O site é React: valor pelo setter nativo + eventos, senão ele ignora.
  function escrever(campo, valor) {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    campo.focus();
    setter.call(campo, valor);
    campo.dispatchEvent(new Event("input", { bubbles: true }));
    campo.dispatchEvent(new Event("change", { bubbles: true }));
    campo.blur();
  }
  // Clique "de gente": algumas listas reagem ao mousedown, outras ao click.
  function clicar(el) {
    for (const tipo of ["mousedown", "mouseup"]) el.dispatchEvent(new MouseEvent(tipo, { bubbles: true, cancelable: true, view: window }));
    el.click();
  }

  // Escolhe uma opção numa lista da Smiles (Tipo de documento, Gênero, País emissor). Até 3 tentativas; depois de
  // clicar, procura o campo DE NOVO no cartão (o React pode trocar o campo por outro ao escolher: a referência antiga
  // fica vazia, e era isso que fazia o "Tipo de documento" parecer não escolhido). Devolve { ok, motivo }.
  async function escolher(cartao, id, texto) {
    let motivo = "campo não achado";
    for (let tentativa = 1; tentativa <= 3; tentativa++) {
      const campo = cartao.querySelector(ID(id));
      if (!campo) break;
      if (norm(campo.value) === norm(texto)) return { ok: true };
      clicar(campo);
      await esperar(250 * tentativa);
      const lista = (campo.closest(".dropdown") || campo.parentElement.parentElement).querySelector("ul");
      const itens = [...(lista?.querySelectorAll("li") || [])];
      const parecidos = itens.filter((li) => norm(li.innerText).includes(norm(texto)));
      const item = itens.find((li) => norm(li.innerText) === norm(texto)) || (parecidos.length === 1 ? parecidos[0] : null);
      if (!item) { motivo = `opção não está na lista (${itens.length} opções)`; continue; }
      clicar(item.querySelector("button") || item);
      await esperar(250 * tentativa);
      const agora = cartao.querySelector(ID(id));
      if (norm(agora?.value) === norm(item.innerText)) return { ok: true, tentativa };
      motivo = `cliquei na opção, mas o campo ficou ${agora?.value ? "com outro valor" : "vazio"}`;
    }
    return { ok: false, motivo };
  }

  // Cartão fechado: clica no título "Informar viajante N". Aberto = classe "open" (página real), senão pela altura.
  const aberto = (cartao) => cartao.classList.contains("accordion-item") ? cartao.classList.contains("open") : cartao.getBoundingClientRect().height > 250;
  async function expandir(cartao) {
    if (aberto(cartao)) return;
    const titulo = [...cartao.querySelectorAll("h5, h4, h3")].find((el) => /^\s*Informar viajante\s*\d+\s*$/i.test(el.innerText));
    titulo?.click();
    await esperar(700);
  }

  // "Pessoa adulta a partir de 12 anos" / "Criança…" / "Bebê até 23 meses": o tipo do lugar.
  const tipoDoCartao = (c) => {
    const tipo = (c.querySelector(".passenger-description")?.innerText || (c.innerText || "").slice(0, 150));
    return /beb/i.test(tipo) ? "Bebê" : /crian/i.test(tipo) ? "Criança" : "Adulto";
  };
  const data = (s) => { const [d, m, a] = (s || "").split("/").map(Number); return a ? new Date(a < 100 ? 2000 + a : a, m - 1, d) : null; };
  // A Smiles manda considerar a idade "ao fim da viagem": a data do último voo do resumo ("Ter, 16/02/27").
  // Sem resumo na página, vale hoje.
  function dataDaViagem() {
    const datas = [...document.querySelectorAll(".flight-date")].map((e) => (e.innerText.match(/\d{1,2}\/\d{1,2}\/\d{2,4}/) || [])[0]).map(data).filter(Boolean);
    return datas.length ? new Date(Math.max(...datas)) : new Date();
  }
  function tipoPelaIdade(nascimento, ref = dataDaViagem()) {
    const n = data(nascimento);
    if (!n || n > ref) return ""; // data no futuro não é idade: quem chama recusa
    const meses = (ref.getFullYear() - n.getFullYear()) * 12 + ref.getMonth() - n.getMonth() - (ref.getDate() < n.getDate() ? 1 : 0);
    return meses < 24 ? "Bebê" : meses < 144 ? "Criança" : "Adulto";
  }

  // Erros que o site mostra embaixo de cada campo (".input-error") ou em alerta. A caixinha do WhatsApp tem a classe
  // "without-error" e por isso era contada como erro antes.
  const errosDoSite = (cartao) => [...cartao.querySelectorAll(".input-error, [role=alert]")]
    .map((e) => e.innerText.replace(/error_outline/g, "").replace(/\s+/g, " ").trim())
    .filter((t) => t && !/viajantes favoritos|notificações pelo WhatsApp/i.test(t));

  // Tela internacional: não tem "Tipo de documento"; tem Passaporte, Vencimento e País emissor.
  const telaInternacional = () => !document.querySelector(ID("dropdown-input-personalData.documentTypeBpeta")) &&
    !!document.querySelector(`${ID("date-input-personalData.passportExpirationDate")}, ${ID("dropdown-input-personalData.passportIssuingCountry")}, ${ID("text-input-personalData.passportNumber")}`);
  const vencidoNaViagem = (validade) => { const v = data(validade); return v ? v < dataDaViagem() : false; };

  // Documento pelo que veio: CPF -> "Outro Documento Oficial" com o CPF; passaporte -> "Passaporte".
  // Internacional: sempre passaporte (obrigatório). Nacional com os dois: CPF.
  const numeroPassaporte = (p) => (p.passaporte || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  function documento(p, internacional) {
    const cpf = digitos(p.cpf);
    if (!internacional && cpf.length === 11) return ["Outro Documento Oficial", cpf];
    return ["Passaporte", numeroPassaporte(p)];
  }

  // Confirmar ("Concluir e continuar") faz a Smiles renumerar os cartões que faltam: por isso o cartão vem como
  // elemento guardado ANTES de qualquer confirmação, nunca procurado de novo pelo número.
  // Clica em "Concluir e continuar" do cartão (só ele; nunca "Ir para pagamento").
  async function confirmarCartao(cartao) {
    const concluir = [...cartao.querySelectorAll("button")].find((b) => /^\s*Concluir e continuar\s*$/i.test(b.innerText));
    if (!concluir || concluir.disabled) {
      anotar(`    Concluir e continuar: ${concluir ? "botão desabilitado" : "botão não achado"}`);
      return false;
    }
    concluir.click();
    await esperar(600);
    anotar("    Concluir e continuar: CLICADO");
    return true;
  }

  async function preencher(cartao, n, p, internacional, { confirmar = true } = {}) {
    if (!cartao) throw new Error(`Não achei o cartão "Informar viajante ${n}" nesta página.`);
    anotar(`  viajante ${n} (${tipoDoCartao(cartao)}): cartão ${aberto(cartao) ? "aberto" : "fechado"}`);
    await expandir(cartao);
    const falhas = [];
    const campo = (id) => cartao.querySelector(ID(id));
    const por = (id, valor, nome) => {
      const c = campo(id);
      anotar(`    ${nome}: ${!valor ? "sem dado" : c ? "preenchido" : "CAMPO NÃO ACHADO na página"}`);
      if (!valor) return falhas.push(`${nome} (sem dado)`);
      c ? escrever(c, valor) : falhas.push(`${nome} (campo não achado)`);
    };
    const lista = async (id, valor, nome) => {
      const r = await escolher(cartao, id, valor);
      anotar(`    ${nome}: ${r.ok ? `escolhido${r.tentativa > 1 ? ` (na tentativa ${r.tentativa})` : ""}` : `NÃO ESCOLHIDO: ${r.motivo}`}`);
      if (!r.ok) falhas.push(`${nome} (${r.motivo})`);
    };
    const { nome, ultimo } = dividirNome(p);
    // A Smiles corta em 24 letras sem avisar: melhor parar e a pessoa abreviar.
    for (const [v, rotulo] of [[nome, "Nome"], [ultimo, "Último sobrenome"]]) {
      if (v.length > 24) { falhas.push(`${rotulo} com mais de 24 letras: abrevie`); anotar(`    ${rotulo}: MAIS DE 24 LETRAS`); }
    }
    por("text-input-personalData.firstName", nome, "Nome");
    por("text-input-personalData.lastName", ultimo, "Último sobrenome");
    if (digitos(p.cpf).length === 11 && campo("text-input-personalData.federalId")) por("text-input-personalData.federalId", digitos(p.cpf), "CPF");
    if (!campo("dropdown-input-personalData.documentTypeBpeta")) {
      // Internacional: o número vai no campo "Passaporte" (hoje é o documentNumberBpeta; antes era passportNumber),
      // mais vencimento e país emissor (lista em português, ex.: "Brasil", "Estados Unidos").
      const idNumero = campo("text-input-personalData.passportNumber") ? "text-input-personalData.passportNumber" : "text-input-personalData.documentNumberBpeta";
      por(idNumero, numeroPassaporte(p), "Passaporte");
      por("date-input-personalData.passportExpirationDate", p.passaporte_validade, "Vencimento do passaporte");
      if (vencidoNaViagem(p.passaporte_validade)) falhas.push("Passaporte VENCIDO na data da viagem");
      if (!p.passaporte_pais) { falhas.push("País emissor (sem dado)"); anotar("    País emissor: sem dado"); }
      else await lista("dropdown-input-personalData.passportIssuingCountry", p.passaporte_pais, "País emissor");
    } else {
      const [tipo, numero] = documento(p, internacional);
      await lista("dropdown-input-personalData.documentTypeBpeta", tipo, `Tipo de documento "${tipo}"`);
      await esperar(200);
      por("text-input-personalData.documentNumberBpeta", numero, "Número do documento");
    }
    por("date-input-personalData.birthDate", p.nascimento, "Data de nascimento");
    if (!p.sexo) { falhas.push("Gênero (não sei pelo nome: escolha)"); anotar("    Gênero: sem dado"); }
    else await lista("dropdown-input-personalData.gender", p.sexo, `Gênero (${p.sexo_origem || "digitado"})`);
    por("text-input-contact.email", (p.email || "").trim(), "E-mail (obrigatório)");
    por("phone-input-contact.phone", telefone(p.telefone), "Telefone (obrigatório)");
    await esperar(500);
    const doSite = [...new Set(errosDoSite(cartao))];
    doSite.forEach((e) => anotar(`    ERRO DO SITE: ${e.slice(0, 160)}`));
    falhas.push(...doSite);
    // Só confirma o viajante se nada faltou e o site não reclamou de nada.
    const confirmou = confirmar && !falhas.length && await confirmarCartao(cartao);
    if (falhas.length) anotar("    Concluir e continuar: não clicado (há falhas)");
    cartao.scrollIntoView({ behavior: "smooth", block: "start" });
    return { falhas, confirmou };
  }

  // ---------- painel ----------
  const raiz = document.createElement("div");
  raiz.id = "pp-raiz";
  document.body.append(raiz);
  const sombra = raiz.attachShadow({ mode: "open" });
  sombra.innerHTML = `
  <style>
    :host { all: initial; }
    * { box-sizing: border-box; font-family: system-ui, "Segoe UI", sans-serif; }
    .abrir { position: fixed; right: 18px; bottom: 18px; z-index: 2147483646; padding: 12px 18px; border: 0; border-radius: 999px;
      background: #ff5a00; color: #fff; font-weight: 700; font-size: 14px; box-shadow: 0 6px 20px #0004; cursor: pointer; }
    .painel { position: fixed; right: 18px; bottom: 76px; z-index: 2147483647; width: 400px; max-height: 80vh; overflow: auto;
      background: #fff; color: #18181b; border-radius: 14px; box-shadow: 0 18px 50px #0006; padding: 16px; font-size: 14px; }
    h2 { margin: 0 0 10px; font-size: 17px; }
    .tipo-voo { margin: 0 0 10px; padding: 8px 10px; border-radius: 8px; background: #f4f4f5; font-weight: 600; }
    .seg { display: flex; gap: 4px; background: #f4f4f5; border-radius: 10px; padding: 4px; margin-bottom: 10px; }
    .seg label { flex: 1; text-align: center; padding: 6px; border-radius: 8px; cursor: pointer; }
    .seg input { display: none; } .seg label:has(input:checked) { background: #fff; font-weight: 700; box-shadow: 0 1px 3px #0002; }
    textarea { width: 100%; min-height: 70px; margin-top: 8px; padding: 8px; border: 1px solid #d4d4d8; border-radius: 8px; font-size: 13px; }
    button.acao { width: 100%; margin-top: 8px; padding: 10px; border: 0; border-radius: 8px; background: #ff5a00; color: #fff; font-weight: 700; cursor: pointer; }
    button.acao:disabled { opacity: .6; cursor: wait; }
    button.leve { background: #f4f4f5; color: #18181b; }
    .pax { border: 1px solid #e4e4e7; border-radius: 10px; padding: 10px; margin-top: 10px; }
    .pax h3 { margin: 0 0 6px; font-size: 14px; }
    .grade { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
    .grade label { display: flex; flex-direction: column; font-size: 11px; color: #52525b; gap: 2px; }
    .grade input { padding: 6px; border: 1px solid #d4d4d8; border-radius: 6px; font-size: 13px; color: #18181b; }
    .linha { display: flex; gap: 6px; align-items: center; margin-top: 8px; } .linha select { padding: 7px; border-radius: 6px; }
    .erro { background: #fee2e2; color: #991b1b; border: 2px solid #dc2626; border-radius: 10px; padding: 10px; margin-top: 10px; font-weight: 600; }
    .ok { background: #dcfce7; color: #166534; border-radius: 10px; padding: 10px; margin-top: 10px; }
    .atencao { background: #fef3c7; color: #92400e; border: 1px solid #f59e0b; border-radius: 10px; padding: 8px 10px; margin: 6px 0; font-weight: 600; }
    .nota { font-size: 11px; color: #71717a; margin-top: 8px; }
  </style>
  <button class="abrir">Passageiros</button>
  <div class="painel" hidden>
    <h2>Preencher passageiros</h2>
    <p class="tipo-voo"></p>
    <textarea placeholder="Cole os dados como vieram do cliente (nome, CPF, nascimento, passaporte, e-mail, telefone...)"></textarea>
    <button class="acao ler">Ler dados</button>
    <div class="saida"></div>
    <p class="nota">O texto é lido aqui no navegador. Nada é enviado à Smiles sem você clicar em "Concluir e continuar",
      e nada vai para uma IA sem você clicar em "Ler com IA".</p>
  </div>`;
  const $ = (s) => sombra.querySelector(s);
  const painel = $(".painel");
  $(".abrir").onclick = () => {
    painel.hidden = !painel.hidden;
    lerPadrao();
    usarGuardados();
    $(".tipo-voo").textContent = telaInternacional() ? "Voo internacional: passaporte obrigatório (número, vencimento e país)."
      : "Voo nacional: documento = CPF (ou passaporte, se não houver CPF).";
  };


  const internacional = telaInternacional;
  // País emissor: sempre um nome da lista da Smiles (paises.js). Veio escrito ("País: Brasil"): o da lista que bate.
  // Não veio: pela nacionalidade; sem nacionalidade, Brasil (a maioria), com aviso amarelo. Nacionalidade que não
  // conhecemos: fica em branco para escolher na lista.
  const PAISES_SMILES = globalThis.PP_PAISES || [];
  const paisDaLista = (nome) => PAISES_SMILES.find((x) => norm(x) === norm(nome)) || PAISES_SMILES.find((x) => norm(x).startsWith(norm(nome) + " (")) || "";
  function completarPais(p) {
    if (!p.passaporte) return;
    if (p.passaporte_pais) { p.passaporte_pais = paisDaLista(p.passaporte_pais); return; }
    const nac = (p.nacionalidade || "").trim();
    p.passaporte_pais = nac ? paisDaLista(paisDaNacionalidade(nac)) : "Brasil";
    p.pais_deduzido = !!p.passaporte_pais;
  }
  // Contato padrão da emissão (opções da extensão): vale para quem veio sem e-mail/telefone. Lido pelo service worker:
  // a página da Smiles não tem acesso ao armazenamento da extensão (onde também fica a chave da IA).
  const padrao = {};
  const lerPadrao = () => chrome.runtime.sendMessage({ tipo: "padrao" })
    .then((o) => Object.assign(padrao, { email: (o?.email || "").trim(), telefone: (o?.telefone || "").trim() })).catch(() => {});
  lerPadrao();
  // Gênero que vier como "M"/"F" (ou "masc."/"fem.") vira o nome da lista da Smiles.
  const generoSmiles = (s) => /^\s*m/i.test(s || "") ? "Masculino" : /^\s*f/i.test(s || "") ? "Feminino" : "";
  const nascimentoValido = (s) => /^\d{2}\/\d{2}\/\d{4}$/.test(s || "") && !!tipoPelaIdade(s, new Date());
  // Texto colado (de cliente) nunca vira HTML.
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const aviso = (classe, texto) => { const d = document.createElement("div"); d.className = classe; d.textContent = texto; return d; };
  const CAMPOS = [["nome", "Nome(s)"], ["sobrenome", "Sobrenome(s)"], ["nascimento", "Nascimento"], ["sexo", "Sexo"],
    ["cpf", "CPF"], ["passaporte", "Passaporte"], ["passaporte_validade", "Vencimento passaporte"],
    ["passaporte_pais", "País emissor"], ["email", "E-mail"], ["telefone", "Telefone"]];

  // Um lugar por passageiro: o primeiro cartão LIVRE do tipo dele (adulto/criança/bebê pela idade), na ordem do
  // texto. Sem lugar do tipo, o primeiro livre (aí o "Preencher" recusa e avisa que o tipo não bate).
  function sugerirLugares(lista) {
    const cs = cartoes(), usados = new Set();
    return lista.map((p, i) => {
      const tipo = tipoPelaIdade(p.nascimento) || "Adulto";
      let k = cs.findIndex((c, j) => !usados.has(j) && tipoDoCartao(c) === tipo);
      if (k < 0) k = cs.findIndex((c, j) => !usados.has(j));
      if (k < 0) return Math.min(i + 1, Math.max(cs.length, 1));
      usados.add(k);
      return k + 1;
    });
  }

  function cartaoPax(p, i, lugar) {
    const caixa = document.createElement("div");
    caixa.className = "pax";
    caixa.dataset.sobrenomeInformado = p.sobrenome_informado ? "1" : "";
    const pais = p.pais_deduzido ? `<div class="atencao">País emissor do passaporte não veio: usei ${esc(p.passaporte_pais)}. Confira.</div>`
      : p.passaporte && !p.passaporte_pais ? `<div class="erro">País emissor: não conheço a nacionalidade informada. Escolha o país na lista "País emissor".</div>` : "";
    const nasc = p.nascimento && !nascimentoValido(p.nascimento) ? `<div class="erro">Data de nascimento estranha (${esc(p.nascimento)}): use DD/MM/AAAA, ano com 4 números.</div>` : "";
    const genero = !p.sexo ? `<div class="erro">Gênero desconhecido: não deu para saber pelo nome. Escolha na lista "Sexo".</div>`
      : p.sexo_origem === "nome" ? `<div class="atencao">Gênero deduzido pelo nome (${esc(p.sexo)}): confira.</div>` : "";
    caixa.innerHTML = `<h3>Passageiro ${i + 1}</h3>${genero}${pais}${nasc}<div class="grade"></div>
      <div class="linha">Preencher no viajante <select class="lugar"></select><button class="acao" style="margin:0;flex:1">Preencher</button></div>
      <div class="res"></div>`;
    for (const [k, rotulo] of CAMPOS) {
      const l = document.createElement("label");
      // Gênero e país emissor: só as opções da lista da Smiles (nada escrito à mão que ela não aceite).
      const opcoesDaLista = k === "sexo" ? ["Feminino", "Masculino"] : k === "passaporte_pais" ? PAISES_SMILES : null;
      const inp = document.createElement(opcoesDaLista ? "select" : "input");
      if (opcoesDaLista) inp.append(...["", ...opcoesDaLista].map((v) => new Option(v || "escolha…", v)));
      inp.value = p[k] || ""; inp.dataset.k = k;
      if (k === "sobrenome") inp.addEventListener("input", () => { caixa.dataset.sobrenomeInformado = "1"; });
      l.append(rotulo, inp);
      caixa.querySelector(".grade").append(l);
    }
    const sel = caixa.querySelector("select.lugar");
    const lista = cartoes();
    lista.forEach((c, k) => sel.append(new Option(`${k + 1} · ${tipoDoCartao(c)}`, k + 1)));
    if (!lista.length) sel.append(new Option("1", 1));
    sel.value = String(lugar || Math.min(i + 1, Math.max(lista.length, 1)));
    // Preenche e confirma este passageiro; devolve true só se ficou tudo certo (o "Preencher todos" para no primeiro false).
    // opcoes.cartoes: lista guardada no começo do "Preencher todos"; opcoes.confirmar: false = só preenche.
    caixa.executar = async ({ cartoes: guardados = cartoes(), confirmar = true } = {}) => {
      const dados = Object.fromEntries([...caixa.querySelectorAll("[data-k]")].map((x) => [x.dataset.k, x.value.trim()]));
      dados.sobrenome_informado = caixa.dataset.sobrenomeInformado === "1";
      dados.sexo_origem = dados.sexo === (p.sexo || "") ? p.sexo_origem : "digitado"; // de onde veio o gênero (para o registro)
      // Um único e-mail (ou celular) entre todos os passageiros vale para quem veio sem.
      for (const k of ["email", "telefone"]) {
        const valores = [...new Set([...sombra.querySelectorAll(`.pax input[data-k=${k}]`)].map((x) => x.value.trim()).filter(Boolean))];
        if (!dados[k] && valores.length === 1) {
          dados[k] = valores[0];
          caixa.querySelector(`input[data-k=${k}]`).value = valores[0]; // mostra no cartão o que vai ser usado
        }
        // Ninguém mandou: o contato padrão da emissão (opções da extensão), se houver.
        if (!dados[k] && padrao[k]) dados[k] = caixa.querySelector(`input[data-k=${k}]`).value = padrao[k];
      }
      const res = caixa.querySelector(".res");
      const recusa = (texto) => { anotar(`  RECUSADO: ${texto}`); res.replaceChildren(aviso("erro", texto)); return { ok: false, problema: texto }; };
      anotar(`Passageiro ${i + 1} -> viajante ${sel.value}; veio: ${["nome", "sobrenome", "nascimento", "cpf", "passaporte", "email", "telefone"]
        .map((k) => `${k} ${tem(dados[k])}`).join(", ")}; passaporte_validade ${tem(dados.passaporte_validade)}; ` +
        `país "${dados.passaporte_pais || ""}"; sexo "${dados.sexo || ""}"`);
      if (!nascimentoValido(dados.nascimento)) return recusa("Data de nascimento inválida: use DD/MM/AAAA, com o ano de 4 números e no passado.");
      if (internacional() && !dados.passaporte) return recusa("Voo internacional exige passaporte. Esta pessoa está sem número de passaporte.");
      if (!internacional() && digitos(dados.cpf).length !== 11 && !dados.passaporte) {
        return recusa("Sem documento: mande o CPF (nacional) ou o passaporte.");
      }
      const cartao = guardados[Number(sel.value) - 1];
      const tipo = tipoPelaIdade(dados.nascimento);
      if (cartao && tipo && tipo !== tipoDoCartao(cartao)) {
        return recusa(`Pela data de nascimento esta pessoa é ${tipo}, mas o viajante ${sel.value} é lugar de ${tipoDoCartao(cartao)}. Escolha outro viajante.`);
      }
      try {
        const { falhas, confirmou } = await preencher(cartao, Number(sel.value), dados, internacional(), { confirmar });
        if (falhas.length) return recusa(`Preenchi, mas NÃO confirmei. Confira: ${falhas.join(" · ")}`);
        res.replaceChildren(aviso("ok", !confirmar ? `Viajante ${sel.value} preenchido.`
          : confirmou ? `Viajante ${sel.value} preenchido e confirmado ("Concluir e continuar").`
            : `Viajante ${sel.value} preenchido, mas não achei o "Concluir e continuar": clique você.`));
        return { ok: true, cartao, confirmou };
      } catch (e) {
        anotar(`  EXCEÇÃO: ${e.message} | ${(e.stack || "").split("\n").slice(1, 3).join(" ").trim()}`);
        return recusa(e.message);
      }
    };
    // Sozinho, só preenche: confirmar aqui faria a Smiles renumerar os outros viajantes e as escolhas de lugar errariam.
    caixa.querySelector("button").onclick = async () => {
      comecarRegistro("Preencher (um passageiro)");
      await caixa.executar({ confirmar: false });
      caixa.querySelector(".res").append(notaRegistro(fecharRegistro()));
    };
    return caixa;
  }

  // ---------- passageiros guardados entre a busca e a tela de viajantes ----------
  // Só na memória do navegador (chrome.storage.session: some ao fechar o navegador), nunca na nuvem nem sincronizados.
  // Somem também depois de 3 horas, ao colar outra lista, no botão "Apagar" ou quando todos forem confirmados.
  const GUARDA_MS = 3 * 60 * 60 * 1000;
  const sessao = chrome.storage?.session;
  // A liberação da memória da sessão para a página vem do service worker; se ele ainda não acordou (logo depois de
  // abrir o navegador), acorda com um "ping" e tenta de novo. Também pede para ele apagar sozinho no prazo.
  async function guardar(texto, lista) {
    const dados = { pp_guardados: { texto, lista: JSON.parse(JSON.stringify(lista)), ate: Date.now() + GUARDA_MS } };
    for (let tentativa = 0; tentativa < 2; tentativa++) {
      try {
        await sessao.set(dados);
        chrome.runtime.sendMessage({ tipo: "apagarEm", quando: dados.pp_guardados.ate }).catch(() => {});
        return true;
      } catch { await chrome.runtime.sendMessage({ tipo: "ping" }).catch(() => {}); }
    }
    return false;
  }
  const apagarGuardados = () => sessao?.remove("pp_guardados").catch(() => {});
  async function lerGuardados() {
    const g = (await sessao?.get("pp_guardados").catch(() => null))?.pp_guardados;
    if (!g) return null;
    if (!(g.ate > Date.now())) { apagarGuardados(); return null; }
    return g;
  }

  // ---------- tela de busca: quantidade de adultos, crianças e bebês ----------
  // Seletor real: "Pessoas adultas" / "Crianças 2 a 11 anos" / "Bebês Até 23 meses", cada um com − valor +.
  const seletorQuantidade = () => document.querySelector("#search-input-dropdown-counter-travelers");
  // Com a lista fechada, a Smiles pode nem ter o seletor na página: basta o botão "N Viajantes" que abre a lista.
  const naBusca = () => !!(seletorQuantidade() || document.querySelector('[aria-controls="search-input-dropdown-counter-travelers"]'));
  function linhaDoTipo(tipo) {
    const re = { Adulto: /adult/i, Criança: /crian/i, Bebê: /beb/i }[tipo];
    return [...(seletorQuantidade()?.querySelectorAll("li") || [])].find((li) => re.test(li.innerText));
  }
  // A Smiles manda considerar a idade no fim da viagem; na busca ainda não sabemos a data: conta hoje e avisa.
  const contarTipos = (lista) => lista.reduce((n, p) => { n[tipoPelaIdade(p.nascimento, new Date()) || "Adulto"]++; return n; }, { Adulto: 0, Criança: 0, Bebê: 0 });
  // Clica no − e no + até cada número bater. Não clica em "Buscar". Devolve os tipos que não chegaram ao número.
  async function ajustarQuantidade(alvo) {
    const botaoAbrir = document.querySelector('[aria-controls="search-input-dropdown-counter-travelers"]');
    if (botaoAbrir && botaoAbrir.getAttribute("aria-expanded") !== "true") { botaoAbrir.click(); await esperar(300); }
    const faltou = [];
    // Adultos primeiro: a Smiles não deixa ter mais bebês que adultos.
    for (const tipo of ["Adulto", "Criança", "Bebê"]) {
      const linha = linhaDoTipo(tipo);
      if (!linha) { faltou.push(`${tipo} (linha não achada)`); continue; }
      const valor = () => Number(linha.querySelector(".smls-quantity-selector__value")?.innerText);
      const [menos, mais] = linha.querySelectorAll(".smls-quantity-selector__action");
      for (let i = 0; i < 12 && valor() !== alvo[tipo]; i++) {
        const antes = valor();
        clicar(valor() < alvo[tipo] ? mais : menos);
        await esperar(150);
        if (valor() === antes) break; // a Smiles não deixou passar daqui
      }
      if (valor() !== alvo[tipo]) faltou.push(`${tipo}: ficou ${valor()}, queria ${alvo[tipo]}`);
    }
    return faltou;
  }

  $(".ler").onclick = (ev) => lerDados(ev.currentTarget, false);
  async function lerDados(botao, comIA) {
    const saida = $(".saida"), texto = $("textarea").value;
    if (!texto.trim()) return saida.replaceChildren(aviso("erro", "Cole o texto dos passageiros."));
    // Lê aqui mesmo. Se faltar algo, mostra o quê; o texto só vai para a IA se a pessoa clicar para isso.
    const local = comIA ? null : lerTextoLocal(texto);
    if (!local && !comIA) {
      const botaoIA = document.createElement("button");
      botaoIA.className = "acao leve";
      botaoIA.textContent = "Ler com IA (manda o texto para a IA escolhida nas opções, com a sua chave)";
      botaoIA.onclick = () => lerDados(botaoIA, true);
      comecarRegistro("Leitura no navegador não conseguiu ler tudo");
      problemasDoTexto(texto).forEach((p) => anotar(`  ${p.replace(/ \([^)]*\)/, "")}`)); // sem o nome da pessoa
      const nome = fecharRegistro();
      return saida.replaceChildren(aviso("erro", `Não consegui ler tudo aqui. Corrija o texto e clique em "Ler dados" de novo: ` +
        problemasDoTexto(texto).join(" · ")), botaoIA, notaRegistro(nome));
    }
    const rotulo = botao.textContent;
    botao.disabled = true; botao.textContent = "Lendo… (até 20 s)";
    try {
      const r = local ? { passageiros: local } : await chrome.runtime.sendMessage({ tipo: "ler", texto });
      if (r?.erro) throw new Error(r.erro);
      const lista = r?.passageiros || [];
      if (!lista.length) return saida.replaceChildren(aviso("erro", "Não achei passageiros nos dados."));
      const guardou = await guardar(texto, lista);
      mostrarPassageiros(lista, (local ? "Lido aqui no navegador, sem IA (nada saiu do computador)." : "Lido pela IA: confira com atenção.") +
        (guardou ? "" : " Não consegui guardar a lista para a próxima tela: se mudar de página, cole de novo."));
    } catch (e) {
      comecarRegistro(`Erro na leitura${comIA ? " com IA" : ""}: ${e.message}`);
      saida.replaceChildren(aviso("erro", e.message), notaRegistro(fecharRegistro()));
    } finally {
      botao.disabled = false; botao.textContent = rotulo;
    }
  }

  // Ao abrir o painel sem nada lido: usa os passageiros guardados (colados na busca ou antes de recarregar a página).
  async function usarGuardados() {
    if (sombra.querySelector(".saida").childElementCount) return;
    const g = await lerGuardados();
    if (!g || sombra.querySelector(".saida").childElementCount) return; // leu outra coisa enquanto isso
    $("textarea").value = g.texto;
    const hora = new Date(g.ate).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    mostrarPassageiros(g.lista, `Passageiros guardados (${g.lista.length}): apagam sozinhos às ${hora}, ao fechar o navegador ou quando todos forem confirmados.`);
  }

  function mostrarPassageiros(lista, nota) {
    const saida = $(".saida");
    // Da IA pode vir número em vez de texto (telefone 829...): tudo vira texto antes de conferir.
    lista.forEach((p) => { for (const k of Object.keys(p)) if (typeof p[k] === "number") p[k] = String(p[k]); });
    // Um único e-mail/celular entre os passageiros já aparece em todos.
    for (const k of ["email", "telefone"]) {
      const valores = [...new Set(lista.map((p) => (p[k] || "").trim()).filter(Boolean))];
      if (valores.length === 1) lista.forEach((p) => { if (!(p[k] || "").trim()) p[k] = valores[0]; });
    }
    lista.forEach((p) => { p.sexo = generoSmiles(p.sexo); completarPais(p); });
    const origem = aviso("nota", nota);
    const apagar = document.createElement("button");
    apagar.className = "acao leve"; apagar.textContent = "Apagar passageiros";
    apagar.onclick = async () => { await apagarGuardados(); $("textarea").value = ""; saida.replaceChildren(aviso("ok", "Passageiros apagados deste navegador.")); };

    // Tela de busca (sem "Informar viajante"): só conta e ajusta a quantidade.
    if (!cartoes().length && naBusca()) {
      const n = contarTipos(lista);
      const ajustar = document.createElement("button");
      ajustar.className = "acao";
      ajustar.textContent = `Ajustar quantidade na busca: ${n.Adulto} adulto(s), ${n.Criança} criança(s), ${n.Bebê} bebê(s)`;
      const avisos = [];
      if (n.Bebê > n.Adulto) avisos.push(aviso("erro", "Mais bebês que adultos: cada bebê viaja no colo de um adulto."));
      avisos.push(aviso("atencao", "Idade contada hoje. A Smiles conta no fim da viagem: criança ou bebê que faz aniversário até a volta pode mudar de tipo. Na tela de viajantes eu confiro de novo."));
      ajustar.onclick = async () => {
        ajustar.disabled = true;
        const faltou = await ajustarQuantidade(n);
        ajustar.disabled = false;
        ajustar.after(faltou.length ? aviso("erro", `Não consegui ajustar: ${faltou.join(" · ")}. Ajuste você.`)
          : aviso("ok", "Quantidade ajustada. Escolha as datas e clique em Buscar; na tela de viajantes os passageiros já vão estar aqui."));
      };
      return saida.replaceChildren(origem, ajustar, ...avisos, apagar);
    }

    const todos = document.createElement("button");
    todos.className = "acao"; todos.textContent = `Preencher todos (${lista.length}) e confirmar no fim`;
    const lugares = sugerirLugares(lista);
    const caixas = lista.map((p, i) => cartaoPax(p, i, lugares[i]));
    const naPagina = cartoes().length;
    const conferencia = naPagina && naPagina !== lista.length
      ? [aviso("atencao", `A página tem ${naPagina} viajante(s) e a lista tem ${lista.length}. Confira se a busca foi feita com a quantidade certa.`)] : [];
    // Preenche todos, mesmo com erro em algum; no fim confirma os sem problema. "Ir para pagamento" é sempre você.
    todos.onclick = async () => {
      // Antes de tudo: cada passageiro num viajante diferente, e viajantes suficientes. Senão um sobrescreveria outro.
      const lista = cartoes(), escolhidos = caixas.map((c) => c.querySelector("select.lugar").value);
      const repetido = escolhidos.find((v, i) => escolhidos.indexOf(v) !== i);
      const problema = caixas.length > lista.length
        ? `São ${caixas.length} passageiros e a página tem ${lista.length} viajante(s). Confira a quantidade na busca da Smiles.`
        : repetido ? `Dois passageiros estão no mesmo viajante (${repetido}). Escolha um viajante diferente para cada um.` : "";
      todos.parentElement.querySelector(".erro.antes")?.remove();
      if (problema) {
        const e = aviso("erro antes", `Não preenchi nada: ${problema}`);
        return todos.after(e);
      }
      todos.disabled = true;
      comecarRegistro("Preencher todos");
      anotar(`Voo: ${internacional() ? "internacional" : "nacional"} | passageiros lidos: ${caixas.length} | ` +
        `cartões na página: ${lista.length} (${lista.map((c, k) => `${k + 1}:${tipoDoCartao(c)}`).join(" ")})`);
      // 1) Preenche todos, sem confirmar e sem parar por erro (confirmar no meio renumeraria os cartões).
      const resultados = [];
      for (const c of caixas) {
        c.scrollIntoView({ block: "nearest" });
        resultados.push({ c, r: await c.executar({ cartoes: lista, confirmar: false }) });
        await esperar(300);
      }
      // 2) Confirma os que ficaram sem problema, do último para o primeiro: assim a renumeração da Smiles não
      //    mexe nos que ainda faltam.
      anotar("Confirmando os viajantes sem problema, do último para o primeiro:");
      let confirmados = 0;
      for (const { c, r } of [...resultados].reverse()) {
        if (!r.ok) continue;
        if (await confirmarCartao(r.cartao)) {
          confirmados++;
          c.querySelector(".res").replaceChildren(aviso("ok", "Preenchido e confirmado (\"Concluir e continuar\")."));
        } else {
          c.querySelector(".res").replaceChildren(aviso("erro", "Preenchido, mas não consegui clicar em \"Concluir e continuar\": clique você."));
        }
      }
      const comProblema = resultados.filter(({ r }) => !r.ok).length;
      anotar(`FIM: ${resultados.length} preenchido(s), ${confirmados} confirmado(s), ${comProblema} com problema. Parei antes do pagamento.`);
      if (!comProblema && confirmados === resultados.length) await apagarGuardados(); // terminou: os dados saem da memória
      const arquivo = fecharRegistro();
      todos.disabled = false;
      todos.after(notaRegistro(arquivo));
      todos.textContent = comProblema
        ? `Preenchi todos; ${confirmados} confirmado(s). ${comProblema} com aviso vermelho: confira e confirme você.`
        : `Pronto: ${confirmados} viajante(s) preenchidos e confirmados. Confira e vá para o pagamento você.`;
    };
    saida.replaceChildren(origem, ...conferencia, todos, ...caixas, apagar);
  }
})();
