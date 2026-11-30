// Testes do leitor de texto. Rodar na pasta da extensão: node --test
// Todos os dados aqui são INVENTADOS (CPFs gerados só para passar no dígito verificador).
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

for (const f of ["nomes.js", "leitor.js"]) vm.runInThisContext(fs.readFileSync(path.join(__dirname, "..", f), "utf8"));
const { lerTextoLocal, dividirNome } = globalThis.PP_LEITOR;
const ler = (t) => lerTextoLocal(t);
const resumo = (p) => ({ ...dividirNome(p), nascimento: p.nascimento, cpf: p.cpf });

test("exemplo do README: dois passageiros, e-mail e telefone para todos", () => {
  const r = ler("Ana Paula Souza\n12/03/1985\nCPF: 529.982.247-25\n\nBruno Lima, 111.444.777-35, 01/01/1990\n\nana@email.com\n(82) 91234-5678");
  assert.deepEqual(r.map(resumo), [
    { nome: "ANA PAULA", ultimo: "SOUZA", nascimento: "12/03/1985", cpf: "52998224725" },
    { nome: "BRUNO", ultimo: "LIMA", nascimento: "01/01/1990", cpf: "11144477735" },
  ]);
  assert.ok(r.every((p) => p.email === "ana@email.com" && p.telefone === "82912345678"));
});

test("passageiros em blocos sem linha em branco entre eles não viram uma pessoa só", () => {
  const r = ler("Ana Paula Souza\n12/03/1985\nCPF: 529.982.247-25\nBruno Lima\n01/01/1990\nCPF: 111.444.777-35");
  assert.deepEqual(r.map(resumo), [
    { nome: "ANA PAULA", ultimo: "SOUZA", nascimento: "12/03/1985", cpf: "52998224725" },
    { nome: "BRUNO", ultimo: "LIMA", nascimento: "01/01/1990", cpf: "11144477735" },
  ]);
});

test("Nome: e Sobrenome: em linhas seguidas continuam a mesma pessoa", () => {
  const r = ler("Nome: Joao Exemplo\nSobrenome: Teste Ficticio\n05/06/1970\nPassaporte AB123456\nNome: Carla Dias\n07/08/1992\n529.982.247-25");
  assert.deepEqual(r.map(dividirNome), [{ nome: "JOAO EXEMPLO", ultimo: "TESTE FICTICIO" }, { nome: "CARLA", ultimo: "DIAS" }]);
});
