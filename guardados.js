// Passageiros guardados entre a busca e a tela de viajantes. Só na memória do navegador (chrome.storage.session: some
// ao fechar o navegador), nunca na nuvem nem sincronizados. Somem também depois de 3 horas (alarme do service worker),
// ao colar outra lista, no botão "Apagar" ou quando todos forem confirmados.
// Interface: PP_GUARDADOS.guardar(texto, lista) -> true/false, .ler() -> { texto, lista, ate } | null, .apagar().
(() => {
  const PRAZO_MS = 3 * 60 * 60 * 1000;
  const sessao = chrome.storage?.session;

  // A liberação da memória da sessão para a página vem do service worker; se ele ainda não acordou (logo depois de
  // abrir o navegador), acorda com um "ping" e tenta de novo. Também pede para ele apagar sozinho no prazo.
  async function guardar(texto, lista) {
    const dados = { pp_guardados: { texto, lista: JSON.parse(JSON.stringify(lista)), ate: Date.now() + PRAZO_MS } };
    for (let tentativa = 0; tentativa < 2; tentativa++) {
      try {
        await sessao.set(dados);
        chrome.runtime.sendMessage({ tipo: "apagarEm", quando: dados.pp_guardados.ate }).catch(() => {});
        return true;
      } catch { await chrome.runtime.sendMessage({ tipo: "ping" }).catch(() => {}); }
    }
    return false;
  }
  const apagar = () => sessao?.remove("pp_guardados").catch(() => {});
  async function ler() {
    const g = (await sessao?.get("pp_guardados").catch(() => null))?.pp_guardados;
    if (!g) return null;
    if (!(g.ate > Date.now())) { apagar(); return null; }
    return g;
  }

  globalThis.PP_GUARDADOS = { guardar, ler, apagar };
})();
