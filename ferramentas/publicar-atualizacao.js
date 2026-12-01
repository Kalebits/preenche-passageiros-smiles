// Monta a atualização da extensão a partir do ÚLTIMO COMMIT (nada que não esteja commitado vai junto) e publica no
// servidor das atualizações (Cloudflare, pasta atualizacao/). Os computadores com o atualizador pegam em até 30 min.
// Uso: node ferramentas/publicar-atualizacao.js [--so-montar]
const { execFileSync } = require("child_process");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const raiz = path.join(__dirname, "..");
const saida = path.join(raiz, "atualizacao", "publicar");
const git = (...a) => execFileSync("git", a, { cwd: raiz });
if (git("status", "--porcelain").toString().trim()) throw new Error("há mudanças sem commit: faça o commit antes de publicar");

const manifest = JSON.parse(git("show", "HEAD:manifest.json").toString());
const arquivos = [...manifest.content_scripts[0].js, "manifest.json", "background.js", "ia.js", "config.js",
  "opcoes.html", "opcoes.js", "README.md", "COMO-INSTALAR.txt", "MANUAL.md"];
fs.rmSync(saida, { recursive: true, force: true });
fs.mkdirSync(saida, { recursive: true });
const zip = path.join(saida, "preenche-passageiros.zip");
git("archive", "--format=zip", "-o", zip, "HEAD", ...arquivos);
for (const f of ["atualizar.ps1", "instalar.ps1"]) fs.writeFileSync(path.join(saida, f), git("show", `HEAD:atualizador/${f}`));
const sha256 = crypto.createHash("sha256").update(fs.readFileSync(zip)).digest("hex");
const commit = git("rev-parse", "--short", "HEAD").toString().trim();
const atualizador_sha256 = crypto.createHash("sha256").update(fs.readFileSync(path.join(saida, "atualizar.ps1"))).digest("hex");
fs.writeFileSync(path.join(saida, "versao.json"), JSON.stringify({ versao: manifest.version, arquivo: "preenche-passageiros.zip", sha256, atualizador_sha256, commit,
  publicado_em: new Date().toISOString() }, null, 2));
// Sem cache: o atualizador sempre vê a versão nova.
fs.writeFileSync(path.join(saida, "_headers"), "/*\n  Cache-Control: no-store\n");
console.log(`montado: v${manifest.version} (commit ${commit}), ${arquivos.length} arquivos, sha256 ${sha256.slice(0, 12)}…`);

if (!process.argv.includes("--so-montar")) {
  execFileSync("npx", ["--yes", "wrangler@latest", "deploy"], { cwd: path.join(raiz, "atualizacao"), stdio: "inherit", shell: true });
  console.log("publicado: os computadores com o atualizador pegam em até 30 minutos.");
}
