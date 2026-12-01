// Regras de negócio da emissão (sem página e sem rede): idade e tipo do lugar, documento, país emissor, gênero, o que
// impede preencher um passageiro e a escolha dos lugares. Usado pelo painel.js e pela smiles.js; testado direto em
// testes/regras.test.js. Depende de leitor.js (PP_LEITOR) e paises.js (PP_PAISES).
(() => {
  const { digitos, paisDaNacionalidade } = globalThis.PP_LEITOR;
  const norm = (x) => (x || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

  // "16/02/27" ou "16/02/2027" -> Date. Ano com 2 números só serve para as datas da Smiles (resumo do voo).
  const data = (s) => { const [d, m, a] = (s || "").split("/").map(Number); return a ? new Date(a < 100 ? 2000 + a : a, m - 1, d) : null; };

  // Adulto, Criança ou Bebê pela idade na data de referência (a Smiles manda contar no FIM da viagem).
  // Data no futuro não é idade: devolve "" e quem chama recusa.
  function tipoPelaIdade(nascimento, ref) {
    const n = data(nascimento);
    if (!n || n > ref) return "";
    const meses = (ref.getFullYear() - n.getFullYear()) * 12 + ref.getMonth() - n.getMonth() - (ref.getDate() < n.getDate() ? 1 : 0);
    return meses < 24 ? "Bebê" : meses < 144 ? "Criança" : "Adulto";
  }
  const nascimentoValido = (s, hoje = new Date()) => /^\d{2}\/\d{2}\/\d{4}$/.test(s || "") && !!tipoPelaIdade(s, hoje);
  const vencido = (validade, ref) => { const v = data(validade); return v ? v < ref : false; };

  // Documento pelo que veio: CPF -> "Outro Documento Oficial" com o CPF; passaporte -> "Passaporte".
  // Internacional: sempre passaporte (obrigatório). Nacional com os dois: CPF.
  const numeroPassaporte = (p) => (p.passaporte || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  function documento(p, internacional) {
    const cpf = digitos(p.cpf);
    if (!internacional && cpf.length === 11) return ["Outro Documento Oficial", cpf];
    return ["Passaporte", numeroPassaporte(p)];
  }

  // Gênero que vier como "M"/"F" (ou "masc."/"fem.") vira o nome da lista da Smiles.
  const generoSmiles = (s) => /^\s*m/i.test(s || "") ? "Masculino" : /^\s*f/i.test(s || "") ? "Feminino" : "";

  // País emissor: sempre um nome da lista da Smiles (paises.js). Veio escrito ("País: Brasil"): o da lista que bate.
  // Não veio: pela nacionalidade; sem nacionalidade, Brasil (a maioria), com aviso amarelo. Nacionalidade que não
  // conhecemos: fica em branco para escolher na lista.
  const PAISES = globalThis.PP_PAISES || [];
  // Igual; ou o começo ("Estados Unidos (…)"); ou um único país da lista que contém o nome ("Reino Unido" ->
  // "Grã-Bretanha (Reino Unido, UK)"). Mais de um parecido: "" (a pessoa escolhe).
  function paisDaLista(nome) {
    const n = norm(nome);
    if (!n) return "";
    const parecidos = PAISES.filter((x) => norm(x).includes(n));
    return PAISES.find((x) => norm(x) === n) || PAISES.find((x) => norm(x).startsWith(n + " (")) || (parecidos.length === 1 ? parecidos[0] : "");
  }
  function completarPais(p) {
    if (!p.passaporte) return;
    if (p.passaporte_pais) { p.passaporte_pais = paisDaLista(p.passaporte_pais); return; }
    const nac = (p.nacionalidade || "").trim();
    p.passaporte_pais = nac ? paisDaLista(paisDaNacionalidade(nac)) : "Brasil";
    // De onde veio: "nacionalidade" (o texto disse, ex.: "Brasileiro": sem alerta) ou "padrao" (não veio nada:
    // Brasil no chute, com alerta amarelo para conferir).
    p.pais_origem = !p.passaporte_pais ? "" : nac ? "nacionalidade" : "padrao";
    p.pais_deduzido = p.pais_origem === "padrao";
  }

  // Lista lida (do navegador ou da IA) pronta para conferir: tudo texto, e-mail/celular único vale para todos,
  // gênero no nome da Smiles e país emissor completado. Muda a lista no lugar e devolve ela.
  function prepararLista(lista) {
    lista.forEach((p) => { for (const k of Object.keys(p)) if (typeof p[k] === "number") p[k] = String(p[k]); });
    for (const k of ["email", "telefone"]) {
      const valores = [...new Set(lista.map((p) => (p[k] || "").trim()).filter(Boolean))];
      if (valores.length === 1) lista.forEach((p) => { if (!(p[k] || "").trim()) p[k] = valores[0]; });
    }
    lista.forEach((p) => { p.sexo = generoSmiles(p.sexo); completarPais(p); });
    return lista;
  }

  // Um lugar por passageiro: o primeiro viajante LIVRE do tipo dele, na ordem do texto. Sem lugar do tipo, o primeiro
  // livre (aí o preenchimento recusa e avisa que o tipo não bate). tipos = tipo de cada viajante da página. Lugares de 1.
  function sugerirLugares(lista, tipos, ref) {
    const usados = new Set();
    return lista.map((p, i) => {
      const tipo = tipoPelaIdade(p.nascimento, ref) || "Adulto";
      let k = tipos.findIndex((t, j) => !usados.has(j) && t === tipo);
      if (k < 0) k = tipos.findIndex((t, j) => !usados.has(j));
      if (k < 0) return Math.min(i + 1, Math.max(tipos.length, 1));
      usados.add(k);
      return k + 1;
    });
  }
  // Na busca ainda não sabemos a data do voo: conta pela data de hoje (o painel avisa).
  const contarTipos = (lista, ref) => lista.reduce((n, p) => { n[tipoPelaIdade(p.nascimento, ref) || "Adulto"]++; return n; }, { Adulto: 0, Criança: 0, Bebê: 0 });

  // O que impede preencher ESTE passageiro neste viajante ("" = pode). ctx: { internacional, numero, tipoDoViajante, ref }.
  function recusa(dados, { internacional, numero, tipoDoViajante, ref }) {
    if (!nascimentoValido(dados.nascimento)) return "Data de nascimento inválida: use DD/MM/AAAA, com o ano de 4 números e no passado.";
    if (internacional && !dados.passaporte) return "Voo internacional exige passaporte. Esta pessoa está sem número de passaporte.";
    if (!internacional && digitos(dados.cpf).length !== 11 && !dados.passaporte) return "Sem documento: mande o CPF (nacional) ou o passaporte.";
    const tipo = tipoPelaIdade(dados.nascimento, ref);
    if (tipoDoViajante && tipo && tipo !== tipoDoViajante) {
      return `Pela data de nascimento esta pessoa é ${tipo}, mas o viajante ${numero} é lugar de ${tipoDoViajante}. Escolha outro viajante.`;
    }
    return "";
  }

  // Antes do "Preencher todos": cada passageiro num viajante diferente, e viajantes suficientes ("" = pode).
  function problemaDosLugares(escolhidos, totalDeViajantes) {
    if (escolhidos.length > totalDeViajantes) {
      return `São ${escolhidos.length} passageiros e a página tem ${totalDeViajantes} viajante(s). Confira a quantidade na busca da Smiles.`;
    }
    const repetido = escolhidos.find((v, i) => escolhidos.indexOf(v) !== i);
    return repetido ? `Dois passageiros estão no mesmo viajante (${repetido}). Escolha um viajante diferente para cada um.` : "";
  }

  globalThis.PP_REGRAS = { data, tipoPelaIdade, nascimentoValido, vencido, numeroPassaporte, documento, generoSmiles,
    paisDaLista, completarPais, prepararLista, sugerirLugares, contarTipos, recusa, problemaDosLugares, PAISES };
})();
