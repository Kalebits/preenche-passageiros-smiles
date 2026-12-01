const { PROVEDORES, testarChave } = globalThis.PP_IA;
const $ = (s) => document.querySelector(s);
const mostrar = (onde, texto, bom) => { onde.textContent = texto; onde.className = bom ? "ok" : "ruim"; };

// ---------- IA à escolha, com a chave de quem usa ----------
const ia = $("#ia");
for (const [k, p] of Object.entries(PROVEDORES)) ia.append(new Option(p.nome, k));
async function mostrarIA() {
  const p = PROVEDORES[ia.value];
  const link = Object.assign(document.createElement("a"), { href: p.chave, target: "_blank", textContent: "Criar a chave" });
  $("#sobre_ia").replaceChildren(link, ` · ${p.aviso}`);
  const o = await chrome.storage.local.get([`chave_${ia.value}`, "chave"]);
  if (o[`chave_${ia.value}`] || (ia.value === "gemini" && o.chave)) mostrar($("#estado"), "Chave salva ✓", true);
  else $("#estado").textContent = "";
}
chrome.storage.local.get("ia").then((o) => { ia.value = o.ia || "gemini"; mostrarIA(); });
ia.onchange = async () => { await chrome.storage.local.set({ ia: ia.value }); mostrarIA(); };

$("#salvar").onclick = async () => {
  const campo = $("#chave"), chave = campo.value.trim();
  if (!/^[A-Za-z0-9_.-]{20,}$/.test(chave)) return mostrar($("#estado"), "Isso não parece uma chave. Copie de novo.", false);
  // Permissão só para o endereço da IA escolhida (pedida aqui, no clique; o Chrome mostra a pergunta).
  const permitido = await chrome.permissions.request({ origins: [PROVEDORES[ia.value].origem] }).catch(() => false);
  if (!permitido) return mostrar($("#estado"), "Sem a permissão do navegador, a extensão não consegue falar com essa IA.", false);
  mostrar($("#estado"), "Testando a chave…", true);
  const r = await testarChave(ia.value, chave); // lista os modelos: não gasta leitura
  if (r !== "ok") return mostrar($("#estado"), r === "recusada" ? "A empresa recusou essa chave. Copie de novo." : "Sem internet para testar a chave.", false);
  await chrome.storage.local.set({ ia: ia.value, [`chave_${ia.value}`]: chave });
  campo.value = ""; // a chave não fica na tela
  mostrar($("#estado"), "Chave salva e testada ✓", true);
};

// ---------- contato padrão da emissão: usado quando nenhum passageiro mandou e-mail/telefone ----------
const contato = ["email_padrao", "telefone_padrao"];
chrome.storage.local.get(contato).then((o) => contato.forEach((k) => { document.getElementById(k).value = o[k] || ""; }));
$("#salvar_contato").onclick = async () => {
  const o = Object.fromEntries(contato.map((k) => [k, document.getElementById(k).value.trim()]));
  const e = $("#estado_contato");
  if (o.email_padrao && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(o.email_padrao)) return mostrar(e, "E-mail inválido.", false);
  if (o.telefone_padrao && !/^\d{10,13}$/.test(o.telefone_padrao.replace(/\D/g, ""))) return mostrar(e, "Telefone: DDD + número.", false);
  await chrome.storage.local.set(o);
  mostrar(e, "Contato salvo ✓", true);
};
