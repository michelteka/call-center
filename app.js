// =====================================================================
//  /api/users — gestion des comptes de l'équipe (fonction serveur Vercel)
//  La clé secrète Supabase reste ici, côté serveur : elle n'est jamais envoyée
//  au navigateur. Variables d'environnement Vercel requises :
//    SUPABASE_URL           ex. https://abcd1234.supabase.co
//    SUPABASE_SERVICE_KEY   clé "service_role" (ou "secret" sb_secret_…)
// =====================================================================
// Nettoyage : espaces, retours à la ligne, guillemets et "/rest/v1" collés par erreur
const URL_ = String(process.env.SUPABASE_URL || "").trim().replace(/^["']|["']$/g, "").replace(/\/(rest|auth)\/v1.*$/, "").replace(/\/+$/, "");
const KEY = String(process.env.SUPABASE_SERVICE_KEY || "").replace(/\s+/g, "").replace(/^["']|["']$/g, "");
const keyKind = () => KEY.startsWith("sb_secret_") ? "secret" : KEY.startsWith("sb_publishable_") ? "publishable" : KEY.startsWith("eyJ") ?
  (() => { try { return JSON.parse(Buffer.from(KEY.split(".")[1], "base64url").toString()).role || "jwt"; } catch { return "jwt-illisible"; } })() : (KEY ? "inconnu" : "absente");
const ROLES = ["admin", "manager", "agent"];

const H = (extra = {}) => ({ apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json", ...extra });
const fail = (res, code, error) => res.status(code).json({ error });
const clean = (s, max) => String(s || "").trim().slice(0, max);

async function sb(path, opts = {}) {
  let r;
  try { r = await fetch(URL_ + path, { ...opts, headers: H(opts.headers) }); }
  catch (e) {
    const c = (e && e.cause && (e.cause.code || e.cause.message)) || "";
    throw new Error(/ENOTFOUND|EAI_AGAIN/.test(c)
      ? `l'adresse SUPABASE_URL « ${URL_} » n'existe pas : recopiez exactement la Project URL (celle de config.js) dans Vercel, puis Redeploy`
      : `impossible de joindre « ${URL_} » (${c || e.message})`);
  }
  const text = await r.text();
  let body = null; try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  return { ok: r.ok, status: r.status, body };
}
const getMember = async (email) => {
  const r = await sb(`/rest/v1/team?select=*&email=eq.${encodeURIComponent(email.toLowerCase())}`);
  return r.ok && Array.isArray(r.body) ? r.body[0] || null : null;
};
async function findUserId(member) {
  if (member.user_id) return member.user_id;
  for (let page = 1; page <= 20; page++) {
    const r = await sb(`/auth/v1/admin/users?page=${page}&per_page=200`);
    const list = (r.body && r.body.users) || [];
    const u = list.find((x) => (x.email || "").toLowerCase() === member.email.toLowerCase());
    if (u) { await sb(`/rest/v1/team?email=eq.${encodeURIComponent(member.email)}`, { method: "PATCH", body: JSON.stringify({ user_id: u.id }) }); return u.id; }
    if (list.length < 200) break;
  }
  return null;
}

async function diagnostic(res) {
  const out = { SUPABASE_URL: URL_ || "(absente)", url_ok: /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(URL_), SUPABASE_SERVICE_KEY: keyKind() };
  out.cle_ok = ["service_role", "secret"].includes(out.SUPABASE_SERVICE_KEY);
  if (out.url_ok && KEY) {
    try { const r = await sb("/auth/v1/admin/users?page=1&per_page=1"); out.test_admin = r.ok ? "OK" : `refusé (${r.status})`; }
    catch (e) { out.test_admin = "connexion impossible : " + e.message; }
    try { const t = await sb("/rest/v1/team?select=email,role,active&limit=50"); out.test_table_team = t.ok ? `OK (${t.body.length} compte(s), admins : ${t.body.filter(x => x.role === "admin").map(x => x.email).join(", ") || "aucun"})` : `refusé (${t.status}) ${JSON.stringify(t.body).slice(0, 160)}`; }
    catch (e) { out.test_table_team = "erreur : " + e.message; }
  }
  out.conseil = !out.url_ok ? "SUPABASE_URL doit être exactement https://xxxx.supabase.co"
    : !out.cle_ok ? `SUPABASE_SERVICE_KEY est une clé « ${out.SUPABASE_SERVICE_KEY} » : il faut la clé service_role (eyJ…, onglet Legacy API Keys) ou secret (sb_secret_…)`
    : String(out.test_admin).startsWith("connexion impossible") ? "Le serveur ne trouve pas votre Supabase : SUPABASE_URL est mal recopiée (comparez avec config.js), puis Redeploy"
    : out.test_admin !== "OK" ? "La clé est refusée par Supabase : recopiez-la avec le bouton Copier, puis Redeploy"
    : !String(out.test_table_team).startsWith("OK") ? "Relancez supabase/schema.sql dans le SQL Editor"
    : "Configuration correcte.";
  return res.status(200).json(out);
}

module.exports = async (req, res) => {
  try { return await handler(req, res); }
  catch (e) { console.error(e); return fail(res, 500, "Erreur interne : " + (e && e.message ? e.message : String(e)) + " — ouvrez /api/users dans le navigateur pour un diagnostic."); }
};

async function handler(req, res) {
  if (req.method === "GET") return diagnostic(res);
  if (req.method !== "POST") return fail(res, 405, "Méthode non autorisée");
  if (!URL_ || !KEY) return fail(res, 500, "Serveur non configuré : ajoutez SUPABASE_URL et SUPABASE_SERVICE_KEY dans Vercel (Settings > Environment Variables), puis redéployez.");

  // 1. Qui appelle ? (jeton de session de l'utilisateur connecté)
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!token) return fail(res, 401, "Non connecté");
  // Vérification du jeton : d'abord avec la clé publique du site (comme le navigateur), sinon avec la clé secrète
  const pub = String(req.headers["x-client-key"] || "").replace(/\s+/g, "");
  let who = null;
  if (/^(sb_publishable_|eyJ)/.test(pub)) who = await sb("/auth/v1/user", { headers: { apikey: pub, Authorization: `Bearer ${token}` } });
  if (!who || !who.ok) who = await sb("/auth/v1/user", { headers: { Authorization: `Bearer ${token}` } });
  if (!who.ok || !who.body || !who.body.email) {
    const m = (who.body && (who.body.msg || who.body.message || who.body.error_description || who.body.error)) || "";
    return fail(res, 401, `Connexion non reconnue par Supabase (${who.status}${m ? " : " + m : ""}). Déconnectez-vous puis reconnectez-vous ; si cela persiste, vérifiez que config.js et Vercel utilisent le même projet Supabase.`);
  }
  const caller = await getMember(who.body.email);
  if (!caller || !caller.active || !["admin", "manager"].includes(caller.role))
    return fail(res, 403, "Seuls l'administrateur et les superviseurs peuvent gérer les comptes.");
  const isAdmin = caller.role === "admin";

  let b = req.body || {};
  if (typeof b === "string") { try { b = JSON.parse(b || "{}"); } catch { return fail(res, 400, "Requête illisible"); } }
  const action = b.action;
  const email = clean(b.email, 200).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail(res, 400, "E-mail invalide");

  // 2. Création d'un compte = création de l'agent
  if (action === "create") {
    const name = clean(b.name, 40), password = String(b.password || ""), role = ROLES.includes(b.role) ? b.role : "agent";
    if (!name) return fail(res, 400, "Nom obligatoire");
    if (password.length < 8) return fail(res, 400, "Mot de passe : 8 caractères minimum");
    if (role !== "agent" && !isAdmin) return fail(res, 403, "Seul l'administrateur peut créer un superviseur ou un administrateur.");
    if (await getMember(email)) return fail(res, 409, "Un compte existe déjà avec cet e-mail.");
    const dup = await sb(`/rest/v1/team?select=email&name=ilike.${encodeURIComponent(name)}`);
    if (dup.ok && dup.body && dup.body.length) return fail(res, 409, "Ce nom est déjà utilisé par un autre agent.");

    const u = await sb("/auth/v1/admin/users", { method: "POST", body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { name } }) });
    if (!u.ok) {
      const msg = (u.body && (u.body.msg || u.body.message || u.body.error_description)) || "";
      if (/already|exists|registered/i.test(msg)) return fail(res, 409, "Cet e-mail a déjà un compte de connexion. Supprimez-le dans Supabase > Authentication > Users, ou utilisez un autre e-mail.");
      return fail(res, 400, "Création refusée par Supabase : " + (msg || u.status));
    }
    const ins = await sb("/rest/v1/team", { method: "POST", headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ email, name, role, active: true, user_id: u.body.id, created_by: caller.email }) });
    if (!ins.ok) { await sb(`/auth/v1/admin/users/${u.body.id}`, { method: "DELETE" }); return fail(res, 500, "Impossible d'enregistrer l'agent : " + JSON.stringify(ins.body)); }
    return res.status(200).json({ ok: true });
  }

  // 3. Actions sur un compte existant
  const target = await getMember(email);
  if (!target) return fail(res, 404, "Compte introuvable");
  if (target.email.toLowerCase() === caller.email.toLowerCase()) return fail(res, 403, "Vous ne pouvez pas modifier votre propre compte ici.");
  if (!isAdmin && target.role !== "agent") return fail(res, 403, "Un superviseur ne peut gérer que des agents.");
  const uid = await findUserId(target);

  if (action === "password") {
    const password = String(b.password || "");
    if (password.length < 8) return fail(res, 400, "Mot de passe : 8 caractères minimum");
    if (!uid) return fail(res, 404, "Compte de connexion introuvable");
    const r = await sb(`/auth/v1/admin/users/${uid}`, { method: "PUT", body: JSON.stringify({ password }) });
    return r.ok ? res.status(200).json({ ok: true }) : fail(res, 400, "Changement refusé par Supabase");
  }
  if (action === "disable" || action === "enable") {
    const on = action === "enable";
    if (uid) await sb(`/auth/v1/admin/users/${uid}`, { method: "PUT", body: JSON.stringify({ ban_duration: on ? "none" : "876000h" }) });
    const r = await sb(`/rest/v1/team?email=eq.${encodeURIComponent(target.email)}`, { method: "PATCH", body: JSON.stringify({ active: on }) });
    return r.ok ? res.status(200).json({ ok: true }) : fail(res, 500, "Mise à jour impossible");
  }
  if (action === "role") {
    if (!isAdmin) return fail(res, 403, "Seul l'administrateur peut changer les rôles.");
    const role = ROLES.includes(b.role) ? b.role : null;
    if (!role) return fail(res, 400, "Rôle inconnu");
    const r = await sb(`/rest/v1/team?email=eq.${encodeURIComponent(target.email)}`, { method: "PATCH", body: JSON.stringify({ role }) });
    return r.ok ? res.status(200).json({ ok: true }) : fail(res, 500, "Mise à jour impossible");
  }
  return fail(res, 400, "Action inconnue");
}
