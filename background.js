// Leitura do texto difícil pela IA que a pessoa escolheu (ia.js), com a chave dela (opções da extensão).
// Fica aqui (e não na página) porque a página da Smiles não pode chamar a IA direto.
importScripts("ia.js");

// Passageiros guardados entre a busca e a tela de viajantes ficam em chrome.storage.session (só na memória; somem ao
// fechar o navegador). O painel roda dentro da página da Smiles e precisa desta liberação para ler e gravar ali.
chrome.storage.session.setAccessLevel?.({ accessLevel: "TRUSTED_AND_UNTRUSTED_CONTEXTS" });

chrome.runtime.onMessage.addListener((msg, _sender, responder) => {
  if (msg.tipo !== "ler") return;
  configuracao().then((c) => PP_IA.lerComIA(msg.texto || "", c)).then(responder, (e) => responder({ erro: e.message }));
  return true; // resposta assíncrona
});

// { ia, chave, modelo }: a IA escolhida e a chave dela. Versões antigas guardavam só "chave" (do Gemini).
async function configuracao() {
  const o = await chrome.storage.local.get(null);
  const ia = o.ia || "gemini";
  return { ia, chave: o[`chave_${ia}`] || (ia === "gemini" ? o.chave : ""), modelo: o[`modelo_${ia}`] || "" };
}

chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());
// Logo depois de instalar, abre as opções (IA e contato padrão).
chrome.runtime.onInstalled.addListener(({ reason }) => { if (reason === "install") chrome.runtime.openOptionsPage(); });
