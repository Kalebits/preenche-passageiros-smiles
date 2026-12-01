// Leitor de texto dos passageiros (sem DOM e sem rede): usado pelo painel.js e pelos testes (testes/leitor.test.js).
(() => {
  // ---------- regras dos dados ----------
  const semAcento = (s) => (s || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toUpperCase().trim();
  const digitos = (s) => (s || "").replace(/\D/g, "");
  // CPF de verdade (dígitos verificadores): um celular de 11 dígitos quase nunca passa.
  function cpfValido(d) {
    if (!/^\d{11}$/.test(d) || /^(\d)\1+$/.test(d)) return false;
    for (const t of [9, 10]) {
      let soma = 0;
      for (let i = 0; i < t; i++) soma += d[i] * (t + 1 - i);
      if ((soma * 10) % 11 % 10 !== Number(d[t])) return false;
    }
    return true;
  }
  // 11 dígitos: CPF só se for válido.
  const ehCpf = (d) => d.length === 11 && cpfValido(d);
  function telefone(s) {
    let d = digitos(s);
    if (d.length >= 12 && d.startsWith("55")) d = d.slice(2);
    return d;
  }
  // A Smiles recusa til, apóstrofo, trema e cedilha ("Por favor, informe um nome válido"): só letras A-Z e espaço.
  // "D'Ávila" -> "DAVILA"; "Souza-Lima" -> "SOUZA LIMA".
  const nomeSmiles = (s) => semAcento(s).replace(/['’`´^~¨]/g, "").replace(/[^A-Z ]+/g, " ").replace(/\s+/g, " ").trim();
  // Smiles: "Nome" = nomes + nomes do meio; "Último sobrenome" = só a última palavra do sobrenome.
  function dividirNome(p) {
    // Nome e sobrenome informados separados ("Nome: Joao Exemplo" / "Sobrenome: Teste Ficticio", ou editado no
    // cartão): vão como vieram. Nome corrido: só a última palavra é o "Último sobrenome".
    if (p.sobrenome_informado && p.nome && p.sobrenome) return { nome: nomeSmiles(p.nome), ultimo: nomeSmiles(p.sobrenome) };
    const partes = `${p.nome} ${p.sobrenome}`.trim().split(/\s+/);
    let ultimo = partes.length > 1 ? partes.pop().replace(/\.$/, "") : "";
    // "Junior", "Filho", "Neto"...: não são sobrenome sozinhos; vão junto do anterior ("SILVA JUNIOR").
    if (partes.length > 1 && /^(junior|jr|filho|neto|sobrinho)$/i.test(semAcento(ultimo))) ultimo = `${partes.pop()} ${ultimo}`;
    return { nome: nomeSmiles(partes.join(" ")), ultimo: nomeSmiles(ultimo) };
  }

  // Limite da Smiles: 24 letras no "Nome" e no "Último sobrenome". Mesma regra do Central MP (LATAM): quando um campo
  // não cabe, palavras passam para o outro até caber ("DA/DE/DO/DAS/DOS/E" vão junto da palavra seguinte), sem o
  // outro passar do limite e sempre sobrando uma palavra no Nome. Sem jeito de caber: fica como veio (a extensão pede
  // para abreviar). Devolve { nome, ultimo, ajuste } — ajuste = o que passou ("" = nada), para o aviso.
  // Nome e sobrenome informados SEPARADOS ("Nome:" / "Sobrenome:", ou editados no cartão) nunca mudam de campo: vão
  // exatamente como vieram (voo internacional: tem que bater com o passaporte). Regra do Kaleb, 01/12/2026.
  const LIMITE_NOME = 24, PARTICULAS = /^(DA|DE|DO|DAS|DOS|E)$/;
  function nomeParaSmiles(p) {
    const { nome, ultimo } = dividirNome(p);
    if (nome.length <= LIMITE_NOME || (p.sobrenome_informado && p.nome && p.sobrenome)) return { nome, ultimo, ajuste: "" };
    let palavras = nome.split(" "), fim = ultimo.split(" ").filter(Boolean), passou = [];
    while (palavras.join(" ").length > LIMITE_NOME) {
      let tira = 1;
      while (tira < palavras.length - 1 && PARTICULAS.test(palavras[palavras.length - tira - 1])) tira++;
      if (palavras.length - tira < 1) break;
      const movidas = palavras.slice(-tira);
      if ([...movidas, ...fim].join(" ").length > LIMITE_NOME) break;
      palavras = palavras.slice(0, -tira); fim = [...movidas, ...fim]; passou = [...movidas, ...passou];
    }
    if (palavras.join(" ").length > LIMITE_NOME) return { nome, ultimo, ajuste: "" };
    return { nome: palavras.join(" "), ultimo: fim.join(" "), ajuste: passou.join(" ") };
  }
  
  // ---------- leitura local (sem Gemini) de texto simples ----------
  // Um passageiro por bloco (linha em branco separa) ou por linha; partes separadas por vírgula, ";" ou quebra de
  // linha: nome, CPF (11 números), nascimento (DD/MM/AAAA), passaporte, e-mail, telefone. Se faltar nome, documento
  // ou nascimento em algum passageiro, devolve null e a leitura vai para o Gemini.
  function sexoPeloNome(nome) {
    const primeiro = (nome || "").split(/\s+/)[0].normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    return globalThis.NOMES_MASCULINOS?.has(primeiro) ? "Masculino" : globalThis.NOMES_FEMININOS?.has(primeiro) ? "Feminino" : "";
  }
  // Separa data e CPF de dentro de um pedaço ("Nome: 12/03/1985", "CPF 529.982.247-25"): cada valor vira um pedaço
  // próprio e o rótulo que estava junto ("CPF", "Nascimento") some. Pedaço sem valor (um nome) fica como está.
  function pedacos(parte) {
    const achados = [];
    let resto = parte
      // "válido até 10/10/2030", "validade: ...", "vencimento ...": validade do passaporte, NUNCA o nascimento.
      .replace(/(?:v[aá]lid[oa]s?|validade|\bval\b\.?|vencimento|vence|venc\.?|expira\w*)\s*(?:at[eé]|em)?\s*[:=-]?\s*(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})/gi,
        (m, d) => { achados.push("VALIDADE:" + d); return " "; })
      // Número com rótulo: o rótulo manda ("Tel 529..." é telefone mesmo que passe no dígito do CPF).
      .replace(/\b(?:tel(?:efone)?|cel(?:ular)?|fone|whats(?:app)?|contato)\.?\s*[:=-]?\s*(\+?[\d\s().-]{9,20}\d)/gi,
        (m, n) => { achados.push("TELEFONE:" + n.replace(/\D/g, "")); return " "; })
      .replace(/\bcpf\.?\s*(?:n[ºo°.]*)?\s*[:=-]?\s*(\d{3}[.\s]?\d{3}[.\s]?\d{3}[-\s]?\d{2})(?!\d)/gi,
        (m, n) => { achados.push("CPF:" + n.replace(/\D/g, "")); return " "; })
      // "Passaporte AB123456", "Passaporte nº CD654321": o número depois da palavra.
      .replace(/(?:passaporte|passport)\.?\s*(?:n[ºo°.]*)?\s*[:=-]?\s*([A-Za-z]{1,3}\s?\d{5,9})(?![\dA-Za-z])/gi,
        (m, n) => { achados.push("PASSAPORTE:" + n.replace(/\s/g, "").toUpperCase()); return " "; })
      .replace(/(?<!\d)\d{1,2}[/.-]\d{1,2}[/.-]\d{4}(?!\d)/g, (m) => { achados.push(m); return " "; })
      // 000.000.000-00: o formato já diz que é CPF (mesmo que não confira); 11 números soltos decidem depois.
      .replace(/(?<!\d)\d{3}[.\s]?\d{3}[.\s]?\d{3}[-\s]?\d{2}(?!\d)/g, (m) => { achados.push((/^\d{3}\.\d{3}\.\d{3}-\d{2}$/.test(m) ? "CPF:" : "") + m.replace(/\D/g, "")); return " "; });
    if (achados.length) resto = resto.replace(/\b(data de nascimento|nascimento|nasc|cpf|documento|doc)\b\.?\s*[:=-]?/gi, " ");
    resto = resto.replace(/\s*[:=-]\s*$/, "").replace(/\s+/g, " ").trim();
    return [...(resto ? [resto] : []), ...achados];
  }
  
  // Nacionalidade (gentílico) -> país emissor, com o nome igual ao da lista da Smiles.
  const NACIONALIDADES = { brasileir: "Brasil", american: "Estados Unidos", argentin: "Argentina", venezuelan: "Venezuela",
    portugues: "Portugal", colombian: "Colômbia", paraguai: "Paraguai", uruguai: "Uruguai", chilen: "Chile", peruan: "Peru",
    bolivian: "Bolívia", italian: "Itália", espanhol: "Espanha", frances: "França", alem: "Alemanha", cuban: "Cuba",
    haitian: "Haiti", mexican: "México", equatorian: "Equador", ingles: "Grã-Bretanha (Reino Unido, UK)",
    britanic: "Grã-Bretanha (Reino Unido, UK)", japones: "Japão", chines: "China", canadens: "Canadá", angolan: "Angola" };
  // "Brasileiro", "brasileira", "Nacionalidade: Venezuelana" -> "Brasil", "Venezuela". Nada conhecido: "".
  function paisDaNacionalidade(texto) {
    const w = semAcento(texto).toLowerCase().replace(/^nacionalidade\s*[:=-]?\s*/, "").trim();
    const raiz = Object.keys(NACIONALIDADES).find((r) => new RegExp(`^${r}(o|a|os|as|e|es|ao|sa)?$`).test(w));
    return raiz ? NACIONALIDADES[raiz] : "";
  }
  const ehNacionalidade = (texto) => !!paisDaNacionalidade(texto);

  // Forma do texto, para o registro de erro: cada letra vira "A"/"a" e cada número "9", menos os rótulos e as
  // nacionalidades ("Val.", "Nasc.", "CPF:", "Brasileiro"), que é o que importa para repetir o erro. Sem nome,
  // documento nem contato. "Ana Souza, 529.982.247-25" -> "Aaa Aaaaa, 999.999.999-99".
  const ROTULOS = new Set(("nome nomes sobrenome sobrenomes completo primeiro primeiros cpf rg cnh doc documento passaporte passport " +
    "n no val valido valida validade venc vence vencimento expira em ate nasc nascimento data de da do tel telefone cel celular fone " +
    "whats whatsapp contato email mail e nacionalidade pais emissor passageiro passageira passageiros pax adulto adulta adultos " +
    "crianca criancas bebe bebes junior jr filho neto sobrinho sexo genero masculino feminino m f").split(" "));
  const formaDoTexto = (texto) => (texto || "")
    .replace(/[A-Za-zÀ-ÿ]+/g, (w) => ROTULOS.has(semAcento(w).toLowerCase()) || ehNacionalidade(w) ? w
      : w.replace(/[A-ZÀ-Þ]/g, "A").replace(/[a-zß-ÿ]/g, "a"))
    .replace(/\d/g, "9");

  // Um bloco (sem linha em branco no meio) pode ter várias pessoas, uma embaixo da outra: uma linha que começa com
  // nome ("Bruno Lima", "Nome: Bruno Lima", "Bruno Lima, 111.444.777-35, ...") depois de uma pessoa que já tem nome e
  // algum número abre a próxima. "Sobrenome:", "Nacionalidade:" etc. não abrem.
  const ROTULO_NOME = /^\s*(?:primeiros?\s+)?nomes?(?:\s+completo)?\s*[:=-]/i;
  function separarPessoas(bloco) {
    const grupos = [];
    let atual = null;
    for (const linha of bloco.split("\n")) {
      const comeco = linha.split(/[,;]/)[0].trim();
      const ehNome = ROTULO_NOME.test(linha) || (!ehNacionalidade(comeco) && /[A-Za-zÀ-ÿ]{2}/.test(comeco) && /^[A-Za-zÀ-ÿ' .-]+$/.test(comeco));
      if (!atual || (ehNome && atual.temNome && atual.temNumero)) grupos.push(atual = { linhas: [], temNome: false, temNumero: false });
      atual.linhas.push(linha);
      atual.temNome ||= ehNome;
      atual.temNumero ||= /\d/.test(linha);
    }
    return grupos.map((g) => g.linhas.join("\n"));
  }

  // Antes de ler: tira numeração ("1)", "2.", "3 -") e cabeçalhos ("Passageiro 1", "Adulto 2:"), que viram linha em
  // branco e separam as pessoas; " - ", " – " e " | " entre os dados valem como vírgula ("Ana Souza - CPF - data").
  function limpar(texto) {
    return texto.split("\n").map((l) => l
      .replace(/^\s*(?:passageir[oa]s?|pax|viajantes?|adult[oa]s?|crian[cç]as?|beb[eê]s?)\s*(?:n[ºo°.]*\s*)?\d{0,2}\s*[:.)\-–]?\s*/i, (m, i, s) => /\d|:/.test(m) || !s.slice(m.length).trim() ? "" : m)
      .replace(/^\s*\d{1,2}\s*(?:[)ºª°]|[.\-–](?=\s))\s*/, "")
      // "20 11 2007": data com espaço no lugar da barra (ano com 4 números, 19xx ou 20xx).
      .replace(/(?<![\d./-])(\d{1,2})\s+(\d{1,2})\s+((?:19|20)\d{2})(?!\d)/g, "$1/$2/$3")
      .replace(/\s+[-–|]\s+/g, ", ")
      .trim()).join("\n");
  }

  // Lê o texto e diz o que faltou em cada passageiro (problemas vazio = deu para ler tudo aqui).
  function analisar(texto) {
    texto = limpar(texto || "");
    const linhas = texto.trim().split(/\n/).map((l) => l.trim());
    // Cada linha com nome + documento é um passageiro; senão os blocos separados por linha em branco são.
    const ehContato = (l) => /@/.test(l) || (/^\D*(\d\D*){10,13}$/.test(l) && !/[A-Za-zÀ-ÿ]{4}/.test(l.replace(/^\s*[A-Za-zÀ-ÿ-]+\s*[:=-]?/, "")) && !/\d{1,2}[/.-]\d{1,2}[/.-]\d{4}/.test(l));
    const pessoas = linhas.filter(Boolean).filter((l) => !ehContato(l));
    const porLinha = pessoas.length > 0 && pessoas.every((l) => /[A-Za-zÀ-ÿ]/.test(l) &&
      /\d{11}|\d{3}\.\d{3}\.\d{3}-\d{2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{4}|\b[A-Za-z]{1,3}\s?\d{5,9}\b/.test(l)); // nome + CPF, data ou passaporte
    const blocos = porLinha ? linhas.filter(Boolean) : texto.trim().split(/\n\s*\n/).flatMap(separarPessoas);
    const contato = {};
    const lista = blocos.map((bloco) => {
      const p = {};
      for (const parte of bloco.split(/[\n,;]+/).flatMap(pedacos).map((x) => x.replace(/^\s*sobrenomes?\s*[:=-]\s*(.+)$/i, "SOBRENOME:$1")
        .replace(/^\s*(?:primeiros?\s+)?nomes?(?:\s+completo)?\s*[:=-]\s*(.+)$/i, "NOME:$1")
        .replace(/^\s*(?:sexo|g[eê]nero)\s*[:=-]?\s*(.+)$/i, "SEXO:$1").replace(/^\s*nacionalidade\s*[:=-]\s*(.+)$/i, "NACIONALIDADE:$1").replace(/^\s*pa[ií]s(?:\s+emissor)?\s*[:=-]\s*(.+)$/i, "PAIS:$1"))
        .map((x) => /^(VALIDADE|PASSAPORTE|SOBRENOME|NOME|NACIONALIDADE|PAIS|TELEFONE|CPF|SEXO):/.test(x) ? x : x.replace(/^\s*[A-Za-zÀ-ÿ ]{2,20}\s*[:=-]\s*/, (m) => /cpf|nasc|tel|cel|fone|e-?mail|passaporte|nome/i.test(m) ? "" : m).trim()).filter(Boolean)) {
        if (parte.startsWith("VALIDADE:")) { p.passaporte_validade = ((x) => x.replace(/[.-]/g, "/").replace(/^(\d)\//, "0$1/").replace(/\/(\d)\//, "/0$1/"))(parte.slice(9)); continue; }
        if (parte.startsWith("TELEFONE:")) { p.telefone = parte.slice(9); continue; }
        if (parte.startsWith("CPF:")) { const d = parte.slice(4); if (!cpfValido(d)) p.cpf_duvidoso = true; else p.cpf ||= d; continue; }
        if (parte.startsWith("PASSAPORTE:")) { p.passaporte = parte.slice(11); continue; }
        if (parte.startsWith("SOBRENOME:")) { p.sobrenome = parte.slice(10).trim(); p.sobrenome_informado = true; continue; }
        if (parte.startsWith("NACIONALIDADE:")) { p.nacionalidade = parte.slice(14).trim(); continue; }
        // "Sexo: F", "Gênero: Masculino", "sexo masculino": vale mais que o palpite pelo nome.
        if (parte.startsWith("SEXO:")) { const v = parte.slice(5).trim(); p.sexo_texto = /^m/i.test(v) ? "Masculino" : /^f/i.test(v) ? "Feminino" : ""; continue; }
        if (parte.startsWith("PAIS:")) { p.passaporte_pais = parte.slice(5).trim(); continue; }
        if (parte.startsWith("NOME:") && !p.nome) { p.nome = parte.slice(5).trim(); p.nome_rotulado = true; continue; }
        const dig = parte.replace(/\D/g, "");
        // 11 números sem rótulo: CPF só se passar no dígito verificador; senão, com cara de celular (DDD + 9) é
        // telefone, e o resto é CPF com número trocado (vira problema para a pessoa corrigir, nunca vai para a Smiles).
        if (!/[A-Za-zÀ-ÿ]/.test(parte) && dig.length === 11 && !cpfValido(dig) && !/^[1-9]{2}9/.test(dig)) { p.cpf_duvidoso = true; continue; }
        if (/@/.test(parte)) p.email = parte.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/)?.[0] || "";
        else if (/^\d{1,2}[/.-]\d{1,2}[/.-]\d{4}$/.test(parte)) {
          const d = parte.replace(/[.-]/g, "/").replace(/^(\d)\//, "0$1/").replace(/\/(\d)\//, "/0$1/");
          // Data no futuro: ninguém nasceu depois de hoje; é a validade do passaporte.
          const [dia, mes, ano] = d.split("/").map(Number);
          if (new Date(ano, mes - 1, dia) > new Date()) p.passaporte_validade ||= d;
          else p.nascimento ||= d;
        }
        else if (!/[A-Za-zÀ-ÿ]/.test(parte) && ehCpf(dig) && !p.cpf) p.cpf = dig;
        else if (!/[A-Za-zÀ-ÿ]/.test(parte) && dig.length >= 10 && dig.length <= 13) p.telefone = dig;
        else if (/^[A-Za-z]{1,3}\d{5,8}$/.test(parte.replace(/\s/g, "")) && !/^\s*(RG|CNH|CI|SSP)/i.test(parte)) p.passaporte = parte.replace(/\s/g, "").toUpperCase();
        else if (ehNacionalidade(parte)) p.nacionalidade ||= parte.trim();
        else if (/[A-Za-zÀ-ÿ]{2}/.test(parte) && !p.nome) {
          const [nome, ...resto] = parte.split(/\s+/);
          Object.assign(p, { nome, sobrenome: resto.join(" ") });
        }
      }
      // Bloco sem nome = só contato (e-mail/telefone de todos); ali um número de 11 dígitos é celular, não CPF.
      if (!p.nome) { Object.assign(contato, { email: p.email || contato.email, telefone: p.telefone || p.cpf || contato.telefone }); return null; }
      return p;
    }).filter(Boolean);
    if (!lista.length) return { lista: [], problemas: ["Não achei nenhum passageiro no texto"] };
    const problemas = lista.flatMap((p, i) => {
      const quem = `Passageiro ${i + 1} (${semAcento(`${p.nome} ${p.sobrenome || ""}`)})`;
      return [
        !p.nascimento && `${quem}: falta a data de nascimento (DD/MM/AAAA, ano com 4 números)`,
        !(p.cpf || p.passaporte) && (p.cpf_duvidoso ? `${quem}: o CPF não confere (algum número trocado?)` : `${quem}: falta o documento (CPF ou passaporte)`),
      ].filter(Boolean);
    });
    const emails = [...new Set(lista.map((p) => p.email).filter(Boolean).concat(contato.email || []))];
    const fones = [...new Set(lista.map((p) => p.telefone).filter(Boolean).concat(contato.telefone || []))];
    return { problemas, lista: lista.map(({ cpf_duvidoso, ...p }) => {
      if (!p.sobrenome && p.nome_rotulado) {  // "Nome: Maria Silva Santos" sem "Sobrenome:": nome corrido
        const [nome, ...resto] = p.nome.split(/\s+/);
        Object.assign(p, { nome, sobrenome: resto.join(" ") });
      }
      const { sexo_texto, ...resto } = p;
      const sexo = sexo_texto || sexoPeloNome(p.nome);
      return { cpf: "", passaporte: "", passaporte_validade: "", passaporte_pais: "", ...resto, sexo, sexo_origem: sexo_texto ? "texto" : sexo ? "nome" : "",
        email: p.email || (emails.length === 1 ? emails[0] : ""), telefone: p.telefone || (fones.length === 1 ? fones[0] : "") };
    }) };
  }
  // Passageiros, ou null se faltou algo (aí o painel mostra problemasDoTexto; o Gemini só vai se a pessoa pedir).
  const lerTextoLocal = (texto) => { const r = analisar(texto); return r.problemas.length ? null : r.lista; };
  const problemasDoTexto = (texto) => analisar(texto).problemas;

  globalThis.PP_LEITOR = { semAcento, digitos, cpfValido, ehCpf, telefone, dividirNome, sexoPeloNome, lerTextoLocal, problemasDoTexto, paisDaNacionalidade, formaDoTexto, nomeParaSmiles };
})();
