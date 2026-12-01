// Painel dentro do site da Smiles (só a tela): texto colado -> leitor.js (no navegador; IA só se a pessoa pedir) ->
// regras.js (conferência) -> cartões para conferir -> smiles.js (preenche a página) -> registro.js (diário sem dados).
// Com tudo certo, clica em "Concluir e continuar" DAQUELE viajante. NUNCA clica em "Ir para pagamento".
(() => {
  if (window.top !== window || document.getElementById("pp-raiz")) return;
  const { lerTextoLocal, problemasDoTexto, digitos } = globalThis.PP_LEITOR;
  const R = globalThis.PP_REGRAS, S = globalThis.PP_SMILES, G = globalThis.PP_GUARDADOS, REG = globalThis.PP_REGISTRO;
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

  // Registro em andamento (nenhum fora de uma ação). Cada ação começa um e fecha no fim. Ele fica SÓ no painel:
  // nada é baixado sozinho (arquivo só se a pessoa clicar em "baixar o registro").
  let registro = REG.nenhum;
  const comecarRegistro = (evento) => { registro = REG.novo(evento, $("textarea")?.value || ""); };
  const fecharRegistro = () => { const r = registro; registro = REG.nenhum; return { evento: r.evento, linhas: r.linhas() }; };
  // "Avisar o erro" (manda o registro desta ação, sem dados pessoais, e um comentário opcional) + "baixar o registro".
  function notaRegistro({ evento, linhas }) {
    const texto = linhas.join("\n");
    const caixa = document.createElement("div");
    caixa.className = "aviso-erro";
    caixa.append(aviso("nota", "Deu algo errado? Avise abaixo: vai o registro desta ação, sem dados pessoais."));
    const comentario = Object.assign(document.createElement("input"), { maxLength: 300,
      placeholder: "O que deu errado? (opcional; não escreva dados do cliente)" });
    comentario.style.cssText = "width:100%;margin-top:6px;padding:6px;border:1px solid #d4d4d8;border-radius:6px;font-size:12px";
    const botao = Object.assign(document.createElement("button"), { className: "acao leve", textContent: "Avisar o erro (manda este registro, sem dados pessoais)" });
    botao.onclick = async () => {
      botao.disabled = true;
      const r = await chrome.runtime.sendMessage({ tipo: "avisar", evento, registro: texto, comentario: comentario.value.trim() }).catch((e) => ({ erro: e.message }));
      botao.disabled = false;
      caixa.querySelector(".resultado-aviso")?.remove();
      const res = aviso(r?.ok ? "ok" : "erro", r?.ok ? "Aviso enviado. Obrigado!" : r?.erro || "Não deu para avisar agora.");
      res.classList.add("resultado-aviso");
      caixa.append(res);
    };
    // Arquivo só se a pessoa pedir (por exemplo, sem internet, para mandar à mão).
    const baixar = Object.assign(document.createElement("button"), { textContent: "baixar o registro (arquivo .txt)" });
    baixar.style.cssText = "margin-top:4px;border:0;background:none;color:#71717a;text-decoration:underline;font-size:11px;cursor:pointer";
    baixar.onclick = () => REG.baixar(linhas);
    caixa.append(comentario, botao, baixar);
    return caixa;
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
    .grade input, .grade select { width: 100%; min-width: 0; padding: 6px; border: 1px solid #d4d4d8; border-radius: 6px; font-size: 13px; color: #18181b; background: #fff; }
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
    $(".tipo-voo").textContent = S.internacional() ? "Voo internacional: passaporte obrigatório (número, vencimento e país)."
      : "Voo nacional: documento = CPF (ou passaporte, se não houver CPF).";
  };

  // Contato padrão da emissão (opções da extensão): vale para quem veio sem e-mail/telefone. Lido pelo service worker:
  // a página da Smiles não tem acesso ao armazenamento da extensão (onde também fica a chave da IA).
  const padrao = {};
  const lerPadrao = () => chrome.runtime.sendMessage({ tipo: "padrao" })
    .then((o) => Object.assign(padrao, { email: (o?.email || "").trim(), telefone: (o?.telefone || "").trim() })).catch(() => {});
  lerPadrao();
  // Texto colado (de cliente) nunca vira HTML.
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const aviso = (classe, texto) => { const d = document.createElement("div"); d.className = classe; d.textContent = texto; return d; };
  const CAMPOS = [["nome", "Nome(s)"], ["sobrenome", "Sobrenome(s)"], ["nascimento", "Nascimento"], ["sexo", "Sexo"],
    ["cpf", "CPF"], ["passaporte", "Passaporte"], ["passaporte_validade", "Vencimento passaporte"],
    ["passaporte_pais", "País emissor"], ["email", "E-mail"], ["telefone", "Telefone"]];

  function cartaoPax(p, i, lugar) {
    const caixa = document.createElement("div");
    caixa.className = "pax";
    caixa.dataset.sobrenomeInformado = p.sobrenome_informado ? "1" : "";
    // País emissor: pela nacionalidade escrita = só uma nota; nada escrito = Brasil no chute, com alerta amarelo.
    const pais = p.pais_origem === "padrao" ? `<div class="atencao">País emissor do passaporte não veio: usei ${esc(p.passaporte_pais)}. Confira.</div>`
      : p.pais_origem === "nacionalidade" ? `<div class="nota">País emissor pela nacionalidade (${esc(p.nacionalidade)}): ${esc(p.passaporte_pais)}.</div>`
      : p.passaporte && !p.passaporte_pais ? `<div class="erro">País emissor: não conheço a nacionalidade informada. Escolha o país na lista "País emissor".</div>` : "";
    const nasc = p.nascimento && !R.nascimentoValido(p.nascimento) ? `<div class="erro">Data de nascimento estranha (${esc(p.nascimento)}): use DD/MM/AAAA, ano com 4 números.</div>` : "";
    // Nome que não cabe nas 24 letras da Smiles: mostra o que vai passar para o Último sobrenome (regra do Central MP).
    const ajusteNome = globalThis.PP_LEITOR.nomeParaSmiles(p);
    const nomeAviso = ajusteNome.ajuste ? `<div class="atencao">Nome com mais de 24 letras: "${esc(ajusteNome.ajuste)}" vai para o Último sobrenome (Nome: ${esc(ajusteNome.nome)} · Último sobrenome: ${esc(ajusteNome.ultimo)}). Confira.</div>`
      : ajusteNome.nome.length > 24 || ajusteNome.ultimo.length > 24 ? `<div class="erro">Nome grande demais para a Smiles (24 letras por campo): abrevie os nomes do meio no cartão.</div>` : "";
    const genero = !p.sexo ? `<div class="erro">Gênero desconhecido: não deu para saber pelo nome. Escolha na lista "Sexo".</div>`
      : p.sexo_origem === "nome" ? `<div class="atencao">Gênero deduzido pelo nome (${esc(p.sexo)}): confira.</div>` : "";
    caixa.innerHTML = `<h3>Passageiro ${i + 1}</h3>${nomeAviso}${genero}${pais}${nasc}<div class="grade"></div>
      <div class="linha">Preencher no viajante <select class="lugar"></select><button class="acao" style="margin:0;flex:1">Preencher</button></div>
      <div class="res"></div>`;
    for (const [k, rotulo] of CAMPOS) {
      const l = document.createElement("label");
      // Gênero e país emissor: só as opções da lista da Smiles (nada escrito à mão que ela não aceite).
      const opcoesDaLista = k === "sexo" ? ["Feminino", "Masculino"] : k === "passaporte_pais" ? R.PAISES : null;
      const inp = document.createElement(opcoesDaLista ? "select" : "input");
      if (opcoesDaLista) inp.append(...["", ...opcoesDaLista].map((v) => new Option(v || "escolha…", v)));
      inp.value = p[k] || ""; inp.dataset.k = k;
      if (k === "sobrenome") inp.addEventListener("input", () => { caixa.dataset.sobrenomeInformado = "1"; });
      l.append(rotulo, inp);
      caixa.querySelector(".grade").append(l);
    }
    const sel = caixa.querySelector("select.lugar");
    const lista = S.viajantes();
    lista.forEach((c, k) => sel.append(new Option(`${k + 1} · ${S.tipoDoViajante(c)}`, k + 1)));
    if (!lista.length) sel.append(new Option("1", 1));
    sel.value = String(lugar || Math.min(i + 1, Math.max(lista.length, 1)));
    // Preenche (e, se pedido, confirma) este passageiro. cartoes: lista guardada no começo do "Preencher todos".
    caixa.executar = async ({ cartoes: guardados = S.viajantes(), confirmar = true } = {}) => {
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
      const recusa = (texto) => { registro.anotar(`  RECUSADO: ${texto}`); res.replaceChildren(aviso("erro", texto)); return { ok: false, problema: texto }; };
      registro.anotar(`Passageiro ${i + 1} -> viajante ${sel.value}; veio: ${["nome", "sobrenome", "nascimento", "cpf", "passaporte", "email", "telefone"]
        .map((k) => `${k} ${REG.tem(dados[k])}`).join(", ")}; passaporte_validade ${REG.tem(dados.passaporte_validade)}; ` +
        `país "${dados.passaporte_pais || ""}"; sexo "${dados.sexo || ""}"`);
      const cartao = guardados[Number(sel.value) - 1];
      const problema = R.recusa(dados, { internacional: S.internacional(), numero: sel.value,
        tipoDoViajante: cartao ? S.tipoDoViajante(cartao) : "", ref: S.dataDaViagem() });
      if (problema) return recusa(problema);
      try {
        const { falhas, confirmou } = await S.preencher(cartao, Number(sel.value), dados, { internacional: S.internacional(), confirmar, registro });
        if (falhas.length) return recusa(`Preenchi, mas NÃO confirmei. Confira: ${falhas.join(" · ")}`);
        res.replaceChildren(aviso("ok", !confirmar ? `Viajante ${sel.value} preenchido.`
          : confirmou ? `Viajante ${sel.value} preenchido e confirmado ("Concluir e continuar").`
            : `Viajante ${sel.value} preenchido, mas não achei o "Concluir e continuar": clique você.`));
        return { ok: true, cartao, confirmou };
      } catch (e) {
        registro.anotar(`  EXCEÇÃO: ${e.message} | ${(e.stack || "").split("\n").slice(1, 3).join(" ").trim()}`);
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

  // Na tela "Dados dos viajantes" o painel abre sozinho, uma vez por visita (a Smiles troca de tela sem recarregar a
  // página: um observador vê os cartões "Informar viajante" aparecerem). Se a pessoa fechar, não reabre.
  let abertoNaVisita = "";
  let agendado = null;
  function abrirNaTelaDeViajantes() {
    agendado = null;
    if (!S.viajantes().length) { abertoNaVisita = ""; return; }
    if (abertoNaVisita) return;
    abertoNaVisita = location.pathname;
    if (painel.hidden) $(".abrir").click();
  }
  new MutationObserver(() => { agendado ||= setTimeout(abrirNaTelaDeViajantes, 400); }).observe(document.body, { childList: true, subtree: true });
  abrirNaTelaDeViajantes();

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
      problemasDoTexto(texto).forEach((p) => registro.anotar(`  ${p.replace(/ \([^)]*\)/, "")}`)); // sem o nome da pessoa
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
      const guardou = await G.guardar(texto, lista);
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
    const g = await G.ler();
    if (!g || sombra.querySelector(".saida").childElementCount) return; // leu outra coisa enquanto isso
    $("textarea").value = g.texto;
    const hora = new Date(g.ate).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    mostrarPassageiros(g.lista, `Passageiros guardados (${g.lista.length}): apagam sozinhos às ${hora}, ao fechar o navegador ou quando todos forem confirmados.`);
  }

  function mostrarPassageiros(lista, nota) {
    const saida = $(".saida");
    R.prepararLista(lista);
    const origem = aviso("nota", nota);
    const apagar = document.createElement("button");
    apagar.className = "acao leve"; apagar.textContent = "Apagar passageiros";
    apagar.onclick = async () => { await G.apagar(); $("textarea").value = ""; saida.replaceChildren(aviso("ok", "Passageiros apagados deste navegador.")); };

    // Tela de busca (sem "Informar viajante"): só conta e ajusta a quantidade.
    if (!S.viajantes().length && S.naBusca()) {
      const n = R.contarTipos(lista, new Date());
      const ajustar = document.createElement("button");
      ajustar.className = "acao";
      ajustar.textContent = `Ajustar quantidade na busca: ${n.Adulto} adulto(s), ${n.Criança} criança(s), ${n.Bebê} bebê(s)`;
      const avisos = [];
      if (n.Bebê > n.Adulto) avisos.push(aviso("erro", "Mais bebês que adultos: cada bebê viaja no colo de um adulto."));
      avisos.push(aviso("atencao", "Idade contada hoje. A Smiles conta no fim da viagem: criança ou bebê que faz aniversário até a volta pode mudar de tipo. Na tela de viajantes eu confiro de novo."));
      ajustar.onclick = async () => {
        ajustar.disabled = true;
        const faltou = await S.ajustarQuantidade(n);
        ajustar.disabled = false;
        ajustar.after(faltou.length ? aviso("erro", `Não consegui ajustar: ${faltou.join(" · ")}. Ajuste você.`)
          : aviso("ok", "Quantidade ajustada. Escolha as datas e clique em Buscar; na tela de viajantes os passageiros já vão estar aqui."));
      };
      return saida.replaceChildren(origem, ajustar, ...avisos, apagar);
    }

    const todos = document.createElement("button");
    todos.className = "acao"; todos.textContent = `Preencher todos (${lista.length}) e confirmar no fim`;
    const lugares = R.sugerirLugares(lista, S.viajantes().map(S.tipoDoViajante), S.dataDaViagem());
    const caixas = lista.map((p, i) => cartaoPax(p, i, lugares[i]));
    const naPagina = S.viajantes().length;
    const conferencia = naPagina && naPagina !== lista.length
      ? [aviso("atencao", `A página tem ${naPagina} viajante(s) e a lista tem ${lista.length}. Confira se a busca foi feita com a quantidade certa.`)] : [];
    // Preenche todos, mesmo com erro em algum; no fim confirma os sem problema. "Ir para pagamento" é sempre você.
    todos.onclick = async () => {
      // Antes de tudo: cada passageiro num viajante diferente, e viajantes suficientes. Senão um sobrescreveria outro.
      const lista = S.viajantes();
      const problema = R.problemaDosLugares(caixas.map((c) => c.querySelector("select.lugar").value), lista.length);
      todos.parentElement.querySelector(".erro.antes")?.remove();
      if (problema) return todos.after(aviso("erro antes", `Não preenchi nada: ${problema}`));
      todos.disabled = true;
      comecarRegistro("Preencher todos");
      registro.anotar(`Voo: ${S.internacional() ? "internacional" : "nacional"} | passageiros lidos: ${caixas.length} | ` +
        `cartões na página: ${lista.length} (${lista.map((c, k) => `${k + 1}:${S.tipoDoViajante(c)}`).join(" ")})`);
      // 1) Preenche todos, sem confirmar e sem parar por erro (confirmar no meio renumeraria os cartões).
      const resultados = [];
      for (const c of caixas) {
        c.scrollIntoView({ block: "nearest" });
        resultados.push({ c, r: await c.executar({ cartoes: lista, confirmar: false }) });
        await esperar(300);
      }
      // 2) Confirma os que ficaram sem problema, do último para o primeiro: assim a renumeração da Smiles não
      //    mexe nos que ainda faltam.
      registro.anotar("Confirmando os viajantes sem problema, do último para o primeiro:");
      let confirmados = 0;
      for (const { c, r } of [...resultados].reverse()) {
        if (!r.ok) continue;
        if (await S.confirmar(r.cartao, registro)) {
          confirmados++;
          c.querySelector(".res").replaceChildren(aviso("ok", "Preenchido e confirmado (\"Concluir e continuar\")."));
        } else {
          c.querySelector(".res").replaceChildren(aviso("erro", "Preenchido, mas não consegui clicar em \"Concluir e continuar\": clique você."));
        }
      }
      const comProblema = resultados.filter(({ r }) => !r.ok).length;
      registro.anotar(`FIM: ${resultados.length} preenchido(s), ${confirmados} confirmado(s), ${comProblema} com problema. Parei antes do pagamento.`);
      if (!comProblema && confirmados === resultados.length) await G.apagar(); // terminou: os dados saem da memória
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
