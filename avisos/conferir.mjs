// Limpeza do aviso de erro antes de ir para o OpenBot, e a assinatura que o OpenBot confere (HMAC-SHA256 de
// "<timestamp>.<id>.<corpo>" com a senha da rotina).
// Regra: o aviso SEMPRE passa (se for um registro da extensão). O que tiver cara de dado pessoal que escapou da
// máscara (número longo que não é data/hora, e-mail não mascarado) é mascarado AQUI, nunca repassado como veio.

const MAX_REGISTRO = 20000, MAX_COMENTARIO = 300;

// Datas (01/12/2026 -> 01122026) e horas não são dado pessoal.
const ehDataOuHora = (d) => /^(0?[1-9]|[12]\d|3[01])(0?[1-9]|1[0-2])(19|20)\d\d$/.test(d) || /^([01]\d|2[0-3])[0-5]\d[0-5]\d$/.test(d);
// Número (com . - / espaço no meio, sem passar de linha) com 6+ dígitos que não é só 9, nem data/hora: vira 9.
const mascararNumeros = (linha, minimo = 6) => linha.replace(/\d[\d.\-/ \t]*\d/g, (m) => {
  const d = m.replace(/\D/g, "");
  return d.length >= minimo && !/^9+$/.test(d) && !ehDataOuHora(d) ? m.replace(/\d/g, "9") : m;
});
// E-mail só pode ficar mascarado (aaa@aaa.aaa).
const mascararEmails = (t) => t.replace(/[^\s|(,;:]+@[^\s|),;:]+/g, (e) => /^[aA._+-]+@[aA.-]+$/.test(e) ? e : e.replace(/[A-Za-zÀ-ÿ0-9]/g, "a"));

// -> { erro, registro, comentario }. erro "" = pode ir (já limpo).
export function limparAviso(a) {
  const registro = String(a?.registro || "").slice(0, MAX_REGISTRO);
  if (!/^\d\d:\d\d:\d\d {2}Preenche Passageiros v[\d.]+ \|/.test(registro)) return { erro: "isso não parece um registro da extensão", registro: "", comentario: "" };
  const limpo = registro.split("\n").map((l) => mascararEmails(/^\d\d:\d\d:\d\d {2}Página: /.test(l) ? l : mascararNumeros(l))).join("\n");
  const comentario = mascararEmails(mascararNumeros(String(a?.comentario || "").slice(0, MAX_COMENTARIO), 5));
  return { erro: "", registro: limpo, comentario };
}

export async function assinar(segredo, timestamp, id, corpo) {
  const enc = new TextEncoder();
  const chave = await crypto.subtle.importKey("raw", enc.encode(segredo), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", chave, enc.encode(`${timestamp}.${id}.${corpo}`)));
  return "sha256=" + [...sig].map((b) => b.toString(16).padStart(2, "0")).join("");
}
