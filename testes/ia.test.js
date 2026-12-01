// IA à escolha (ia.js) com fetch falso: confere o pedido de cada empresa e a leitura da resposta. Sem rede.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
vm.runInThisContext(fs.readFileSync(path.join(__dirname, "..", "ia.js"), "utf8"));
const { lerComIA, testarChave } = globalThis.PP_IA;

const JSON_PAX = JSON.stringify({ passageiros: [{ nome: "Ana", sobrenome: "Souza" }] });
const respostas = {
  gemini: { candidates: [{ content: { parts: [{ text: JSON_PAX }] } }] },
  claude: { content: [{ type: "text", text: "Aqui está:\n" + JSON_PAX }] },
  openai: { choices: [{ message: { content: JSON_PAX } }] },
};
const falso = (status, corpo, pedidos = []) => async (url, op) => { pedidos.push({ url, op }); return { status, ok: status < 300, json: async () => corpo }; };

for (const ia of ["gemini", "claude", "openai"]) {
  test(`${ia}: manda o texto com a chave da pessoa e lê os passageiros`, async () => {
    const pedidos = [];
    const r = await lerComIA("Ana Souza 12/03/85", { ia, chave: "chave-de-teste-123456789" }, falso(200, respostas[ia], pedidos));
    assert.deepEqual(r.passageiros[0], { nome: "Ana", sobrenome: "Souza" });
    assert.equal(pedidos.length, 1);
    const { url, op } = pedidos[0];
    assert.match(url, { gemini: /generativelanguage\.googleapis\.com/, claude: /api\.anthropic\.com\/v1\/messages/, openai: /api\.openai\.com\/v1\/chat/ }[ia]);
    assert.match(JSON.stringify(op.headers), /chave-de-teste-123456789/);
    assert.match(op.body, /Ana Souza 12\/03\/85/);
  });
}

test("sem chave, chave recusada e cota acabada: mensagens claras", async () => {
  await assert.rejects(lerComIA("x", { ia: "claude", chave: "" }), /Falta a sua chave do Claude/);
  await assert.rejects(lerComIA("x", { ia: "openai", chave: "k".repeat(30) }, falso(401, {})), /não foi aceita/);
  await assert.rejects(lerComIA("x", { ia: "gemini", chave: "k".repeat(30) }, falso(429, {})), /cota/);
  assert.equal(await testarChave("claude", "k".repeat(30), falso(200, {})), "ok");
  assert.equal(await testarChave("claude", "k".repeat(30), falso(401, {})), "recusada");
});

test("IA sobrecarregada (5xx): tenta de novo e passa para o modelo reserva; sem rede: mensagem clara", async () => { // espera de verdade as pausas (1,5 s + 3 s)
  const pedidos = [];
  let n = 0;
  const buscar = async (url, op) => { pedidos.push(url); n++; return n < 4 ? { status: 503, ok: false } : { status: 200, ok: true, json: async () => respostas.gemini }; };
  const prom = lerComIA("x", { ia: "gemini", chave: "k".repeat(30) }, buscar);
  const r = await prom;
  assert.equal(r.passageiros[0].nome, "Ana");
  assert.equal(pedidos.length, 4);
  assert.match(pedidos[3], /gemini-2\.5-flash/); // 3 tentativas no primeiro modelo, depois o reserva
  await assert.rejects(lerComIA("x", { ia: "claude", chave: "k".repeat(30) }, async () => { throw new TypeError("Failed to fetch"); }), /permissão/);
});

test("erro 400: chave inválida vira mensagem de chave; modelo que não existe passa para o próximo; outro 400 mostra o motivo", async () => {
  const resp = (status, corpo) => ({ status, ok: status < 300, json: async () => corpo, text: async () => JSON.stringify(corpo) });
  await assert.rejects(lerComIA("x", { ia: "gemini", chave: "k".repeat(30) }, async () => resp(400, { error: { message: "API key not valid. Please pass a valid API key." } })), /não foi aceita/);
  const urls = [];
  const r = await lerComIA("x", { ia: "gemini", chave: "k".repeat(30) }, async (url) => {
    urls.push(url);
    return urls.length === 1 ? resp(404, { error: { message: "models/gemini-3.8-flash is not found" } }) : resp(200, respostas.gemini);
  });
  assert.equal(r.passageiros[0].nome, "Ana");
  assert.equal(urls.length, 2);
  await assert.rejects(lerComIA("x", { ia: "claude", chave: "k".repeat(30) }, async () => resp(400, { error: { message: "max_tokens: too large" } })),
    /Erro da IA \(400\): max_tokens: too large/);
});
