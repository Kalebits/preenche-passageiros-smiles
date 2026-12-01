// Painel de conferência na página simulada da Smiles. Dados INVENTADOS.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { abrir, preencherTodos, ler, valores, esperarAte } = require("./smiles-simulada");

test("gênero que o nome não diz: escolhe numa lista no cartão e aí preenche e confirma", async () => {
  const p = abrir({ viajantes: ["Adulto"] });
  const r = await preencherTodos(p, "Ariel Souza, 529.982.247-25, 12/03/1985\n\ncontato@exemplo.com\n(82) 91234-5678", {
    antes: (painel) => {
      const sel = painel.querySelector('.pax select[data-k="sexo"]');
      assert.ok(sel, "o gênero é uma lista no cartão");
      sel.value = "Feminino";
    },
  });
  assert.equal(r.cartoes[0].genero, "Feminino");
  assert.ok(r.cartoes[0].confirmado, JSON.stringify(r.avisos));
});

test("sem e-mail e telefone no texto: usa o contato padrão das opções", async () => {
  const p = abrir({ viajantes: ["Adulto"] }, { armazenamento: { email_padrao: "agencia@exemplo.com", telefone_padrao: "(11) 98765-4321" } });
  const r = await preencherTodos(p, "Ana Paula Souza, 529.982.247-25, 12/03/1985");
  assert.equal(r.cartoes[0].email, "agencia@exemplo.com");
  assert.equal(r.cartoes[0].telefone, "11987654321");
  assert.ok(r.cartoes[0].confirmado, JSON.stringify(r.avisos));
});

test("botão Preencher de um passageiro só preenche, sem confirmar (confirmar renumeraria os outros)", async () => {
  const p = abrir({ viajantes: ["Adulto", "Adulto"] });
  const painel = await ler(p, "Ana Paula Souza, 529.982.247-25, 12/03/1985\nBruno Lima, 111.444.777-35, 01/01/1990\n\ncontato@exemplo.com\n(82) 91234-5678");
  const segundo = painel.querySelectorAll(".pax")[1];
  [...segundo.querySelectorAll("button")].find((b) => b.textContent === "Preencher").click();
  await esperarAte(() => segundo.querySelector(".res").textContent);
  const c = valores(p.d);
  assert.equal(c[1].nome, "BRUNO");
  assert.equal(c[1].confirmado, false);
  assert.equal(p.w.smiles.cliques.concluir, 0);
});

test("texto que o navegador não lê: nada vai para a IA até a pessoa clicar em 'Ler com IA'", async () => {
  const pedidos = [];
  const p = abrir({ viajantes: ["Adulto"] }, { ia: async (m) => { pedidos.push(m); return { passageiros: [{ nome: "Ana", sobrenome: "Souza", nascimento: "12/03/1985", cpf: "52998224725", sexo: "F" }] }; } });
  const painel = await ler(p, "Ana Souza, 529.982.247-25, 12/03/85");
  assert.match(painel.querySelector(".saida").textContent, /falta a data de nascimento/);
  assert.equal(pedidos.length, 0);
  [...painel.querySelectorAll(".saida button")].find((b) => /Ler com IA/.test(b.textContent)).click();
  await esperarAte(() => painel.querySelector(".pax"));
  assert.equal(JSON.stringify(pedidos), JSON.stringify([{ tipo: "ler", texto: "Ana Souza, 529.982.247-25, 12/03/85" }]));
  assert.equal(painel.querySelector('.pax select[data-k="sexo"]').value, "Feminino"); // "F" da IA vira "Feminino"
});

const CONT = "\n\ncontato@exemplo.com\n(82) 91234-5678";
const clicarTodos = async (painel) => {
  const todos = [...painel.querySelectorAll(".saida button")].find((b) => /Preencher todos/.test(b.textContent));
  todos.click();
  await esperarAte(() => !todos.disabled || painel.querySelector(".saida .erro"));
  await new Promise((r) => setTimeout(r, 30));
  return painel.querySelector(".saida").textContent;
};

test("dois passageiros no mesmo viajante: recusa tudo antes de preencher", async () => {
  const p = abrir({ viajantes: ["Adulto", "Adulto"] });
  const painel = await ler(p, "Ana Paula Souza, 529.982.247-25, 12/03/1985\nBruno Lima, 111.444.777-35, 01/01/1990" + CONT);
  painel.querySelectorAll("select.lugar").forEach((s) => { s.value = "1"; });
  assert.match(await clicarTodos(painel), /mesmo viajante/);
  assert.deepEqual(valores(p.d).map((c) => c.nome), ["", ""]);
  assert.equal(p.w.smiles.cliques.concluir, 0);
});

test("mais passageiros que viajantes na página: recusa tudo antes de preencher", async () => {
  const p = abrir({ viajantes: ["Adulto"] });
  const painel = await ler(p, "Ana Paula Souza, 529.982.247-25, 12/03/1985\nBruno Lima, 111.444.777-35, 01/01/1990" + CONT);
  assert.match(await clicarTodos(painel), /2 passageiros e a página tem 1 viajante/);
  assert.equal(valores(p.d)[0].nome, "");
});

test("país emissor: sem nacionalidade vai Brasil (aviso amarelo) e confirma; é uma lista com as 256 opções da Smiles", async () => {
  const p = abrir({ internacional: true, viajantes: ["Adulto"] });
  const r = await preencherTodos(p, "Carlos Mendez, 01/02/1980, Passaporte AB123456, validade 10/10/2030" + CONT, {
    antes: (painel) => {
      const sel = painel.querySelector('.pax select[data-k="passaporte_pais"]');
      assert.ok(sel, "país emissor é uma lista");
      assert.equal(sel.options.length, 257); // "escolha…" + 256 países
      assert.equal(sel.value, "Brasil");
      assert.match(painel.querySelector(".pax").textContent, /País emissor do passaporte não veio: usei Brasil/);
    },
  });
  assert.equal(r.cartoes[0].pais, "Brasil");
  assert.ok(r.cartoes[0].confirmado, JSON.stringify(r.avisos));
});

test("país emissor trocado na lista do painel é o que vai para a Smiles", async () => {
  const p = abrir({ internacional: true, viajantes: ["Adulto"] });
  const r = await preencherTodos(p, "Carlos Mendez, 01/02/1980, Passaporte AB123456, validade 10/10/2030\nNacionalidade: Marciana" + CONT, {
    antes: (painel) => {
      const sel = painel.querySelector('.pax select[data-k="passaporte_pais"]');
      assert.equal(sel.value, ""); // nacionalidade que não existe: fica para escolher
      sel.value = "Grã-Bretanha (Reino Unido, UK)";
    },
  });
  assert.equal(r.cartoes[0].pais, "Grã-Bretanha (Reino Unido, UK)");
  assert.ok(r.cartoes[0].confirmado, JSON.stringify(r.avisos));
});

test("nascimento inválido vindo da IA (ano com 2 números, número em vez de texto) é recusado, não vira bebê", async () => {
  const p = abrir({ viajantes: ["Adulto", "Bebê"] }, { ia: async () => ({ passageiros: [
    { nome: "Ana", sobrenome: "Souza", nascimento: "15/03/85", cpf: "52998224725", sexo: "F", telefone: 82912345678, email: "a@exemplo.com" }] }) });
  const painel = await ler(p, "texto bagunçado sem data nenhuma");
  [...painel.querySelectorAll(".saida button")].find((b) => /Ler com IA/.test(b.textContent)).click();
  await esperarAte(() => painel.querySelector(".pax"));
  assert.equal(painel.querySelector('.pax input[data-k="telefone"]').value, "82912345678");
  assert.match(await clicarTodos(painel), /data de nascimento/i);
  assert.deepEqual(valores(p.d).map((c) => c.confirmado), [false, false]);
});

const textoDoRegistro = (p, i = -1) => new Promise((ok) => { const r = p.w.registros.at(i); if (!r) return ok("");
  const f = new p.w.FileReader(); f.onload = () => ok(f.result); f.readAsText(r.arquivo); });
const espera = (ms = 50) => new Promise((r) => setTimeout(r, ms));
// O registro NÃO baixa sozinho: fica no painel (caixa .aviso-erro) e só vira arquivo se a pessoa clicar em "baixar".
async function baixarDoPainel(p, caixa) {
  assert.equal(p.w.registros.length, 0, "nenhum arquivo baixado sozinho");
  [...caixa.querySelectorAll("button")].find((b) => /baixar/i.test(b.textContent)).click();
  await esperarAte(() => p.w.registros.length === 1);
  return textoDoRegistro(p);
}

test("leitura que falha: registro fica no painel (sem baixar nada) com a forma do texto, sem dados pessoais", async () => {
  const p = abrir({ viajantes: ["Adulto"] });
  const painel = await ler(p, "Ana Souza\nGA555555\nVal. 10/10/2029\nana.souza@hotmail.com");
  await espera();
  const t = await baixarDoPainel(p, painel.querySelector(".aviso-erro"));
  assert.match(p.w.registros[0].nome, /^preenche-passageiros-registro-/);
  assert.match(t, /Leitura no navegador não conseguiu ler tudo/);
  assert.match(t, /Passageiro 1: falta a data de nascimento/);
  assert.match(t, /\| Aaa Aaaaa\n {2}\| AA999999\n {2}\| Val\. 99\/99\/9999/);
  assert.doesNotMatch(t, /Ana|Souza|GA555555|hotmail|2029/);
});

test("erro da IA: registro com a mensagem do erro, sem baixar nada", async () => {
  const p = abrir({ viajantes: ["Adulto"] }, { ia: async () => ({ erro: "Erro da IA (400): max_tokens: too large." }) });
  const painel = await ler(p, "Ana Souza 12 03 85");
  [...painel.querySelectorAll(".saida button")].find((b) => /Ler com IA/.test(b.textContent)).click();
  await esperarAte(() => /max_tokens/.test(painel.querySelector(".saida").textContent));
  const t = await baixarDoPainel(p, painel.querySelector(".aviso-erro"));
  assert.match(t, /Erro na leitura com IA: Erro da IA \(400\): max_tokens: too large/);
  assert.doesNotMatch(t, /Ana|Souza/);
});

test("Preencher de um passageiro: registro no cartão, sem baixar nada", async () => {
  const p = abrir({ viajantes: ["Adulto"] });
  const painel = await ler(p, "Ana Paula Souza, 529.982.247-25, 12/03/1985" + CONT);
  [...painel.querySelector(".pax").querySelectorAll("button")].find((b) => b.textContent === "Preencher").click();
  await esperarAte(() => painel.querySelector(".pax .aviso-erro"));
  const t = await baixarDoPainel(p, painel.querySelector(".pax .aviso-erro"));
  assert.match(t, /Preencher \(um passageiro\)/);
  assert.match(t, /Tipo de documento "Outro Documento Oficial": escolhido/);
  assert.doesNotMatch(t, /Ana|Souza|52998224725/);
});

test("Preencher todos: nenhum arquivo baixado", async () => {
  const p = abrir({ viajantes: ["Adulto"] });
  const r = await preencherTodos(p, "Ana Paula Souza, 529.982.247-25, 12/03/1985" + CONT);
  assert.ok(r.cartoes[0].confirmado);
  await espera();
  assert.equal(p.w.registros.length, 0);
  assert.ok(p.painel.querySelector(".saida .aviso-erro"), "o Avisar o erro continua no painel");
});

test("botão Avisar o erro: manda o mesmo registro (sem dados pessoais) e o comentário", async () => {
  const pedidos = [];
  const p = abrir({ viajantes: ["Adulto"] }, { ia: async () => ({}) });
  p.w.chrome.runtime.sendMessage = async (m) => { pedidos.push(m); return m.tipo === "avisar" ? { ok: true } : {}; };
  const painel = await ler(p, "Ana Souza\nGA555555\nVal. 10/10/2029\nana.souza@hotmail.com");
  const caixa = painel.querySelector(".aviso-erro");
  assert.ok(caixa, "o painel mostra o Avisar o erro junto do registro");
  caixa.querySelector("input").value = "a validade foi para o nascimento";
  [...caixa.querySelectorAll("button")].find((b) => /Avisar o erro/.test(b.textContent)).click();
  await esperarAte(() => /Aviso enviado/.test(caixa.textContent));
  const aviso = pedidos.find((m) => m.tipo === "avisar");
  assert.equal(aviso.comentario, "a validade foi para o nascimento");
  assert.match(aviso.evento, /Leitura no navegador/);
  assert.match(aviso.registro, /\| Aaa Aaaaa/);
  assert.doesNotMatch(aviso.registro, /Ana|Souza|GA555555|hotmail/);
});

test("país emissor: 'Brasileiro' no texto vai Brasil sem alerta; sem nacionalidade vai Brasil com alerta amarelo", async () => {
  const p = abrir({ internacional: true, viajantes: ["Adulto", "Adulto"] });
  const painel = await ler(p, "Pedro Alves\nGA555555\nVal. 10/10/2029\nNasc. 18/05/1989\nBrasileiro\n\n" +
    "Carlos Mendez, 01/02/1980, Passaporte AB123456, validade 10/10/2030" + CONT);
  const [comNacionalidade, sem] = painel.querySelectorAll(".pax");
  assert.equal(comNacionalidade.querySelector('select[data-k="passaporte_pais"]').value, "Brasil");
  assert.doesNotMatch(comNacionalidade.textContent, /não veio/);
  assert.match(comNacionalidade.textContent, /País emissor pela nacionalidade \(Brasileiro\): Brasil/);
  assert.equal(sem.querySelector('select[data-k="passaporte_pais"]').value, "Brasil");
  assert.match(sem.textContent, /País emissor do passaporte não veio: usei Brasil/);
});

test("na tela de viajantes o painel abre sozinho (uma vez por visita)", async () => {
  const p = abrir({ viajantes: ["Adulto"] });
  await esperarAte(() => !p.painel.querySelector(".painel").hidden, 3000);
  p.painel.querySelector(".abrir").click(); // a pessoa fecha: não reabre sozinho
  await new Promise((r) => setTimeout(r, 1200));
  assert.equal(p.painel.querySelector(".painel").hidden, true);
});

test("fora da tela de viajantes (busca) o painel não abre sozinho", async () => {
  const p = abrir({ busca: { adultos: 1 } });
  await new Promise((r) => setTimeout(r, 1200));
  assert.equal(p.painel.querySelector(".painel").hidden, true);
});
