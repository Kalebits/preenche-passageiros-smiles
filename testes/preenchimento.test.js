// Preenchimento na página simulada da Smiles (testes/smiles-simulada.js). Dados INVENTADOS.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { abrir, preencherTodos } = require("./smiles-simulada");

const CONTATO = "\n\ncontato@exemplo.com\n(82) 91234-5678";

test("nacional: adultos, criança e bebê com CPF; tudo preenchido e confirmado, nunca o pagamento", async () => {
  const p = abrir({ viajantes: ["Adulto", "Adulto", "Criança", "Bebê"] });
  const r = await preencherTodos(p, "Ana Paula Souza, 529.982.247-25, 12/03/1985\nBruno Lima, 111.444.777-35, 01/01/1990\n" +
    "Pedro Souza Lima, 123.456.789-09, 12/05/2018\nJulia Souza Lima, 987.654.321-00, 20/06/2025" + CONTATO);
  const [ana, , pedro, julia] = r.cartoes;
  assert.deepEqual({ ...ana, titulo: undefined }, { titulo: undefined, nome: "ANA PAULA", sobrenome: "SOUZA", cpf: "52998224725",
    nascimento: "12/03/1985", genero: "Feminino", tipoDoc: "Outro Documento Oficial", documento: "52998224725", vencimento: null, pais: null,
    telefone: "82912345678", email: "contato@exemplo.com", confirmado: true });
  assert.equal(pedro.nome, "PEDRO SOUZA"); assert.equal(julia.nascimento, "20/06/2025");
  assert.ok(r.cartoes.every((c) => c.confirmado), JSON.stringify(r.avisos));
  assert.equal(p.w.smiles.cliques.pagamento, 0);
});

test("nacional sem CPF: tipo Passaporte escolhido mesmo se a Smiles troca o campo ao escolher", async () => {
  const p = abrir({ viajantes: ["Adulto", "Adulto"] }, { renderizaDeNovo: true });
  const r = await preencherTodos(p, "Carlos Mendez, 01/02/1980, Passaporte AB123456, validade 10/10/2030\n" +
    "Ana Paula Souza, 529.982.247-25, 12/03/1985, Passaporte FX654321" + CONTATO);
  assert.equal(r.cartoes[0].tipoDoc, "Passaporte"); assert.equal(r.cartoes[0].documento, "AB123456");
  assert.equal(r.cartoes[1].tipoDoc, "Outro Documento Oficial"); assert.equal(r.cartoes[1].documento, "52998224725");
  assert.ok(r.cartoes.every((c) => c.confirmado), JSON.stringify(r.avisos));
});

test("internacional: passaporte no campo 'Passaporte', vencimento e país emissor", async () => {
  const p = abrir({ internacional: true, viajantes: ["Adulto", "Adulto"] });
  const r = await preencherTodos(p, "Nome: Joao Exemplo\nSobrenome: Teste Ficticio\n05/06/1970\nPassaporte AB123456, validade 10/10/2030\nNacionalidade: Venezuelana\n\n" +
    "Ana Paula Souza, 12/03/1985, 529.982.247-25, Passaporte FX123456, válido até 01/01/2031" + CONTATO);
  const [jose, ana] = r.cartoes;
  assert.deepEqual([jose.nome, jose.sobrenome, jose.documento, jose.vencimento, jose.pais], ["JOAO EXEMPLO", "TESTE FICTICIO", "AB123456", "10/10/2030", "Venezuela"]);
  assert.deepEqual([ana.documento, ana.vencimento, ana.pais, ana.cpf], ["FX123456", "01/01/2031", "Brasil", "52998224725"]);
  assert.equal(jose.genero, "Masculino");
  assert.ok(r.cartoes.every((c) => c.confirmado), JSON.stringify(r.avisos));
});

test("idade conta no fim da viagem: quem faz 2 anos antes da volta vai no lugar de criança", async () => {
  // Hoje (30/11/2026) tem 1 ano e 10 meses; na volta (20/02/2027) já tem 2 anos.
  const p = abrir({ viajantes: ["Adulto", "Criança"], datas: ["16/02/27", "20/02/27"] });
  const r = await preencherTodos(p, "Ana Paula Souza, 529.982.247-25, 12/03/1985\nPedro Souza Lima, 123.456.789-09, 10/01/2025" + CONTATO);
  assert.equal(r.cartoes[1].nome, "PEDRO SOUZA");
  assert.ok(r.cartoes.every((c) => c.confirmado), JSON.stringify(r.avisos));
});

test("texto real do Kaleb (dados fictícios) no voo internacional: um passageiro, tudo no lugar", async () => {
  const p = abrir({ internacional: true, viajantes: ["Adulto"] });
  const r = await preencherTodos(p, "Nome Sobrenome Sobrenome \nGA555555\nVal. 10/10/2029\nNasc. 18/05/1989\nBrasileiro\nemailficticio@hotmail.com \n99999999999", {
    antes: (painel) => {
      assert.equal(painel.querySelectorAll(".pax").length, 1);
      painel.querySelector('.pax select[data-k="sexo"]').value = "Masculino"; // "Nome" não diz o gênero
    },
  });
  const c = r.cartoes[0];
  assert.deepEqual([c.nome, c.sobrenome, c.documento, c.vencimento, c.pais, c.nascimento, c.email, c.telefone],
    ["NOME SOBRENOME", "SOBRENOME", "GA555555", "10/10/2029", "Brasil", "18/05/1989", "emailficticio@hotmail.com", "99999999999"]);
  assert.ok(c.confirmado, JSON.stringify(r.avisos));
});
