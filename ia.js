// Leitura do texto difícil por uma IA, com a chave DE QUEM USA (Gemini, Claude ou ChatGPT). Só é chamada quando a
// pessoa clica em "Ler com IA". Usado pelo background.js (importScripts), pelas opções e pelos testes.
(() => {
  const PROMPT = `Você extrai dados de passageiros de um texto solto (mensagem de cliente) para preencher uma passagem aérea.
Pode haver vários passageiros misturados.

Responda SOMENTE com este JSON:
{"passageiros": [{"nome": "", "sobrenome": "", "nascimento": "DD/MM/AAAA", "sexo": "Masculino|Feminino", "sexo_origem": "texto|nome|",
  "nacionalidade": "", "cpf": "", "passaporte": "", "passaporte_validade": "DD/MM/AAAA", "passaporte_pais": "",
  "email": "", "telefone": "", "sobrenome_informado": false}]}

Regras:
- Um item por pessoa. Nome completo corrido: nome = primeiro nome, sobrenome = o resto, sobrenome_informado = false.
  Com "Nome:" e "Sobrenome:" separados, use como está e sobrenome_informado = true.
- Datas sempre DD/MM/AAAA (ano com 4 números). Ano com 2 números: 00-30 = 20xx, senão 19xx.
- CPF: só os 11 números. Passaporte: letras e números como vieram. Não confunda CPF, passaporte e telefone.
- passaporte_validade é a validade/vencimento do passaporte, nunca o nascimento.
- sexo: se o texto disser, sexo_origem "texto"; senão deduza pelo primeiro nome SÓ se for claramente de homem ou de
  mulher (sexo_origem "nome"); nome que serve para os dois: "".
- nacionalidade em português ("Brasileira", "Venezuelana"...). passaporte_pais: país que emitiu, em português ("Brasil").
- E-mail ou telefone que aparecem uma vez só, soltos, valem para todos.
- Nunca invente: o que não aparecer fica "".`;

  const PROVEDORES = {
    gemini: {
      nome: "Gemini (Google)", origem: "https://generativelanguage.googleapis.com/*", modelos: ["gemini-3.8-flash", "gemini-2.5-flash", "gemini-flash-latest"], chave: "https://aistudio.google.com/apikey",
      aviso: "No plano grátis, o Google pode usar o texto enviado para melhorar os produtos dele.",
      pedido: (chave, modelo, texto) => [`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
        method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": chave },
        body: JSON.stringify({ contents: [{ parts: [{ text: texto }] }], generationConfig: { temperature: 0, responseMimeType: "application/json" } }) }],
      resposta: (j) => (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join(""),
      teste: (chave) => ["https://generativelanguage.googleapis.com/v1beta/models", { headers: { "x-goog-api-key": chave } }],
    },
    claude: {
      nome: "Claude (Anthropic)", origem: "https://api.anthropic.com/*", modelos: ["claude-haiku-5-5"], chave: "https://console.anthropic.com/settings/keys",
      aviso: "Pago por uso (sem plano grátis).",
      pedido: (chave, modelo, texto) => ["https://api.anthropic.com/v1/messages", {
        method: "POST", headers: { "Content-Type": "application/json", "x-api-key": chave, "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true" },
        body: JSON.stringify({ model: modelo, max_tokens: 4000, temperature: 0, messages: [{ role: "user", content: texto }] }) }],
      resposta: (j) => (j.content || []).map((p) => p.text || "").join(""),
      teste: (chave) => ["https://api.anthropic.com/v1/models", { headers: { "x-api-key": chave, "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true" } }],
    },
    openai: {
      nome: "ChatGPT (OpenAI)", origem: "https://api.openai.com/*", modelos: ["gpt-5-mini", "gpt-4.1-mini"], chave: "https://platform.openai.com/api-keys",
      aviso: "A API é paga à parte da assinatura do ChatGPT.",
      pedido: (chave, modelo, texto) => ["https://api.openai.com/v1/chat/completions", {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${chave}` },
        body: JSON.stringify({ model: modelo, response_format: { type: "json_object" }, messages: [{ role: "user", content: texto }] }) }],
      resposta: (j) => j.choices?.[0]?.message?.content || "",
      teste: (chave) => ["https://api.openai.com/v1/models", { headers: { Authorization: `Bearer ${chave}` } }],
    },
  };

  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

  // config: { ia, chave, modelo? }. Devolve { passageiros } ou lança Error com mensagem para a pessoa.
  async function lerComIA(texto, config, buscar = fetch) {
    const prov = PROVEDORES[config.ia];
    if (!prov) throw new Error("Escolha a IA nas opções da extensão.");
    if (!config.chave) throw new Error(`Falta a sua chave do ${prov.nome}: abra as opções da extensão e cole a chave.`);
    const conteudo = `${PROMPT}\n\nTexto recebido:\n<<<\n${texto.trim()}\n>>>`;
    const modelos = config.modelo ? [config.modelo] : prov.modelos;
    // 500/502/503/504/529 = IA sobrecarregada: tenta de novo (1,5 s e 3 s) e depois o modelo reserva.
    // 404, ou 400 falando do modelo = modelo que não existe mais: passa para o próximo da lista.
    let r, corpo = "";
    for (const modelo of modelos) {
      for (const pausa of [0, 1500, 3000]) {
        await esperar(pausa);
        r = await buscar(...prov.pedido(config.chave, modelo, conteudo)).catch(() => null);
        if (!r) throw new Error(`Não consegui falar com o ${prov.nome}. Sem internet, ou falta a permissão: abra as opções da extensão e salve a chave de novo.`);
        if (r.status < 500) break;
      }
      if (r.status >= 500) continue;
      if (r.ok) break;
      corpo = await (r.text ? r.text() : Promise.resolve("")).catch(() => "");
      if (r.status === 404 || (r.status === 400 && /model/i.test(corpo) && !/key/i.test(corpo))) continue;
      break;
    }
    // Motivo que a empresa da IA devolveu (sem a chave nem o texto), para a mensagem e o registro.
    const motivo = (() => { try { const j = JSON.parse(corpo); return String(j.error?.message || j.message || ""); } catch { return corpo; } })().slice(0, 160);
    if (r.status >= 500) throw new Error(`A IA está sobrecarregada agora (erro ${r.status}). Espere um minuto e tente de novo.`);
    if (r.status === 429) throw new Error("Acabou a cota da sua chave por agora. Espere um pouco ou preencha à mão.");
    if (r.status === 401 || r.status === 403 || (r.status === 400 && /api.?key|key not valid|invalid.*key|authenticat/i.test(corpo)))
      throw new Error(`A chave do ${prov.nome} não foi aceita. Confira nas opções da extensão.`);
    if (!r.ok) throw new Error(`Erro da IA (${r.status})${motivo ? `: ${motivo}` : ""}.`);
    const bruto = prov.resposta(await r.json());
    const json = bruto.match(/\{[\s\S]*\}/);
    if (!json) throw new Error("A IA não devolveu os dados no formato esperado. Tente de novo.");
    return JSON.parse(json[0]);
  }

  async function testarChave(ia, chave, buscar = fetch) {
    const r = await buscar(...PROVEDORES[ia].teste(chave)).catch(() => null);
    return r ? (r.ok ? "ok" : "recusada") : "sem internet";
  }

  globalThis.PP_IA = { PROVEDORES, lerComIA, testarChave };
})();
