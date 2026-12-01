// Service worker: lê o texto difícil pela IA que a pessoa escolheu (ia.js), com a chave dela, e cuida do que fica
// guardado. A página da Smiles não pode chamar a IA direto nem ler a chave.
importScripts("ia.js");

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
  if (msg.tipo === "apagarEm") { chrome.alarms.create("apagar-passageiros", { when: msg.quando }); responder({ ok: true }); return; }
  if (msg.tipo === "ping") { liberarAcessos(); responder({ ok: true }); }
});

// Prazo de 3 horas dos passageiros guardados: apaga mesmo que ninguém abra o painel de novo.
chrome.alarms.onAlarm.addListener((a) => { if (a.name === "apagar-passageiros") chrome.storage.session.remove("pp_guardados"); });

// { ia, chave, modelo }: a IA escolhida e a chave dela. Versões antigas guardavam só "chave" (do Gemini).
async function configuracao() {
  const o = await chrome.storage.local.get(null);
  const ia = o.ia || "gemini";
  return { ia, chave: o[`chave_${ia}`] || (ia === "gemini" ? o.chave : ""), modelo: o[`modelo_${ia}`] || "" };
}

chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());
// Logo depois de instalar, abre as opções (contato padrão e IA).
chrome.runtime.onInstalled.addListener(({ reason }) => { liberarAcessos(); if (reason === "install") chrome.runtime.openOptionsPage(); });
