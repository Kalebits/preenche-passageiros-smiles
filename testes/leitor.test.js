// Testes do leitor de texto. Rodar na pasta da extensão: node --test
// Todos os dados aqui são INVENTADOS (CPFs gerados só para passar no dígito verificador).
const { test, mock } = require("node:test");
// "Hoje" fixo: as regras de data (futuro = validade) não podem mudar com o calendário.
mock.timers.enable({ apis: ["Date"], now: new Date(2026, 10, 30, 12) });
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

test("numeração e traço entre os dados não entram no nome", () => {
  const r = ler("1) Ana Paula Souza - 529.982.247-25 - 12/03/1985\n2. Bruno Lima - 111.444.777-35 - 01/01/1990\n3 - Carla Dias – 07/08/1992 – 390.533.447-05");
  assert.deepEqual(r.map(dividirNome), [{ nome: "ANA PAULA", ultimo: "SOUZA" }, { nome: "BRUNO", ultimo: "LIMA" }, { nome: "CARLA", ultimo: "DIAS" }]);
  assert.equal(r[2].cpf, "39053344705");
});

test("cabeçalho 'Passageiro 1' não vira nome e separa as pessoas", () => {
  const r = ler("Passageiro 1\nAna Paula Souza\n12/03/1985\nCPF 52998224725\nPassageiro 2:\nBruno Lima\n01/01/1990\nCPF 11144477735");
  assert.deepEqual(r.map(resumo), [
    { nome: "ANA PAULA", ultimo: "SOUZA", nascimento: "12/03/1985", cpf: "52998224725" },
    { nome: "BRUNO", ultimo: "LIMA", nascimento: "01/01/1990", cpf: "11144477735" },
  ]);
});

test("nome sem caracteres que a Smiles recusa: apóstrofo some, hífen vira espaço, cedilha e acento saem", () => {
  const r = ler("Ana-Clara Souza-Lima, 529.982.247-25, 12/03/1985");
  assert.deepEqual(dividirNome(r[0]), { nome: "ANA CLARA", ultimo: "SOUZA LIMA" });
  assert.deepEqual(dividirNome({ nome: "Maria", sobrenome: "D'Ávila Conceição" }), { nome: "MARIA DAVILA", ultimo: "CONCEICAO" });
  assert.deepEqual(dividirNome({ nome: "João", sobrenome: "O'Neil", sobrenome_informado: true }), { nome: "JOAO", ultimo: "ONEIL" });
});

test("Junior, Filho, Neto, Sobrinho e Jr. vão junto do último sobrenome", () => {
  assert.deepEqual(dividirNome({ nome: "Maria", sobrenome: "da Silva Junior" }), { nome: "MARIA DA", ultimo: "SILVA JUNIOR" });
  assert.deepEqual(dividirNome({ nome: "João", sobrenome: "Pereira Filho" }), { nome: "JOAO", ultimo: "PEREIRA FILHO" });
  assert.deepEqual(dividirNome({ nome: "Pedro", sobrenome: "Alves Neto" }), { nome: "PEDRO", ultimo: "ALVES NETO" });
  assert.deepEqual(dividirNome({ nome: "Caio", sobrenome: "Rocha Jr." }), { nome: "CAIO", ultimo: "ROCHA JR" });
  assert.deepEqual(dividirNome({ nome: "Luiz", sobrenome: "Sobrinho" }), { nome: "LUIZ", ultimo: "SOBRINHO" }); // só um sobrenome: fica
});

test("texto que não dá para ler aqui explica o que faltou (e não vai para o Gemini sozinho)", () => {
  const { problemasDoTexto } = globalThis.PP_LEITOR;
  assert.equal(ler("Ana Souza, 529.982.247-25, 12/03/85"), null);
  assert.deepEqual(problemasDoTexto("Ana Souza, 529.982.247-25, 12/03/85"), ["Passageiro 1 (ANA SOUZA): falta a data de nascimento (DD/MM/AAAA, ano com 4 números)"]);
  assert.deepEqual(problemasDoTexto("Ana Souza, 529.982.247-26, 12/03/1985\nBruno Lima, 111.444.777-35, 01/01/1990"),
    ["Passageiro 1 (ANA SOUZA): o CPF não confere (algum número trocado?)"]);
  assert.deepEqual(problemasDoTexto("Bruno Lima, 01/01/1990"), ["Passageiro 1 (BRUNO LIMA): falta o documento (CPF ou passaporte)"]);
  assert.deepEqual(problemasDoTexto(""), ["Não achei nenhum passageiro no texto"]);
  assert.deepEqual(problemasDoTexto("Bruno Lima, 111.444.777-35, 01/01/1990"), []);
});

test("data no futuro sem rótulo é a validade do passaporte, nunca o nascimento (em qualquer ordem)", () => {
  const [a, b] = ler("Carlos Mendez, AB123456, 10/10/2030, 01/02/1980\nAna Souza, 12/03/1985, FX654321, 05/05/2031");
  assert.deepEqual([a.nascimento, a.passaporte_validade, a.passaporte], ["01/02/1980", "10/10/2030", "AB123456"]);
  assert.deepEqual([b.nascimento, b.passaporte_validade], ["12/03/1985", "05/05/2031"]);
});

test("rótulo manda: 'Tel' é telefone e 'CPF' é CPF, mesmo que o telefone passe no dígito do CPF", () => {
  const [p] = ler("Ana Souza, 01/01/1990, Tel 52998224725, CPF 11144477735");
  assert.deepEqual([p.cpf, p.telefone], ["11144477735", "52998224725"]);
});

test("CPF que não confere nunca é aceito: vira problema para a pessoa corrigir", () => {
  const { problemasDoTexto } = globalThis.PP_LEITOR;
  assert.equal(ler("Ana Souza, CPF 123.456.789-00, 12/03/1985"), null);
  assert.deepEqual(problemasDoTexto("Ana Souza, CPF 123.456.789-00, 12/03/1985"), ["Passageiro 1 (ANA SOUZA): o CPF não confere (algum número trocado?)"]);
  assert.equal(ler("Ana Souza, 123.456.789-00, 12/03/1985"), null);
});

test("exemplo real (dados fictícios): Val., Nasc. e nacionalidade solta numa linha são da mesma pessoa", () => {
  const r = ler("Nome Sobrenome Sobrenome \nGA555555\nVal. 10/10/2029\nNasc. 18/05/1989\nBrasileiro\nemailficticio@hotmail.com \n99999999999");
  assert.equal(r.length, 1);
  const p = r[0];
  assert.deepEqual([p.passaporte, p.passaporte_validade, p.nascimento, p.nacionalidade, p.email, p.telefone],
    ["GA555555", "10/10/2029", "18/05/1989", "Brasileiro", "emailficticio@hotmail.com", "99999999999"]);
  assert.deepEqual(dividirNome(p), { nome: "NOME SOBRENOME", ultimo: "SOBRENOME" });
});

test("data com espaço no lugar da barra: '20 11 2007' é 20/11/2007", () => {
  const [p] = ler("Ana Souza\n20 11 2007\nCPF 529.982.247-25");
  assert.equal(p.nascimento, "20/11/2007");
  const [q] = ler("Bruno Lima, 1 2 1990, 111.444.777-35");
  assert.equal(q.nascimento, "01/02/1990");
});

test("forma do texto para o registro: sem nome, documento nem contato, mas com os rótulos e a pontuação", () => {
  const { formaDoTexto } = globalThis.PP_LEITOR;
  assert.equal(formaDoTexto("Ana Souza\nGA555555\nVal. 10/10/2029\nNasc. 18/05/1989\nBrasileiro\nana.souza@hotmail.com\nCPF: 529.982.247-25"),
    "Aaa Aaaaa\nAA999999\nVal. 99/99/9999\nNasc. 99/99/9999\nBrasileiro\naaa.aaaaa@aaaaaaa.aaa\nCPF: 999.999.999-99");
});

test("lista de nomes do Censo (IBGE): nomes menos comuns também têm sexo; nome que serve para os dois fica em branco", () => {
  const { sexoPeloNome } = globalThis.PP_LEITOR;
  assert.equal(sexoPeloNome("Johne"), "Masculino");
  assert.equal(sexoPeloNome("Kauã"), "Masculino");
  assert.equal(sexoPeloNome("Ana"), "Feminino");
  assert.equal(sexoPeloNome("Darcy"), "");
  assert.equal(sexoPeloNome("Ariel"), "");
  assert.ok(globalThis.NOMES_MASCULINOS.size + globalThis.NOMES_FEMININOS.size > 30000);
});

test("'Sexo:' ou 'Gênero:' no texto vale mais que o palpite pelo nome", () => {
  const [a, b, c] = ler("Nome: Ariel\nSobrenome: Souza Lima\nNascimento: 12/03/1985\nCPF: 529.982.247-25\nSexo: F\n\n" +
    "Nome: Ana Paula\nSobrenome: Lima\nNascimento: 01/01/1990\nCPF: 111.444.777-35\nGênero: Masculino\n\n" +
    "Bruno Lima, 390.533.447-05, 07/08/1992, sexo masculino");
  assert.deepEqual([a.sexo, a.sexo_origem], ["Feminino", "texto"]);
  assert.deepEqual([b.sexo, b.sexo_origem], ["Masculino", "texto"]);
  assert.deepEqual([c.sexo, c.sexo_origem, c.nome], ["Masculino", "texto", "Bruno"]);
});

test("nome que passa de 24 letras: palavras do fim do Nome vão para o Último sobrenome (regra do Central MP), com aviso", () => {
  const { nomeParaSmiles } = globalThis.PP_LEITOR;
  assert.deepEqual(nomeParaSmiles({ nome: "Ana", sobrenome: "Beatriz Fernandes Albuquerque Souza" }),
    { nome: "ANA BEATRIZ FERNANDES", ultimo: "ALBUQUERQUE SOUZA", ajuste: "ALBUQUERQUE" });
  // "dos" vai junto com a palavra seguinte
  assert.deepEqual(nomeParaSmiles({ nome: "Joao", sobrenome: "Pedro Henrique dos Santos Silva" }),
    { nome: "JOAO PEDRO HENRIQUE", ultimo: "DOS SANTOS SILVA", ajuste: "DOS SANTOS" });
  // cabe: nada muda
  assert.deepEqual(nomeParaSmiles({ nome: "Ana Paula", sobrenome: "Souza Lima" }), { nome: "ANA PAULA SOUZA", ultimo: "LIMA", ajuste: "" });
  // não dá para caber sem passar o Último sobrenome de 24: fica como veio (a extensão pede para abreviar)
  const r = nomeParaSmiles({ nome: "Maria", sobrenome: "Aparecida Conceicao Albuquerque Wanderley Cavalcanti" });
  assert.ok(r.nome.length > 24 && r.ajuste === "", JSON.stringify(r));
});

test("Nome: e Sobrenome: informados separados vão EXATAMENTE como vieram (passaporte), sem passar palavra de um campo para o outro", () => {
  const { nomeParaSmiles } = globalThis.PP_LEITOR;
  const [curto] = ler("Nome: carlos eduardo\nsobrenome: mendes\nNascimento: 01/02/1980\nPassaporte: AB123456\nValidade: 10/10/2030");
  assert.deepEqual(nomeParaSmiles(curto), { nome: "CARLOS EDUARDO", ultimo: "MENDES", ajuste: "" });
  const [longo] = ler("Nome: Ana Beatriz Fernandes Albuquerque\nSobrenome: Souza\nNascimento: 01/02/1980\nPassaporte: AB123456\nValidade: 10/10/2030");
  // não cabe nas 24 letras, mas NÃO mexe: a pessoa abrevia (o painel avisa em vermelho)
  assert.deepEqual(nomeParaSmiles(longo), { nome: "ANA BEATRIZ FERNANDES ALBUQUERQUE", ultimo: "SOUZA", ajuste: "" });
});
