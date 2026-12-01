// Colar na tela de busca, ajustar a quantidade e usar os mesmos passageiros na tela de viajantes. Dados INVENTADOS.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { abrir, ler, preencherTodos, esperarAte } = require("./smiles-simulada");

const TEXTO = "Ana Paula Souza, 529.982.247-25, 12/03/1985\nBruno Lima, 111.444.777-35, 01/01/1990\n" +
  "Pedro Souza Lima, 123.456.789-09, 12/05/2018\nJulia Souza Lima, 987.654.321-00, 20/06/2025\n\ncontato@exemplo.com\n(82) 91234-5678";

test("busca: conta adultos, crianças e bebês, ajusta o seletor da Smiles e não clica em Buscar", async () => {
  const p = abrir({ busca: { adultos: 1 } });
  const painel = await ler(p, TEXTO);
  const ajustar = [...painel.querySelectorAll(".saida button")].find((b) => /Ajustar quantidade/.test(b.textContent));
  assert.match(ajustar.textContent, /2 adulto\(s\), 1 criança\(s\), 1 bebê\(s\)/);
  ajustar.click();
  await esperarAte(() => /Quantidade ajustada|Não consegui/.test(painel.querySelector(".saida").textContent));
  const valores = [...p.d.querySelectorAll(".smls-quantity-selector__value")].map((v) => v.textContent);
  assert.deepEqual(valores, ["2", "1", "1"]);
  assert.equal(p.w.smiles.cliques.buscar, 0);
});

test("os passageiros colados na busca já aparecem na tela de viajantes e preenchem sem colar de novo", async () => {
  const busca = abrir({ busca: { adultos: 1 } });
  await ler(busca, TEXTO);
  const guardado = busca.guardado;
  assert.ok(guardado.session.pp_guardados, "guardou na memória da sessão");
  assert.equal(guardado.local.pp_guardados, undefined, "nada guardado de forma permanente");

  const viajantes = abrir({ viajantes: ["Adulto", "Adulto", "Criança", "Bebê"] }, { guardado });
  viajantes.painel.querySelector(".abrir").click();
  await esperarAte(() => viajantes.painel.querySelectorAll(".pax").length === 4);
  assert.match(viajantes.painel.querySelector(".saida").textContent, /Passageiros guardados \(4\)/);
  const todos = [...viajantes.painel.querySelectorAll(".saida button")].find((b) => /Preencher todos/.test(b.textContent));
  todos.click();
  await esperarAte(() => /Pronto|Preenchi todos/.test(todos.textContent));
  assert.match(todos.textContent, /Pronto: 4/);
  assert.equal(guardado.session.pp_guardados, undefined, "todos confirmados: os dados saem da memória");
});

test("guardados vencidos (mais de 3 horas) não aparecem e são apagados", async () => {
  const guardado = { local: {}, session: { pp_guardados: { texto: TEXTO, lista: [{ nome: "Ana" }], ate: Date.now() - 1 } } };
  const p = abrir({ viajantes: ["Adulto"] }, { guardado });
  p.painel.querySelector(".abrir").click();
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(p.painel.querySelectorAll(".pax").length, 0);
  assert.equal(guardado.session.pp_guardados, undefined);
});
