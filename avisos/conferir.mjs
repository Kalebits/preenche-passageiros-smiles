// Conferência do aviso de erro antes de ir para o OpenBot: só registro mascarado, sem dado pessoal; e a assinatura
// que o OpenBot confere (HMAC-SHA256 de "<timestamp>.<id>.<corpo>" com a senha da rotina).

const MAX_REGISTRO = 20000, MAX_COMENTARIO = 300;

// "" = pode ir; senão o motivo da recusa (volta para a extensão).
export function conferirAviso(a) {
  if (!a || typeof a !== "object") return "aviso vazio";
  const registro = String(a.registro || ""), comentario = String(a.comentario || "");
  if (registro.length > MAX_REGISTRO) return "registro grande demais";
  if (comentario.length > MAX_COMENTARIO) return "comentário grande demais (até 300 letras)";
  if (!/^\d\d:\d\d:\d\d {2}Preenche Passageiros v[\d.]+ \|/.test(registro)) return "isso não parece um registro da extensão";
  // Números: o registro só tem horas, datas, versões e a forma do texto (tudo 9). Sequência longa de outros números
  // = CPF, passaporte ou telefone que escapou da máscara.
  // A linha "Página: ... | Navegador: ..." tem números de versão do navegador: fica de fora dessa conta.
  const semNavegador = registro.split("\n").filter((l) => !/^\d\d:\d\d:\d\d {2}Página: /.test(l)).join("\n");
  const numerosSuspeitos = (semNavegador.match(/\d[\d.\-\s/]*\d/g) || []).map((x) => x.replace(/\D/g, ""))
    .some((d) => d.length >= 6 && !/^9+$/.test(d) && !ehDataOuHora(d));
  if (numerosSuspeitos) return "o registro tem números que parecem documento ou telefone";
  // E-mail só pode aparecer mascarado (aaa@aaa.aaa).
  if ((registro.match(/[^\s|(]+@[^\s|)]+/g) || []).some((e) => !/^[aA._+-]+@[aA.-]+$/.test(e))) return "o registro tem um e-mail sem máscara";
  if (/@/.test(comentario) || /\d{5,}/.test(comentario.replace(/[.\-\s/]/g, ""))) return "o comentário parece ter dado do cliente (e-mail ou número): tire e mande de novo";
  return "";
}
// Datas (01/12/2026 -> 01122026) e horas não são dado pessoal.
const ehDataOuHora = (d) => /^(0?[1-9]|[12]\d|3[01])(0?[1-9]|1[0-2])(19|20)\d\d$/.test(d) || /^\d{6}$/.test(d) && /^([01]\d|2[0-3])[0-5]\d[0-5]\d$/.test(d);

export async function assinar(segredo, timestamp, id, corpo) {
  const enc = new TextEncoder();
  const chave = await crypto.subtle.importKey("raw", enc.encode(segredo), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", chave, enc.encode(`${timestamp}.${id}.${corpo}`)));
  return "sha256=" + [...sig].map((b) => b.toString(16).padStart(2, "0")).join("");
}
