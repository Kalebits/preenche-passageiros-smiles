// Service worker: lê o texto difícil pela IA que a pessoa escolheu (ia.js), com a chave dela, e cuida do que fica
// guardado. A página da Smiles não pode chamar a IA direto nem ler a chave.
importScripts("ia.js", "config.js");

// Acesso ao armazenamento: a memória da sessão (passageiros guardados entre a busca e a tela de viajantes) a página
// pode usar; o armazenamento permanente (chave da IA, contato padrão) só a extensão, nunca a página da Smiles.
function liberarAcessos() {
  chrome.storage.session.setAccessLevel?.({ accessLevel: "TRUSTED_AND_UNTRUSTED_CONTEXTS" });
  chrome.storage.local.setAccessLevel?.({ accessLevel: "TRUSTED_CONTEXTS" });
}
liberarAcessos();
chrome.runtime.onStartup.addListener(liberarAcessos);

chrome.runtime.onMessage.addListener((msg, _sender, responder) => {
  if (msg.tipo === "ler") {
    configuracao().then((c) => PP_IA.lerComIA(msg.texto || "", c)).then(responder, (e) => responder({ erro: e.message }));
    return true; // resposta assíncrona
  }
  if (msg.tipo === "padrao") {
    chrome.storage.local.get(["email_padrao", "telefone_padrao"]).then((o) => responder({ email: o.email_padrao || "", telefone: o.telefone_padrao || "" }));
    return true;
  }
  if (msg.tipo === "avisar") { avisar(msg).then(responder); return true; }
  if (msg.tipo === "apagarEm") { chrome.alarms.create("apagar-passageiros", { when: msg.quando }); responder({ ok: true }); return; }
  if (msg.tipo === "ping") { liberarAcessos(); responder({ ok: true }); }
});

// Prazo de 3 horas dos passageiros guardados: apaga mesmo que ninguém abra o painel de novo.
chrome.alarms.onAlarm.addListener((a) => { if (a.name === "apagar-passageiros") chrome.storage.session.remove("pp_guardados"); });

// "Avisar o erro": manda o registro (sem dados pessoais) e o comentário para o servidor dos avisos, que confere,
// assina e repassa para a rotina do OpenBot. A senha da rotina NUNCA fica na extensão.
async function avisar({ evento, registro, comentario }) {
  const url = globalThis.PP_CONFIG?.avisosUrl;
  if (!url) return { erro: "O aviso automático ainda não está ligado: clique em “baixar o registro” e mande o arquivo para quem cuida da extensão." };
  const r = await fetch(`${url}/aviso`, { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ versao: chrome.runtime.getManifest().version, evento, registro, comentario: comentario || "" }) }).catch(() => null);
  if (!r) return { erro: "Sem internet para avisar agora. Tente de novo, ou clique em “baixar o registro” e mande o arquivo." };
  if (r.ok) return { ok: true };
  const corpo = await r.json().catch(() => ({}));
  return { erro: `Não deu para avisar: ${corpo.erro || `erro ${r.status}`}. Clique em “baixar o registro” e mande o arquivo.` };
}

// { ia, chave, modelo }: a IA escolhida e a chave dela. Versões antigas guardavam só "chave" (do Gemini).
async function configuracao() {
  const o = await chrome.storage.local.get(null);
  const ia = o.ia || "gemini";
  return { ia, chave: o[`chave_${ia}`] || (ia === "gemini" ? o.chave : ""), modelo: o[`modelo_${ia}`] || "" };
}

chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());
// Logo depois de instalar, abre as opções (contato padrão e IA).
chrome.runtime.onInstalled.addListener(({ reason }) => { liberarAcessos(); if (reason === "install") chrome.runtime.openOptionsPage(); });
