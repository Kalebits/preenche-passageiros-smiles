// Registro (diário) de cada leitura que falha, erro da IA e preenchimento. Vai para quem mantém a extensão: SEM dados
// pessoais. Valores aparecem só como "preenchido"/"sem dado"; entram as opções escolhidas (tipo de documento, gênero),
// os tipos dos viajantes, os erros e a FORMA do texto colado (letras viram A/a e números 9; só os rótulos ficam).
// Interface: PP_REGISTRO.novo(evento, textoColado) -> { evento, anotar(texto), linhas() }; PP_REGISTRO.baixar(linhas)
// salva um arquivo em Downloads (SÓ quando a pessoa clica em "baixar": nada é baixado sozinho).
(() => {
  const hora = () => new Date().toLocaleTimeString("pt-BR");
  const tem = (v) => (v ? "preenchido" : "sem dado");

  function novo(evento, textoColado = "") {
    const linhas = [];
    const anotar = (texto) => linhas.push(`${hora()}  ${texto}`);
    anotar(`Preenche Passageiros v${chrome.runtime.getManifest().version} | ${new Date().toLocaleDateString("pt-BR")} | ${evento}`);
    anotar(`Página: ${location.pathname} | Navegador: ${navigator.userAgent}`);
    const texto = (textoColado || "").trim();
    if (texto) linhas.push("Forma do texto colado (letras = A/a, números = 9; só os rótulos ficam):",
      ...globalThis.PP_LEITOR.formaDoTexto(texto).split("\n").map((l) => `  | ${l}`));
    return { evento, anotar, linhas: () => [...linhas] };
  }

  // Salva em Downloads: preenche-passageiros-registro-AAAA-MM-DD-HHMMSS.txt (horário local).
  function baixar(linhas) {
    const agora = new Date();
    const dois = (n) => String(n).padStart(2, "0");
    const nome = `preenche-passageiros-registro-${agora.getFullYear()}-${dois(agora.getMonth() + 1)}-${dois(agora.getDate())}-${dois(agora.getHours())}${dois(agora.getMinutes())}${dois(agora.getSeconds())}.txt`;
    const url = URL.createObjectURL(new Blob([linhas.join("\n") + "\n"], { type: "text/plain;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: nome });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return nome;
  }

  // Para quando ninguém começou um registro: anota em lugar nenhum.
  const nenhum = { evento: "", anotar() {}, linhas: () => [] };

  globalThis.PP_REGISTRO = { novo, nenhum, tem, baixar };
})();
