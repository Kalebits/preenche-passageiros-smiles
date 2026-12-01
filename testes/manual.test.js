// Os modelos de texto do MANUAL.md (blocos ```texto) têm que ser lidos sem nenhum problema. Se o manual ou o leitor
// mudarem e o modelo deixar de funcionar, este teste quebra.
const { test, mock } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
mock.timers.enable({ apis: ["Date"], now: new Date(2026, 10, 30, 12) });
for (const f of ["nomes.js", "paises.js", "leitor.js", "regras.js"]) vm.runInThisContext(fs.readFileSync(path.join(__dirname, "..", f), "utf8"));
const { lerTextoLocal, problemasDoTexto, dividirNome } = globalThis.PP_LEITOR;
const modelos = [...fs.readFileSync(path.join(__dirname, "..", "MANUAL.md"), "utf8").replace(/\r\n/g, "\n").matchAll(/```texto\n([\s\S]*?)```/g)].map((m) => m[1]);

test("o manual tem os 3 modelos de texto", () => assert.equal(modelos.length, 3));

test("modelos do manual: lidos no navegador, sem problema nenhum, tudo no lugar certo", () => {
  for (const t of modelos) {
    assert.deepEqual(problemasDoTexto(t), [], t);
    const lista = globalThis.PP_REGRAS.prepararLista(lerTextoLocal(t));
    for (const p of lista) {
      assert.ok(p.nascimento && (p.cpf || p.passaporte) && p.email === "contato@exemplo.com" && p.telefone === "82912345678", JSON.stringify(p));
      assert.ok(p.sexo, `sexo de ${p.nome}`);
      if (p.passaporte) assert.ok(p.passaporte_validade && p.passaporte_pais, JSON.stringify(p));
    }
  }
  const [nacional, internacional] = modelos.map((t) => globalThis.PP_REGRAS.prepararLista(lerTextoLocal(t)));
  assert.deepEqual(nacional.map((p) => [dividirNome(p).nome, dividirNome(p).ultimo, p.sexo_origem]),
    [["ANA PAULA", "SOUZA LIMA", "texto"], ["BRUNO", "LIMA NETO", "texto"], ["PEDRO", "SOUZA LIMA", "texto"]]);
  assert.deepEqual(internacional.map((p) => p.passaporte_pais), ["Brasil", "Venezuela"]);
});

test("modelos do manual na página simulada da Smiles: todos os viajantes preenchidos e confirmados", async () => {
  const { abrir, preencherTodos } = require("./smiles-simulada");
  const casos = [[modelos[0], { viajantes: ["Adulto", "Adulto", "Criança"] }], [modelos[1], { internacional: true, viajantes: ["Adulto", "Adulto"] }],
    [modelos[2], { viajantes: ["Adulto", "Adulto"] }]];
  for (const [texto, pagina] of casos) {
    const r = await preencherTodos(abrir(pagina), texto);
    assert.ok(r.cartoes.every((c) => c.confirmado), JSON.stringify(r.avisos));
    assert.match(r.resumo, /Pronto/);
  }
});
