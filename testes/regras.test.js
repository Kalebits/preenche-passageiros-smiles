// Regras de negócio (regras.js) direto, sem página. Dados INVENTADOS.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
for (const f of ["nomes.js", "paises.js", "leitor.js", "regras.js"]) vm.runInThisContext(fs.readFileSync(path.join(__dirname, "..", f), "utf8"));
const R = globalThis.PP_REGRAS;
const VOLTA = new Date(2027, 1, 20), HOJE = new Date(2026, 10, 30);

test("tipo pela idade no fim da viagem: bebê até 23 meses, criança até 11 anos", () => {
  assert.equal(R.tipoPelaIdade("10/01/2025", HOJE), "Bebê");
  assert.equal(R.tipoPelaIdade("10/01/2025", VOLTA), "Criança");
  assert.equal(R.tipoPelaIdade("21/02/2015", VOLTA), "Criança");
  assert.equal(R.tipoPelaIdade("20/02/2015", VOLTA), "Adulto");
  assert.equal(R.tipoPelaIdade("01/01/2030", VOLTA), "");
});

test("recusa: nascimento, documento e tipo do lugar", () => {
  const ctx = { internacional: false, numero: "2", tipoDoViajante: "Adulto", ref: VOLTA };
  assert.match(R.recusa({ nascimento: "15/03/85", cpf: "52998224725" }, ctx), /nascimento inválida/);
  assert.match(R.recusa({ nascimento: "12/03/1985" }, ctx), /Sem documento/);
  assert.match(R.recusa({ nascimento: "12/03/1985", cpf: "52998224725" }, { ...ctx, internacional: true }), /exige passaporte/);
  assert.match(R.recusa({ nascimento: "10/01/2025", cpf: "52998224725" }, ctx), /é Criança, mas o viajante 2 é lugar de Adulto/);
  assert.equal(R.recusa({ nascimento: "12/03/1985", cpf: "52998224725" }, ctx), "");
});

test("lugares: um por passageiro, do tipo certo; repetidos e falta de viajantes são recusados", () => {
  const lista = [{ nascimento: "12/03/1985" }, { nascimento: "10/01/2025" }, { nascimento: "01/01/1990" }];
  assert.deepEqual(R.sugerirLugares(lista, ["Adulto", "Criança", "Adulto"], VOLTA), [1, 2, 3]);
  assert.match(R.problemaDosLugares(["1", "1"], 2), /mesmo viajante \(1\)/);
  assert.match(R.problemaDosLugares(["1", "2", "3"], 2), /3 passageiros e a página tem 2/);
  assert.equal(R.problemaDosLugares(["2", "1"], 2), "");
});

test("preparar a lista: país pela nacionalidade ou Brasil, gênero M/F, contato único para todos, número vira texto", () => {
  const l = R.prepararLista([
    { passaporte: "AB1", nacionalidade: "Venezuelana", sexo: "M", telefone: 82912345678 },
    { passaporte: "CD2", sexo: "f" },
    { passaporte: "EF3", passaporte_pais: "reino unido" },
  ]);
  assert.deepEqual(l.map((p) => [p.passaporte_pais, p.sexo, p.telefone]), [
    ["Venezuela", "Masculino", "82912345678"], ["Brasil", "Feminino", "82912345678"], ["Grã-Bretanha (Reino Unido, UK)", "", "82912345678"]]);
  assert.equal(l[1].pais_deduzido, true);
});
