// Servidor dos avisos (avisos/): conferência "sem dados pessoais" e assinatura para o OpenBot. Dados INVENTADOS.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");

const REGISTRO = [
  "12:00:00  Preenche Passageiros v0.4 | 01/12/2026 | Leitura no navegador não conseguiu ler tudo",
  "12:00:00  Página: /restrito/emissao-passagem/dados-viajantes | Navegador: Mozilla/5.0 (Windows NT 10.0) Chrome/154.0.0.0",
  "Forma do texto colado (letras = A/a, números = 9; só os rótulos ficam):",
  "  | Aaa Aaaaa", "  | AA999999", "  | Val. 99/99/9999", "  | aaa.aaaaa@aaaaaaa.aaa",
  "12:00:00    Passageiro 1: falta a data de nascimento (DD/MM/AAAA, ano com 4 números)"].join("\n");

test("aviso sempre passa: número ou e-mail que escapou da máscara é mascarado aqui, não recusado", async () => {
  const { limparAviso } = await import("../avisos/conferir.mjs");
  // caso real: telefone mascarado no fim de uma linha + hora na linha seguinte parecia um número longo
  const real = REGISTRO.replace("  | Val. 99/99/9999", "  | (99) 99999-9999\n12:40:18  Voo: nacional | passageiros lidos: 1");
  assert.equal(limparAviso({ registro: real }).erro, "");
  assert.equal(limparAviso({ registro: real }).registro, real);
  const vazou = limparAviso({ registro: REGISTRO + "\n  | 529.982.247-25\nana.souza@hotmail.com", comentario: "CPF dela é 52998224725, ana@x.com" });
  assert.equal(vazou.erro, "");
  assert.doesNotMatch(vazou.registro + vazou.comentario, /529|ana\.souza|hotmail|ana@x/);
  assert.match(vazou.registro, /999\.999\.999-99/);
  assert.match(limparAviso({ registro: "qualquer coisa" }).erro, /não parece um registro/);
  assert.equal(limparAviso({ registro: REGISTRO + "x".repeat(30000) }).registro.length <= 20000, true);
});

test("assinatura igual à que o OpenBot confere: HMAC-SHA256 de 'timestamp.id.corpo'", async () => {
  const { assinar } = await import("../avisos/conferir.mjs");
  const esperado = crypto.createHmac("sha256", "segredo-de-teste").update("1700000000.abc-1.{\"type\":\"erro-preenche\"}").digest("hex");
  assert.equal(await assinar("segredo-de-teste", "1700000000", "abc-1", "{\"type\":\"erro-preenche\"}"), `sha256=${esperado}`);
});

test("servidor: repassa ao OpenBot assinado; recusa sem passar adiante o que não confere", async () => {
  const { default: servidor } = await import("../avisos/worker.mjs");
  const enviados = [];
  globalThis.fetch = async (url, op) => { enviados.push({ url, op }); return new Response(null, { status: 202 }); };
  const env = { OPENBOT_URL: "https://signal.openbot.run/v1/webhooks/teste", OPENBOT_SECRET: "segredo-de-teste" };
  const pedir = (corpo, origem = "chrome-extension://abcdefghijklmnopabcdefghijklmnop") => servidor.fetch(new Request("https://avisos.exemplo/aviso", {
    method: "POST", headers: { "content-type": "application/json", origin: origem }, body: JSON.stringify(corpo) }), env);
  const ok = await pedir({ versao: "0.4", evento: "Leitura", registro: REGISTRO });
  assert.equal(ok.status, 202);
  assert.equal(enviados.length, 1);
  const { op } = enviados[0];
  const corpo = JSON.parse(op.body);
  assert.equal(corpo.type, "erro-preenche");
  assert.equal(corpo.data.registro, REGISTRO);
  const h = op.headers;
  const esperado = crypto.createHmac("sha256", "segredo-de-teste").update(`${h["x-openbot-timestamp"]}.${h["x-openbot-delivery-id"]}.${op.body}`).digest("hex");
  assert.equal(h["x-openbot-signature"], `sha256=${esperado}`);
  assert.equal((await pedir({ versao: "0.4", evento: "x", registro: REGISTRO + "\n52998224725" })).status, 202);
  assert.doesNotMatch(enviados[1].op.body, /52998224725/);
  assert.equal((await pedir({ versao: "0.4", evento: "x", registro: "não é registro" })).status, 400);
  assert.equal((await pedir({ versao: "0.4", evento: "x", registro: REGISTRO }, "https://site-qualquer.com")).status, 403);
  assert.equal(enviados.length, 2);
});

test("servidor sem a senha da rotina configurada: responde 503 com mensagem, não quebra", async () => {
  const { default: servidor } = await import("../avisos/worker.mjs");
  const r = await servidor.fetch(new Request("https://avisos.exemplo/aviso", { method: "POST",
    headers: { "content-type": "application/json", origin: "chrome-extension://abcdefghijklmnopabcdefghijklmnop" },
    body: JSON.stringify({ versao: "0.4", evento: "x", registro: REGISTRO }) }), { OPENBOT_URL: "https://x" });
  assert.equal(r.status, 503);
  assert.match((await r.json()).erro, /ainda não está configurado/);
});
