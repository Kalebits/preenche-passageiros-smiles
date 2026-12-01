// Tela da Smiles (adapter da página): tudo o que depende do HTML da Smiles — ids dos campos, listas, cartões
// "Informar viajante N", resumo do voo e o seletor de quantidade da busca. Quando a Smiles mudar, a correção é aqui.
// NUNCA clica em "Ir para pagamento" nem em "Buscar".
// Interface (PP_SMILES):
//   viajantes() -> elementos dos cartões "Informar viajante N", na ordem; tipoDoViajante(v) -> "Adulto"|"Criança"|"Bebê"
//   internacional() ; dataDaViagem() -> Date do último voo (ou hoje)
//   preencher(viajante, numero, passageiro, { internacional, confirmar, registro }) -> { falhas, confirmou }
//   confirmar(viajante, registro) -> true/false (clica em "Concluir e continuar" só desse viajante)
//   naBusca() ; ajustarQuantidade({ Adulto, Criança, Bebê }) -> lista do que não deu para ajustar
(() => {
  const { digitos, telefone, nomeParaSmiles } = globalThis.PP_LEITOR;
  const { data, vencido, numeroPassaporte, documento } = globalThis.PP_REGRAS;
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const ID = (id) => `[id="${id}"]`;
  const norm = (x) => (x || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

  const viajantes = () => [...document.querySelectorAll(ID("text-input-personalData.firstName"))].map((campo) => {
    let c = campo;
    while (c && !/^\s*Informar viajante\s*\d/i.test(c.innerText || "")) c = c.parentElement;
    return c;
  }).filter(Boolean);

  // "Pessoa adulta a partir de 12 anos" / "Criança…" / "Bebê até 23 meses": o tipo do lugar.
  const tipoDoViajante = (c) => {
    const tipo = (c.querySelector(".passenger-description")?.innerText || (c.innerText || "").slice(0, 150));
    return /beb/i.test(tipo) ? "Bebê" : /crian/i.test(tipo) ? "Criança" : "Adulto";
  };

  // A Smiles manda considerar a idade "ao fim da viagem": a data do último voo do resumo ("Ter, 16/02/27").
  // Sem resumo na página, vale hoje.
  function dataDaViagem() {
    const datas = [...document.querySelectorAll(".flight-date")].map((e) => (e.innerText.match(/\d{1,2}\/\d{1,2}\/\d{2,4}/) || [])[0]).map(data).filter(Boolean);
    return datas.length ? new Date(Math.max(...datas)) : new Date();
  }

  // Tela internacional: não tem "Tipo de documento"; tem Passaporte, Vencimento e País emissor.
  const internacional = () => !document.querySelector(ID("dropdown-input-personalData.documentTypeBpeta")) &&
    !!document.querySelector(`${ID("date-input-personalData.passportExpirationDate")}, ${ID("dropdown-input-personalData.passportIssuingCountry")}, ${ID("text-input-personalData.passportNumber")}`);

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

  // Erros que o site mostra embaixo de cada campo (".input-error") ou em alerta. A caixinha do WhatsApp tem a classe
  // "without-error" e por isso era contada como erro antes.
  const errosDoSite = (cartao) => [...cartao.querySelectorAll(".input-error, [role=alert]")]
    .map((e) => e.innerText.replace(/error_outline/g, "").replace(/\s+/g, " ").trim())
    .filter((t) => t && !/viajantes favoritos|notificações pelo WhatsApp/i.test(t));

  // Confirmar ("Concluir e continuar") faz a Smiles renumerar os cartões que faltam: por isso o cartão vem como
  // elemento guardado ANTES de qualquer confirmação, nunca procurado de novo pelo número.
  async function confirmar(cartao, registro = globalThis.PP_REGISTRO.nenhum) {
    const concluir = [...cartao.querySelectorAll("button")].find((b) => /^\s*Concluir e continuar\s*$/i.test(b.innerText));
    if (!concluir || concluir.disabled) {
      registro.anotar(`    Concluir e continuar: ${concluir ? "botão desabilitado" : "botão não achado"}`);
      return false;
    }
    concluir.click();
    await esperar(600);
    registro.anotar("    Concluir e continuar: CLICADO");
    return true;
  }

  async function preencher(cartao, n, p, { internacional: intl = internacional(), confirmar: confirmarNoFim = true, registro = globalThis.PP_REGISTRO.nenhum } = {}) {
    const anotar = registro.anotar;
    if (!cartao) throw new Error(`Não achei o cartão "Informar viajante ${n}" nesta página.`);
    anotar(`  viajante ${n} (${tipoDoViajante(cartao)}): cartão ${aberto(cartao) ? "aberto" : "fechado"}`);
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
    const { nome, ultimo, ajuste } = nomeParaSmiles(p);
    if (ajuste) anotar(`    NOME AJUSTADO: ${ajuste.split(" ").length} palavra(s) do Nome passaram para o Último sobrenome (limite de 24 letras)`);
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
      if (vencido(p.passaporte_validade, dataDaViagem())) falhas.push("Passaporte VENCIDO na data da viagem");
      if (!p.passaporte_pais) { falhas.push("País emissor (sem dado)"); anotar("    País emissor: sem dado"); }
      else await lista("dropdown-input-personalData.passportIssuingCountry", p.passaporte_pais, "País emissor");
    } else {
      const [tipo, numero] = documento(p, intl);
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
    const confirmou = confirmarNoFim && !falhas.length && await confirmar(cartao, registro);
    if (falhas.length) anotar("    Concluir e continuar: não clicado (há falhas)");
    cartao.scrollIntoView({ behavior: "smooth", block: "start" });
    return { falhas, confirmou };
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

  globalThis.PP_SMILES = { viajantes, tipoDoViajante, dataDaViagem, internacional, aberto, preencher, confirmar,
    naBusca, linhaDoTipo, ajustarQuantidade };
})();
