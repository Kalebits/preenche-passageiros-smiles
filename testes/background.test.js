// Service worker (background.js) com um "chrome" falso: contato padrão, prazo dos guardados e acessos.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function carregar() {
  const ouvintes = {}, local = { email_padrao: "agencia@exemplo.com", telefone_padrao: "11987654321", chave_claude: "segredo" };
  const session = { pp_guardados: { texto: "x" } }, acessos = {}, alarmes = [];
  const ev = (nome) => ({ addListener: (f) => { ouvintes[nome] = f; } });
  const chrome = {
    runtime: { getManifest: () => ({ version: "teste" }), onMessage: ev("msg"), onStartup: ev("startup"), onInstalled: ev("instalou"), openOptionsPage() {} },
    action: { onClicked: ev("acao") }, alarms: { create: (n, o) => { if (n !== "ver-atualizacao") alarmes.push([n, o]); }, onAlarm: ev("alarme") },
    storage: {
      local: { get: async (ch) => Object.fromEntries([].concat(ch).map((k) => [k, local[k]])), setAccessLevel: (o) => { acessos.local = o.accessLevel; } },
      session: { remove: async (k) => { delete session[k]; }, setAccessLevel: (o) => { acessos.session = o.accessLevel; } },
    },
  };
  const ctx = vm.createContext({ chrome, setTimeout, fetch: async () => { throw new Error("sem rede no teste"); },
    importScripts: (...fs_) => fs_.forEach((f) => vm.runInContext(fs.readFileSync(path.join(__dirname, "..", f), "utf8"), ctx)) });
  ctx.globalThis = ctx;
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "background.js"), "utf8"), ctx);
  const pedir = (msg) => new Promise((ok) => { const r = ouvintes.msg(msg, {}, ok); if (r !== true && msg.tipo === "nada") ok(undefined); });
  return { ouvintes, session, acessos, alarmes, pedir, ctx };
}

test("a página da Smiles não lê o armazenamento permanente (chave); a memória da sessão, sim", () => {
  const { acessos } = carregar();
  assert.deepEqual(acessos, { session: "TRUSTED_AND_UNTRUSTED_CONTEXTS", local: "TRUSTED_CONTEXTS" });
});

test("contato padrão vem pelo service worker, sem a chave junto", async () => {
  const { pedir } = carregar();
  const r = await pedir({ tipo: "padrao" });
  assert.equal(JSON.stringify(r), JSON.stringify({ email: "agencia@exemplo.com", telefone: "11987654321" }));
});

test("prazo dos guardados: agenda um alarme e apaga quando ele toca", async () => {
  const { pedir, alarmes, ouvintes, session } = carregar();
  await pedir({ tipo: "apagarEm", quando: 12345 });
  assert.equal(JSON.stringify(alarmes), JSON.stringify([["apagar-passageiros", { when: 12345 }]]));
  ouvintes.alarme({ name: "apagar-passageiros" });
  await new Promise((r) => setImmediate(r));
  assert.equal(session.pp_guardados, undefined);
});

test("Avisar o erro: manda o registro para o servidor dos avisos; sem endereço configurado, diz para mandar o arquivo", async () => {
  const b = carregar();
  const semEndereco = await b.pedir({ tipo: "avisar", evento: "x", registro: "r", comentario: "" });
  assert.match(semEndereco.erro, /mande o arquivo/);
  const enviados = [];
  b.ctx.PP_CONFIG.avisosUrl = "https://avisos.exemplo";
  b.ctx.fetch = async (url, op) => { enviados.push({ url, op }); return { status: 202, ok: true, json: async () => ({ ok: true }) }; };
  const r = await b.pedir({ tipo: "avisar", evento: "Leitura", registro: "linhas do registro", comentario: "nome trocado" });
  assert.equal(r.ok, true);
  assert.equal(enviados[0].url, "https://avisos.exemplo/aviso");
  assert.deepEqual(JSON.parse(enviados[0].op.body), { versao: "teste", evento: "Leitura", registro: "linhas do registro", comentario: "nome trocado" });
});

// Atualização automática: o atualizador do Windows troca os arquivos da pasta; a extensão percebe pelo manifest.json
// do disco e se recarrega quando ninguém está usando a Smiles.
function comAtualizacao({ versaoNoDisco, ocioso, abasSmiles }) {
  const b = carregar();
  const chamadas = { reload: 0 };
  b.ctx.fetch = async () => ({ ok: true, json: async () => ({ version: versaoNoDisco }) });
  b.ctx.chrome.runtime.getURL = (p) => `chrome-extension://teste/${p}`;
  b.ctx.chrome.runtime.reload = () => { chamadas.reload++; };
  b.ctx.chrome.idle = { queryState: async () => (ocioso ? "idle" : "active") };
  b.ctx.chrome.tabs = { query: async () => Array.from({ length: abasSmiles }, () => ({})) };
  return { b, chamadas };
}

test("atualização: versão nova no disco e ninguém usando a Smiles -> recarrega sozinha", async () => {
  const { b, chamadas } = comAtualizacao({ versaoNoDisco: "9.9", ocioso: false, abasSmiles: 0 });
  assert.equal(await b.ctx.verAtualizacao(), "recarregou");
  assert.equal(chamadas.reload, 1);
});

test("atualização: Smiles aberta e pessoa trabalhando -> espera; parada -> recarrega", async () => {
  const ativo = comAtualizacao({ versaoNoDisco: "9.9", ocioso: false, abasSmiles: 1 });
  assert.equal(await ativo.b.ctx.verAtualizacao(), "esperando");
  assert.equal(ativo.chamadas.reload, 0);
  const parado = comAtualizacao({ versaoNoDisco: "9.9", ocioso: true, abasSmiles: 1 });
  assert.equal(await parado.b.ctx.verAtualizacao(), "recarregou");
});

test("atualização: mesma versão no disco -> nada", async () => {
  const { b, chamadas } = comAtualizacao({ versaoNoDisco: "teste", ocioso: true, abasSmiles: 0 });
  assert.equal(await b.ctx.verAtualizacao(), "igual");
  assert.equal(chamadas.reload, 0);
});
