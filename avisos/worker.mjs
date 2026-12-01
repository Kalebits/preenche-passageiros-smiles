// Servidor dos avisos de erro (Cloudflare Worker). Recebe o "Avisar o erro" da extensão, confere que não há dado
// pessoal, assina com a senha da rotina do OpenBot (que fica SÓ aqui, como segredo do Worker) e repassa.
// Segredos/variáveis do Worker: OPENBOT_URL (endereço da rotina) e OPENBOT_SECRET (senha de assinatura).
// Opcional: LIMITE (binding de rate limit da Cloudflare) para segurar excesso de avisos por endereço.
import { conferirAviso, assinar } from "./conferir.mjs";

// Só aceita pedido vindo de uma extensão do Chrome/Edge (a extensão não manda cookie nem senha nenhuma).
const origemOk = (o) => /^chrome-extension:\/\/[a-p]{32}$/.test(o || "");
const cors = (o) => ({ "access-control-allow-origin": o, "access-control-allow-methods": "POST", "access-control-allow-headers": "content-type", vary: "origin" });
const resposta = (status, corpo, o) => new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json", ...(o ? cors(o) : {}) } });

export default {
  // Qualquer falha inesperada vira 500 com o motivo (sem o conteúdo do aviso), em vez de derrubar o Worker.
  async fetch(req, env) {
    try { return await atender(req, env); } catch (e) { return resposta(500, { erro: `falha interna: ${e?.message || e}` }); }
  },
};

const servidor = {
  async fetch(req, env) {
    const origem = req.headers.get("origin");
    if (!origemOk(origem)) return resposta(403, { erro: "origem não permitida" });
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origem) });
    if (req.method !== "POST" || new URL(req.url).pathname !== "/aviso") return resposta(404, { erro: "não encontrado" }, origem);
    if (env.LIMITE) {
      // Falha do próprio limitador não pode derrubar o aviso: segue sem limite.
      const r = await env.LIMITE.limit({ key: req.headers.get("cf-connecting-ip") || "?" }).catch(() => ({ success: true }));
      if (!r.success) return resposta(429, { erro: "muitos avisos seguidos; tente daqui a pouco" }, origem);
    }
    const aviso = await req.json().catch(() => null);
    const problema = conferirAviso(aviso);
    if (problema) return resposta(400, { erro: problema }, origem);

    if (!env.OPENBOT_URL || !env.OPENBOT_SECRET) return resposta(503, { erro: "o servidor dos avisos ainda não está configurado; mande o arquivo do registro" }, origem);
    const corpo = JSON.stringify({ type: "erro-preenche", occurredAt: new Date().toISOString(), data: {
      versao: String(aviso.versao || "").slice(0, 20), evento: String(aviso.evento || "").slice(0, 200),
      registro: String(aviso.registro), comentario: String(aviso.comentario || "") } });
    const timestamp = String(Math.floor(Date.now() / 1000)), id = `aviso-${crypto.randomUUID()}`;
    const r = await fetch(env.OPENBOT_URL, { method: "POST", body: corpo, headers: {
      "content-type": "application/json", "x-openbot-timestamp": timestamp, "x-openbot-delivery-id": id,
      "x-openbot-signature": await assinar(env.OPENBOT_SECRET, timestamp, id, corpo) } }).catch(() => null);
    if (!r) return resposta(502, { erro: "não consegui falar com o OpenBot" }, origem);
    // 202 = recebido; 200 = repetido; 503 = computador do OpenBot desligado ou ocupado (tente depois).
    if (r.status === 202 || r.status === 200) return resposta(202, { ok: true }, origem);
    return resposta(r.status === 503 ? 503 : 502, { erro: r.status === 503 ? "o OpenBot está desligado agora; tente mais tarde" : `OpenBot respondeu ${r.status}` }, origem);
  },
};
const atender = (req, env) => servidor.fetch(req, env);
