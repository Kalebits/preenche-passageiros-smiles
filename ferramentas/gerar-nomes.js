// Gera nomes.js (primeiros nomes com sexo claro) a partir do Censo 2010 do IBGE, organizado pelo Brasil.io:
//   https://data.brasil.io/dataset/genero-nomes/nomes.csv.gz  (baixe e descompacte; passe o caminho do .csv)
// Regra: nome com pelo menos MIN pessoas e pelo menos 95% de um sexo só. Nome que serve para os dois fica fora
// (a extensão deixa o gênero em branco e pede para escolher). A lista antiga (nomes.js) é mantida junto.
// Uso: node ferramentas/gerar-nomes.js caminho/para/nomes.csv
const fs = require("fs");
const path = require("path");
const MIN = 100, PROPORCAO = 0.95;
const csv = process.argv[2];
if (!csv) throw new Error("passe o caminho do nomes.csv");
const destino = path.join(__dirname, "..", "nomes.js");

const antigos = {};
new Function("globalThis", fs.readFileSync(destino, "utf8"))(antigos);
const m = new Set(antigos.NOMES_MASCULINOS), f = new Set(antigos.NOMES_FEMININOS);
for (const linha of fs.readFileSync(csv, "utf8").trim().split("\n").slice(1)) {
  const c = linha.split(","); // alternative_names, classification, first_name, f, m, total, group, group_name, ratio
  const nome = c[2].toLowerCase(), total = Number(c[5]), proporcao = Number(c[8]);
  if (!/^[a-z]+$/.test(nome) || total < MIN || proporcao < PROPORCAO) continue;
  (c[1] === "M" ? m : f).add(nome);
}
for (const n of m) if (f.has(n)) { m.delete(n); f.delete(n); } // nas duas listas = ambíguo: fica fora
const lista = (s) => JSON.stringify([...s].sort().join(" "));
fs.writeFileSync(destino, `// Primeiros nomes sem dúvida de sexo (sem acento, minúsculos). Gerado por ferramentas/gerar-nomes.js a partir do
// Censo 2010 do IBGE (dados organizados pelo Brasil.io, dataset genero-nomes): nomes com ${MIN}+ pessoas e ${PROPORCAO * 100}%+ de
// um sexo só, mais a lista original. Nome fora das listas (ou que serve para os dois): gênero em branco e o painel avisa.
globalThis.NOMES_MASCULINOS = new Set(${lista(m)}.split(" "));
globalThis.NOMES_FEMININOS = new Set(${lista(f)}.split(" "));
`);
console.log(`masculinos ${m.size}, femininos ${f.size}, ${Math.round(fs.statSync(destino).size / 1024)} KB`);
