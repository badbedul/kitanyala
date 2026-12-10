import { createClient } from "npm:@supabase/supabase-js@2";

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const jwtSecret = Deno.env.get("KITA_NYALA_JWT_SECRET") || serviceKey;
if (!supabaseUrl || !serviceKey || !jwtSecret) throw new Error("Supabase environment is not configured.");
const db = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const enc = new TextEncoder();
const dec = new TextDecoder();
const TOKEN_TTL = 7200;
const allowedOrigins = new Set(["https://badbedul.github.io", "http://localhost:5500", "http://127.0.0.1:5500"]);

class ApiError extends Error {
  constructor(status, code, message, details = []) { super(message); this.status = status; this.code = code; this.details = details; }
}
function base64Url(bytes) {
  let raw = ""; for (const value of bytes) raw += String.fromCharCode(value);
  return btoa(raw).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/g, "");
}
function fromBase64Url(value) {
  const normal = value.replaceAll("-", "+").replaceAll("_", "/");
  const raw = atob(normal + "=".repeat((4 - normal.length % 4) % 4));
  return Uint8Array.from(raw, char => char.charCodeAt(0));
}
async function key() {
  return crypto.subtle.importKey("raw", enc.encode(jwtSecret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
async function signToken(user) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(enc.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const payload = base64Url(enc.encode(JSON.stringify({ sub: user.id, role: user.role, iat: now, exp: now + TOKEN_TTL, jti: crypto.randomUUID() })));
  const input = header + "." + payload;
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await key(), enc.encode(input)));
  return input + "." + base64Url(sig);
}
async function readToken(token) {
  const parts = token.split(".");
  if (parts.length !== 3) throw new ApiError(401, "UNAUTHENTICATED", "Sesi tidak valid.");
  const valid = await crypto.subtle.verify("HMAC", await key(), fromBase64Url(parts[2]), enc.encode(parts[0] + "." + parts[1]));
  if (!valid) throw new ApiError(401, "UNAUTHENTICATED", "Sesi tidak valid.");
  const claims = JSON.parse(dec.decode(fromBase64Url(parts[1])));
  if (!claims.sub || !claims.jti || !claims.exp || claims.exp <= Math.floor(Date.now() / 1000)) {
    throw new ApiError(401, "UNAUTHENTICATED", "Sesi telah berakhir. Silakan masuk kembali.");
  }
  return claims;
}
function toHex(bytes) { return [...bytes].map(x => x.toString(16).padStart(2, "0")).join(""); }
function fromHex(value) { return Uint8Array.from(value.match(/.{2}/g) || [], x => parseInt(x, 16)); }
async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const passwordKey = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const result = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 310000, hash: "SHA-256" }, passwordKey, 256);
  return "pbkdf2-sha256$310000$" + toHex(salt) + "$" + toHex(new Uint8Array(result));
}
async function verifyPassword(password, stored) {
  const parts = String(stored || "").split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2-sha256" || parts[1] !== "310000") return false;
  const passwordKey = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const result = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", salt: fromHex(parts[2]), iterations: 310000, hash: "SHA-256" }, passwordKey, 256));
  const expected = fromHex(parts[3]);
  if (result.length !== expected.length) return false;
  let diff = 0; for (let i = 0; i < result.length; i++) diff |= result[i] ^ expected[i];
  return diff === 0;
}
function cors(req) {
  const origin = req.headers.get("origin") || "";
  return {
    "Access-Control-Allow-Origin": allowedOrigins.has(origin) ? origin : "https://badbedul.github.io",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-requested-with",
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, OPTIONS",
    "Vary": "Origin"
  };
}
function json(req, status, body) {
  return new Response(JSON.stringify(body), {
    status, headers: { ...cors(req), "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}
function success(data, message = "OK") { return { success: true, data, message }; }
function failure(status, code, message, details = []) {
  return { success: false, error: { code, message, details } };
}
async function body(req) {
  try { return await req.json(); }
  catch { throw new ApiError(400, "INVALID_JSON", "Isi request bukan JSON yang valid."); }
}
function clean(value, max = 500) { return typeof value === "string" ? value.trim().slice(0, max) : ""; }
function isObject(value) { return !!value && typeof value === "object" && !Array.isArray(value); }
function safeObject(value) {
  if (!isObject(value)) throw new ApiError(422, "VALIDATION_ERROR", "Konfigurasi harus berupa object JSON.");
  const content = JSON.stringify(value);
  if (content.length > 30000 || /<script|javascript:|<iframe|onerror\s*=/i.test(content)) {
    throw new ApiError(422, "UNSAFE_CONFIG", "HTML/script tidak diperbolehkan dalam konfigurasi.");
  }
  return value;
}
function pager(url) {
  const page = Math.max(1, Number(url.searchParams.get("page") || 1));
  const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") || 20)));
  return { page, limit, from: (page - 1) * limit, to: page * limit - 1 };
}
function safeUser(user) {
  return { id: user.id, name: user.name, email: user.email, phone: user.phone, role: user.role, status: user.status, created_at: user.created_at };
}
async function rateLimit(bucket, req, maxCount, windowSeconds) {
  const ip = clean(req.headers.get("cf-connecting-ip") || (req.headers.get("x-forwarded-for") || "").split(",")[0], 80);
  if (!ip) throw new ApiError(429, "RATE_LIMITED", "Request tidak dapat divalidasi. Coba lagi nanti.");
  const since = new Date(Date.now() - windowSeconds * 1000).toISOString();
  const { count, error } = await db.from("audit_logs").select("id", { count:"exact", head:true })
    .eq("action", "RATE_LIMIT_BUCKET").eq("ip_address", ip)
    .contains("new_data", { bucket }).gte("created_at", since);
  if (error) throw error;
  if ((count || 0) >= maxCount) throw new ApiError(429, "RATE_LIMITED", "Terlalu banyak permintaan. Silakan coba lagi setelah beberapa saat.");
  await audit(null, "RATE_LIMIT_BUCKET", "rate_limit", null, null, { bucket }, req);
}
async function audit(userId, action, entityType, entityId, oldData, newData, req) {
  const ip = clean(req.headers.get("cf-connecting-ip") || (req.headers.get("x-forwarded-for") || "").split(",")[0], 80);
  const { error } = await db.from("audit_logs").insert({
    user_id: userId, action, entity_type: entityType, entity_id: entityId,
    old_data: oldData || null, new_data: newData || null,
    ip_address: ip || null, user_agent: req.headers.get("user-agent")
  });
  if (error) console.error("Audit insert failed", error.message);
}
async function principal(req) {
  const authorization = req.headers.get("authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token) throw new ApiError(401, "UNAUTHENTICATED", "Silakan masuk terlebih dahulu.");
  const claims = await readToken(token);
  const { data: user, error } = await db.from("users")
    .select("id,name,email,phone,role,status,created_at").eq("id", claims.sub).maybeSingle();
  if (error || !user || user.status !== "ACTIVE") throw new ApiError(401, "UNAUTHENTICATED", "Akun tidak aktif atau sesi tidak berlaku.");
  const { data: revoked } = await db.from("audit_logs").select("id").eq("user_id", user.id)
    .eq("action", "AUTH_TOKEN_REVOKED").contains("new_data", { jti: claims.jti }).limit(1);
  if (revoked && revoked.length) throw new ApiError(401, "UNAUTHENTICATED", "Sesi telah diakhiri.");
  return { ...user, jti: claims.jti, token_exp: claims.exp };
}
function adminOnly(user) {
  if (!user || user.role !== "ADMIN") throw new ApiError(403, "FORBIDDEN", "Akses ini hanya tersedia untuk admin.");
}
async function listRows(table, url, statuses = null) {
  const { page, limit, from, to } = pager(url);
  let query = db.from(table).select("*", { count: "exact" }).order("created_at", { ascending: false });
  if (statuses) query = query.in("status", statuses);
  const q = clean(url.searchParams.get("q"), 100);
  if (q && ["programs", "campaigns", "activities", "articles"].includes(table)) query = query.ilike("title", "%" + q + "%");
  const { data, count, error } = await query.range(from, to);
  if (error) throw error;
  return { data: data || [], meta: { page, limit, total: count || 0, total_pages: Math.ceil((count || 0) / limit) } };
}
async function siteConfig() {
  const { data: themes, error } = await db.from("themes").select("id,name,version,status,published_at")
    .eq("status", "PUBLISHED").order("version", { ascending: false }).limit(1);
  if (error) throw error;
  const theme = themes && themes.length ? themes[0] : null;
  let settings = {};
  if (theme) {
    const { data, error: settingError } = await db.from("theme_settings").select("setting_key,setting_value").eq("theme_id", theme.id);
    if (settingError) throw settingError;
    settings = Object.fromEntries((data || []).map(row => [row.setting_key, row.setting_value]));
  }
  const { data: pages, error: pagesError } = await db.from("page_settings").select("page_key,settings");
  if (pagesError) throw pagesError;
  return {
    theme: theme ? { ...theme, settings } : { name:"Kita Nyala", version:0, settings:{ colors:{ primary:"#127C2A", dark:"#123F2A", pale:"#E4EADF", text:"#1E3026", muted:"#68746B" } } },
    pages: Object.fromEntries((pages || []).map(row => [row.page_key, row.settings]))
  };
}
async function overview() {
  const count = async (table, status = null) => {
    let query = db.from(table).select("id", { count:"exact", head:true });
    if (status) query = query.eq("status", status);
    const { count: total, error } = await query;
    if (error) throw error;
    return total || 0;
  };
  const values = await Promise.all([
    count("users"), count("volunteer_profiles"), count("programs"), count("campaigns"),
    count("activities"), count("donations"), count("donations", "PAYMENT_SUBMITTED"),
    count("applications"), count("applications", "PENDING")
  ]);
  const { data: metrics, error } = await db.from("program_impact_metrics").select("verified_amount_collected");
  if (error) throw error;
  const totalVerified = (metrics || []).reduce((sum, row) => sum + Number(row.verified_amount_collected || 0), 0);
  return { users:values[0], volunteers:values[1], programs:values[2], campaigns:values[3], activities:values[4],
    donations:values[5], pendingDonations:values[6], applications:values[7], pendingApplications:values[8],
    verifiedAmountCollected:totalVerified };
}
const resourceConfig = {
  programs: { fields:["title","slug","description","category","location","beneficiary","start_date","end_date","cover_image_url"], required:["title","slug","description"] },
  campaigns: { fields:["program_id","title","slug","description","target_amount","start_date","end_date"], required:["program_id","title","slug","description","target_amount"] },
  activities: { fields:["program_id","title","description","location","start_at","end_at","quota"], required:["program_id","title","description","start_at","end_at"] },
  articles: { fields:["title","slug","excerpt","content","cover_image_url","category","program_id"], required:["title","slug","content"] }
};
const transitionConfig = {
  programs:{publish:["DRAFT","PUBLISHED"],activate:["PUBLISHED","ACTIVE"],complete:["ACTIVE","COMPLETED"],close:["PUBLISHED","CLOSED","ACTIVE","CLOSED","COMPLETED","CLOSED"]},
  campaigns:{publish:["DRAFT","PUBLISHED"],activate:["PUBLISHED","ACTIVE"],complete:["ACTIVE","COMPLETED"],close:["PUBLISHED","CLOSED","ACTIVE","CLOSED","COMPLETED","CLOSED"]},
  activities:{publish:["DRAFT","PUBLISHED"],activate:["PUBLISHED","ACTIVE"],close:["PUBLISHED","CLOSED","ACTIVE","CLOSED","FULL","CLOSED"]},
  articles:{publish:["DRAFT","PUBLISHED"],archive:["PUBLISHED","ARCHIVED"]}
};
async function adminResource(req, url, user, parts) {
  const resource = parts[2], id = parts[3], action = parts[4], config = resourceConfig[resource];
  if (!config) throw new ApiError(404, "NOT_FOUND", "Modul tidak ditemukan.");
  if (!id && req.method === "GET") return await listRows(resource, url);
  if (!id && req.method === "POST") {
    const input = await body(req), row = {};
    for (const field of config.required) if (input[field] === undefined || input[field] === null || input[field] === "") throw new ApiError(422, "VALIDATION_ERROR", "Field " + field + " wajib diisi.");
    for (const field of config.fields) if (input[field] !== undefined) row[field] = input[field];
    row.status = "DRAFT";
    if (resource === "programs") row.created_by = user.id;
    if (resource === "articles") row.author_id = user.id;
    const { data, error } = await db.from(resource).insert(row).select("*").single();
    if (error) throw error;
    await audit(user.id, resource.toUpperCase() + "_CREATED", resource, data.id, null, data, req);
    return data;
  }
  if (id && action && req.method === "POST") {
    const spec = transitionConfig[resource] && transitionConfig[resource][action];
    if (!spec) throw new ApiError(404, "NOT_FOUND", "Aksi tidak ditemukan.");
    const from = spec.filter((value, index) => index % 2 === 0);
    const to = spec.filter((value, index) => index % 2 === 1)[0];
    const { data: old, error: oldError } = await db.from(resource).select("*").eq("id", id).maybeSingle();
    if (oldError) throw oldError;
    if (!old) throw new ApiError(404, "NOT_FOUND", "Data tidak ditemukan.");
    if (!from.includes(old.status)) throw new ApiError(409, "INVALID_STATUS_TRANSITION", "Perubahan status tidak diperbolehkan.");
    const patch = { status:to };
    if (resource === "articles" && action === "publish") patch.published_at = new Date().toISOString();
    const { data, error } = await db.from(resource).update(patch).eq("id", id).select("*").single();
    if (error) throw error;
    await audit(user.id, resource.toUpperCase() + "_" + action.toUpperCase(), resource, id, old, data, req);
    return data;
  }
  if (id && req.method === "PATCH") {
    const input = await body(req), patch = {};
    for (const field of config.fields) if (input[field] !== undefined) patch[field] = input[field];
    if (!Object.keys(patch).length) throw new ApiError(422, "VALIDATION_ERROR", "Tidak ada field yang dapat diperbarui.");
    const { data: old, error: oldError } = await db.from(resource).select("*").eq("id", id).maybeSingle();
    if (oldError) throw oldError;
    if (!old) throw new ApiError(404, "NOT_FOUND", "Data tidak ditemukan.");
    const { data, error } = await db.from(resource).update(patch).eq("id", id).select("*").single();
    if (error) throw error;
    await audit(user.id, resource.toUpperCase() + "_UPDATED", resource, id, old, data, req);
    return data;
  }
  throw new ApiError(405, "METHOD_NOT_ALLOWED", "Metode tidak diizinkan.");
}
async function route(req) {
  if (req.method === "OPTIONS") return new Response("ok", { status:204, headers:cors(req) });
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/functions\/v1\/kn-api/, "").replace(/\/+$/, "") || "/";
  if (path === "/health" && req.method === "GET") return json(req, 200, success({ service:"Kita Nyala API", status:"ready", version:"1.0.0" }));
  if (path === "/api/auth/register" && req.method === "POST") {
    await rateLimit("REGISTER", req, 5, 3600);
    const input = await body(req);
    const name = clean(input.name, 150), email = clean(input.email, 255).toLowerCase();
    const password = typeof input.password === "string" ? input.password : "";
    if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 10 || password.length > 128 ||
        password !== input.password_confirmation || input.terms_accepted !== true) {
      throw new ApiError(422, "VALIDATION_ERROR", "Nama, email, kata sandi minimal 10 karakter, konfirmasi, dan persetujuan wajib valid.");
    }
    const password_hash = await hashPassword(password);
    const { data, error } = await db.from("users").insert({
      name, email, phone:clean(input.phone, 30) || null, password_hash
    }).select("id,name,email,phone,role,status,created_at").single();
    if (error && error.code === "23505") throw new ApiError(409, "EMAIL_ALREADY_REGISTERED", "Email sudah terdaftar.");
    if (error) throw error;
    await audit(data.id, "USER_REGISTERED", "user", data.id, null,
      { terms_accepted:true, terms_version:clean(input.terms_version, 30) || "V1", privacy_version:clean(input.privacy_version, 30) || "V1" }, req);
    return json(req, 201, success({ user:safeUser(data), access_token:await signToken(data), token_type:"Bearer", expires_in:TOKEN_TTL }, "Akun berhasil dibuat."));
  }
  if (path === "/api/auth/login" && req.method === "POST") {
    await rateLimit("LOGIN", req, 15, 900);
    const input = await body(req), email = clean(input.email, 255).toLowerCase();
    const { data: user, error } = await db.from("users").select("*").eq("email", email).maybeSingle();
    if (error) throw error;
    if (!user || user.status !== "ACTIVE" || !(await verifyPassword(String(input.password || ""), user.password_hash))) {
      throw new ApiError(401, "INVALID_CREDENTIALS", "Email atau kata sandi tidak sesuai.");
    }
    const token = await signToken(user);
    await audit(user.id, "AUTH_LOGIN", "user", user.id, null, { email }, req);
    return json(req, 200, success({ user:safeUser(user), access_token:token, token_type:"Bearer", expires_in:TOKEN_TTL }, "Berhasil masuk."));
  }
  if (path === "/api/site-config" && req.method === "GET") return json(req, 200, success(await siteConfig()));

  const needsPrincipal = path.startsWith("/api/admin/") || path.startsWith("/api/me/") || path === "/api/auth/me" || path === "/api/auth/logout" || /^\/api\/activities\/[0-9a-f-]+\/applications$/i.test(path);
  const user = needsPrincipal ? await principal(req) : null;
  if (path === "/api/auth/me" && req.method === "GET") return json(req, 200, success({ user:safeUser(user) }));
  if (path === "/api/auth/logout" && req.method === "POST") {
    await audit(user.id, "AUTH_TOKEN_REVOKED", "auth_session", user.id, null, { jti:user.jti, expires_at:user.token_exp }, req);
    return json(req, 200, success(null, "Sesi diakhiri."));
  }
  if (path === "/api/programs" && req.method === "GET") {
    const result = await listRows("programs", url, ["PUBLISHED", "ACTIVE", "COMPLETED"]);
    const ids = result.data.map(x => x.id);
    if (ids.length) {
      const [metricsResult, campaignsResult] = await Promise.all([
        db.from("program_impact_metrics").select("*").in("program_id", ids),
        db.from("campaigns").select("id,program_id,title,slug,target_amount,status").in("program_id", ids)
      ]);
      if (metricsResult.error) throw metricsResult.error;
      if (campaignsResult.error) throw campaignsResult.error;
      const map = new Map((metricsResult.data || []).map(x => [x.program_id, x]));
      const campaignMap = new Map();
      for (const campaign of campaignsResult.data || []) {
        const list = campaignMap.get(campaign.program_id) || [];
        if (["PUBLISHED", "ACTIVE", "COMPLETED"].includes(campaign.status)) list.push(campaign);
        campaignMap.set(campaign.program_id, list);
      }
      result.data = result.data.map(x => ({ ...x, impact:map.get(x.id) || null, campaigns:campaignMap.get(x.id) || [] }));
    }
    return json(req, 200, success(result));
  }
  if (path === "/api/campaigns" && req.method === "GET") {
    const result = await listRows("campaigns", url, ["PUBLISHED", "ACTIVE", "COMPLETED"]);
    const ids = result.data.map(x => x.id);
    if (ids.length) {
      const { data: metrics, error } = await db.from("campaign_donation_metrics").select("*").in("campaign_id", ids);
      if (error) throw error;
      const map = new Map((metrics || []).map(x => [x.campaign_id, x]));
      result.data = result.data.map(x => ({ ...x, metrics:map.get(x.id) || null }));
    }
    return json(req, 200, success(result));
  }
  if (path === "/api/activities" && req.method === "GET") return json(req, 200, success(await listRows("activities", url, ["PUBLISHED", "ACTIVE", "FULL", "COMPLETED"])));
  if (path === "/api/articles" && req.method === "GET") return json(req, 200, success(await listRows("articles", url, ["PUBLISHED"])));
  if (path === "/api/skills" && req.method === "GET") {
    const { data, error } = await db.from("skills").select("id,name,slug,description").eq("is_active", true).order("name");
    if (error) throw error; return json(req, 200, success(data || []));
  }
  if (path === "/api/interests" && req.method === "GET") {
    const { data, error } = await db.from("interests").select("id,name,slug,description").eq("is_active", true).order("name");
    if (error) throw error; return json(req, 200, success(data || []));
  }

  if (path.startsWith("/api/admin/")) {
    adminOnly(user);
    if (path === "/api/admin/overview" && req.method === "GET") return json(req, 200, success(await overview()));
    if (path === "/api/admin/themes" && req.method === "GET") {
      const { data, error } = await db.from("themes").select("*").order("version", { ascending:false });
      if (error) throw error; return json(req, 200, success(data || []));
    }
    if (path === "/api/admin/themes" && req.method === "POST") {
      const input = await body(req);
      const { data: prior } = await db.from("themes").select("version").order("version", { ascending:false }).limit(1);
      const version = ((prior && prior[0] && prior[0].version) || 0) + 1;
      const { data, error } = await db.from("themes").insert({ name:clean(input.name,100) || "Kita Nyala", version, status:"DRAFT", created_by:user.id }).select("*").single();
      if (error) throw error;
      await audit(user.id, "THEME_CREATED", "theme", data.id, null, data, req);
      return json(req, 201, success(data));
    }
    const themeMatch = path.match(/^\/api\/admin\/themes\/([0-9a-f-]+)(?:\/(settings|publish))?$/i);
    if (themeMatch) {
      const id = themeMatch[1], action = themeMatch[2];
      if (action === "settings" && req.method === "PUT") {
        const input = await body(req);
        if (!isObject(input.settings)) throw new ApiError(422, "VALIDATION_ERROR", "Settings harus berupa object.");
        const allowed = new Set(["brand","colors","typography","layout","components","navigation","footer"]);
        const rows = [];
        for (const [setting_key, setting_value] of Object.entries(input.settings)) {
          if (!allowed.has(setting_key)) throw new ApiError(422, "INVALID_SETTING_KEY", "Key tema tidak diizinkan.");
          rows.push({ theme_id:id, setting_key, setting_value:safeObject(setting_value) });
        }
        const { data: oldRows, error: oldError } = await db.from("theme_settings").select("*").eq("theme_id", id);
        if (oldError) throw oldError;
        const { error } = await db.from("theme_settings").upsert(rows, { onConflict:"theme_id,setting_key" });
        if (error) throw error;
        await audit(user.id, "THEME_SETTINGS_UPDATED", "theme", id, oldRows || [], rows, req);
        return json(req, 200, success({ saved:rows.length }));
      }
      if (action === "publish" && req.method === "POST") {
        const { data, error } = await db.rpc("kn_publish_theme", { p_theme_id:id, p_user_id:user.id });
        if (error) throw error;
        return json(req, 200, success({ theme_id:data }, "Tema dipublikasikan."));
      }
      if (!action && req.method === "GET") {
        const { data: theme, error } = await db.from("themes").select("*").eq("id", id).maybeSingle();
        if (error) throw error; if (!theme) throw new ApiError(404, "NOT_FOUND", "Tema tidak ditemukan.");
        const { data: settings, error: settingError } = await db.from("theme_settings").select("setting_key,setting_value").eq("theme_id", id);
        if (settingError) throw settingError;
        return json(req, 200, success({ ...theme, settings:Object.fromEntries((settings || []).map(x => [x.setting_key,x.setting_value])) }));
      }
    }
    if (path === "/api/admin/page-settings" && req.method === "GET") {
      const { data, error } = await db.from("page_settings").select("*").order("page_key");
      if (error) throw error; return json(req, 200, success(data || []));
    }
    const pageMatch = path.match(/^\/api\/admin\/page-settings\/([a-z0-9_-]+)$/i);
    if (pageMatch && req.method === "PUT") {
      const keyName = pageMatch[1], input = await body(req), settings = safeObject(input.settings);
      const allowedPages = new Set(["homepage","about","program","donation","volunteer","activities","stories","dashboard"]);
      if (!allowedPages.has(keyName)) throw new ApiError(422, "INVALID_PAGE_KEY", "Page key tidak dikenal.");
      const { data: old } = await db.from("page_settings").select("*").eq("page_key",keyName).maybeSingle();
      const { data, error } = await db.from("page_settings").upsert({ page_key:keyName,settings,updated_by:user.id },{ onConflict:"page_key" }).select("*").single();
      if (error) throw error;
      await audit(user.id, "PAGE_SETTINGS_UPDATED", "page_settings", data.id, old || null, data, req);
      return json(req, 200, success(data));
    }
    const parts = path.split("/").filter(Boolean);
    if (parts[2] && resourceConfig[parts[2]]) return json(req, 200, success(await adminResource(req,url,user,parts)));
    if (path === "/api/admin/users" && req.method === "GET") {
      const { page,limit,from,to } = pager(url);
      const { data,count,error } = await db.from("users").select("id,name,email,phone,role,status,created_at",{count:"exact"}).order("created_at",{ascending:false}).range(from,to);
      if (error) throw error;
      return json(req,200,success({data:data||[],meta:{page,limit,total:count||0,total_pages:Math.ceil((count||0)/limit)}}));
    }
    if (path === "/api/admin/donations" && req.method === "GET") {
      const result = await listRows("donations",url);
      const ids = result.data.map(row => row.id);
      const { data: payments, error } = ids.length
        ? await db.from("payments").select("id,donation_id,method,reference,proof_url,submitted_at,verified_at,status").in("donation_id",ids)
        : { data:[], error:null };
      if (error) throw error;
      const map = new Map((payments || []).map(row => [row.donation_id,row]));
      result.data = result.data.map(row => ({...row,payment:map.get(row.id)||null}));
      return json(req,200,success(result));
    }
    if (path === "/api/admin/applications" && req.method === "GET") {
      const result = await listRows("applications",url);
      const volunteerIds = [...new Set(result.data.map(row => row.volunteer_id))];
      const activityIds = [...new Set(result.data.map(row => row.activity_id))];
      const [profileResult, activityResult] = await Promise.all([
        volunteerIds.length ? db.from("volunteer_profiles").select("id,user_id,city").in("id",volunteerIds) : Promise.resolve({data:[],error:null}),
        activityIds.length ? db.from("activities").select("id,title,location,start_at,end_at,program_id").in("id",activityIds) : Promise.resolve({data:[],error:null})
      ]);
      if (profileResult.error) throw profileResult.error;
      if (activityResult.error) throw activityResult.error;
      const userIds = [...new Set((profileResult.data || []).map(row => row.user_id))];
      const {data: users, error: userError} = userIds.length
        ? await db.from("users").select("id,name,email,phone").in("id",userIds)
        : {data:[],error:null};
      if (userError) throw userError;
      const profilesById = new Map((profileResult.data || []).map(row => [row.id,row]));
      const activitiesById = new Map((activityResult.data || []).map(row => [row.id,row]));
      const usersById = new Map((users || []).map(row => [row.id,row]));
      result.data = result.data.map(row => {
        const profile = profilesById.get(row.volunteer_id);
        return {...row,volunteer:profile?{...profile,user:usersById.get(profile.user_id)||null}:null,activity:activitiesById.get(row.activity_id)||null};
      });
      return json(req,200,success(result));
    }
    if (path === "/api/admin/audit-logs" && req.method === "GET") {
      const { page,limit,from,to } = pager(url);
      const { data,count,error } = await db.from("audit_logs").select("*",{count:"exact"}).order("created_at",{ascending:false}).range(from,to);
      if (error) throw error;
      return json(req,200,success({data:data||[],meta:{page,limit,total:count||0,total_pages:Math.ceil((count||0)/limit)}}));
    }
    const donationAction = path.match(/^\/api\/admin\/donations\/([0-9a-f-]+)\/(verify|reject)$/i);
    if (donationAction && req.method === "POST") {
      const input = await body(req);
      const { error } = donationAction[2] === "verify"
        ? await db.rpc("kn_verify_donation",{p_donation_id:donationAction[1],p_admin_id:user.id})
        : await db.rpc("kn_reject_donation",{p_donation_id:donationAction[1],p_admin_id:user.id,p_reason:clean(input.reason,1000)});
      if (error) throw error;
      return json(req,200,success({donation_id:donationAction[1]}));
    }
    const appAction = path.match(/^\/api\/admin\/applications\/([0-9a-f-]+)\/(approve|reject|complete|attendance)$/i);
    if (appAction && req.method !== "GET") {
      const input = await body(req); let result;
      if (appAction[2] === "approve" || appAction[2] === "reject") {
        const { data,error } = await db.rpc("kn_review_application",{p_application_id:appAction[1],p_admin_id:user.id,p_action:appAction[2] === "approve" ? "APPROVED" : "REJECTED",p_notes:clean(input.notes,1000)||null});
        if (error) throw error; result = data;
      } else if (appAction[2] === "complete") {
        const { data,error } = await db.rpc("kn_complete_application",{p_application_id:appAction[1],p_admin_id:user.id});
        if (error) throw error; result = data;
      } else {
        const { data,error } = await db.rpc("kn_set_attendance",{p_application_id:appAction[1],p_admin_id:user.id,p_status:input.status,p_check_in:input.check_in_at||null,p_check_out:input.check_out_at||null});
        if (error) throw error; result = data;
      }
      return json(req,200,success(result));
    }
    throw new ApiError(404,"NOT_FOUND","Endpoint admin tidak ditemukan.");
  }

  if (path === "/api/me/profile" && req.method === "GET") return json(req,200,success(safeUser(user)));
  if (path === "/api/me/profile" && req.method === "PATCH") {
    const input = await body(req), patch = {};
    if (input.name !== undefined) patch.name = clean(input.name,150);
    if (input.phone !== undefined) patch.phone = clean(input.phone,30) || null;
    const { data,error } = await db.from("users").update(patch).eq("id",user.id).select("id,name,email,phone,role,status,created_at").single();
    if (error) throw error;
    await audit(user.id,"PROFILE_UPDATED","user",user.id,null,data,req);
    return json(req,200,success(data));
  }
  if (path === "/api/me/volunteer-profile" && req.method === "GET") {
    const { data,error } = await db.from("volunteer_profiles").select("*").eq("user_id",user.id).maybeSingle();
    if (error) throw error; return json(req,200,success(data));
  }
  if (path === "/api/me/volunteer-profile" && req.method === "POST") {
    const input = await body(req);
    const { data,error } = await db.from("volunteer_profiles").insert({user_id:user.id,bio:clean(input.bio,2000)||null,city:clean(input.city,100)||null,availability:clean(input.availability,500)||null,birth_date:input.birth_date||null,gender:clean(input.gender,30)||null}).select("*").single();
    if (error && error.code === "23505") throw new ApiError(409,"VOLUNTEER_PROFILE_EXISTS","Profil relawan sudah dibuat.");
    if (error) throw error;
    let created = data;
    const complete = Boolean(data.bio && data.bio.trim().length >= 20 && data.city && data.birth_date && data.availability);
    if (complete) {
      const { data: promoted, error: promoteError } = await db.from("volunteer_profiles").update({status:"PROFILE_COMPLETE"}).eq("id",data.id).select("*").single();
      if (promoteError) throw promoteError;
      created = promoted;
    }
    await audit(user.id,"VOLUNTEER_PROFILE_CREATED","volunteer_profile",created.id,null,created,req);
    return json(req,201,success(created,complete?"Profil relawan lengkap. Kamu sudah dapat mendaftar kegiatan.":"Profil dibuat. Lengkapi data wajib untuk dapat mendaftar kegiatan."));
  }
  if (path === "/api/me/volunteer-profile" && req.method === "PATCH") {
    const input = await body(req), patch = {};
    for (const field of ["bio","photo_url","city","gender","birth_date","availability"]) if (input[field] !== undefined) patch[field] = input[field];
    const { data: prior, error: priorError } = await db.from("volunteer_profiles").select("*").eq("user_id",user.id).maybeSingle();
    if (priorError) throw priorError;
    if (!prior) throw new ApiError(404,"VOLUNTEER_PROFILE_NOT_FOUND","Buat profil relawan terlebih dahulu.");
    const { data: updated, error } = await db.from("volunteer_profiles").update(patch).eq("user_id",user.id).select("*").single();
    if (error) throw error;
    const complete = Boolean(updated.bio && updated.bio.trim().length >= 20 && updated.city && updated.birth_date && updated.availability);
    let result = updated;
    if (complete && updated.status === "REGISTERED") {
      const { data: promoted, error: promoteError } = await db.from("volunteer_profiles").update({status:"PROFILE_COMPLETE"}).eq("id",updated.id).select("*").single();
      if (promoteError) throw promoteError;
      result = promoted;
    }
    await audit(user.id,"VOLUNTEER_PROFILE_UPDATED","volunteer_profile",result.id,prior,result,req);
    return json(req,200,success(result,complete?"Profil relawan lengkap. Kamu sudah dapat mendaftar kegiatan.":"Profil disimpan. Lengkapi biodata, kota, tanggal lahir, dan ketersediaan."));
  }
  if (path === "/api/me/donations" && req.method === "GET") {
    const { data,error } = await db.from("donations").select("id,campaign_id,donor_name,amount,anonymous,status,created_at,verified_at").eq("user_id",user.id).order("created_at",{ascending:false});
    if (error) throw error; return json(req,200,success(data||[]));
  }
  if (path === "/api/me/applications" && req.method === "GET") {
    const { data:profile,error:profileError } = await db.from("volunteer_profiles").select("id").eq("user_id",user.id).maybeSingle();
    if (profileError) throw profileError;
    if (!profile) return json(req,200,success([]));
    const { data,error } = await db.from("applications").select("*,activities(title,location,start_at,end_at,program_id)").eq("volunteer_id",profile.id).order("applied_at",{ascending:false});
    if (error) throw error; return json(req,200,success(data||[]));
  }
  const applyMatch = path.match(/^\/api\/activities\/([0-9a-f-]+)\/applications$/i);
  if (applyMatch && req.method === "POST") {
    const { data:profile,error:profileError } = await db.from("volunteer_profiles").select("id,status").eq("user_id",user.id).maybeSingle();
    if (profileError) throw profileError;
    if (!profile || !["PROFILE_COMPLETE","ACTIVE"].includes(profile.status)) throw new ApiError(422,"VOLUNTEER_PROFILE_REQUIRED","Lengkapi profil relawan sebelum mendaftar.");
    const { data:activity,error:activityError } = await db.from("activities").select("id,status").eq("id",applyMatch[1]).maybeSingle();
    if (activityError) throw activityError;
    if (!activity || !["PUBLISHED","ACTIVE"].includes(activity.status)) throw new ApiError(409,"ACTIVITY_NOT_OPEN","Kegiatan belum membuka pendaftaran.");
    const { data,error } = await db.from("applications").insert({activity_id:activity.id,volunteer_id:profile.id}).select("*").single();
    if (error && error.code === "23505") throw new ApiError(409,"DUPLICATE_APPLICATION","Kamu sudah mendaftar untuk kegiatan ini.");
    if (error) throw error;
    await audit(user.id,"APPLICATION_SUBMITTED","application",data.id,null,data,req);
    return json(req,201,success(data));
  }
  if (path === "/api/donations" && req.method === "POST") {
    await rateLimit("DONATION_CREATE", req, 10, 3600);
    const input = await body(req);
    let userId = null;
    const bearer = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i,"");
    if (bearer) userId = (await readToken(bearer)).sub;
    const { data,error } = await db.rpc("kn_create_donation",{
      p_campaign_id:input.campaign_id,p_user_id:userId,p_donor_name:clean(input.donor_name,150),
      p_donor_email:clean(input.donor_email,255)||null,p_donor_phone:clean(input.donor_phone,30)||null,
      p_amount:Number(input.amount),p_anonymous:Boolean(input.anonymous),p_method:clean(input.method,50)||"MANUAL"
    });
    if (error) throw error; return json(req,201,success(data,"Donasi dibuat. Lanjutkan ke pembayaran."));
  }
  const paymentMatch = path.match(/^\/api\/donations\/([0-9a-f-]+)\/payment$/i);
  if (paymentMatch && req.method === "POST") {
    await rateLimit("DONATION_PAYMENT", req, 15, 3600);
    const input = await body(req);
    const { error } = await db.rpc("kn_submit_donation_payment",{p_donation_id:paymentMatch[1],p_proof_ref:clean(input.proof_ref,300),p_reference:clean(input.reference,200)||null});
    if (error) throw error; return json(req,200,success({donation_id:paymentMatch[1],status:"PAYMENT_SUBMITTED"}));
  }
  const donationMatch = path.match(/^\/api\/donations\/([0-9a-f-]+)$/i);
  if (donationMatch && req.method === "GET") {
    await rateLimit("DONATION_STATUS", req, 30, 3600);
    const { data,error } = await db.from("donations").select("id,campaign_id,amount,anonymous,status,created_at,verified_at").eq("id",donationMatch[1]).maybeSingle();
    if (error) throw error; if (!data) throw new ApiError(404,"NOT_FOUND","Donasi tidak ditemukan.");
    return json(req,200,success(data));
  }
  throw new ApiError(404,"NOT_FOUND","Endpoint tidak ditemukan.");
}
Deno.serve(async req => {
  try { return await route(req); }
  catch (error) {
    if (error instanceof ApiError) return json(req,error.status,failure(error.status,error.code,error.message,error.details));
    const statusMap = {
      "23505":[409,"CONFLICT","Data sudah ada atau duplikat."],
      "23503":[422,"REFERENCE_NOT_FOUND","Data terkait tidak ditemukan."],
      "23514":[422,"VALIDATION_ERROR","Data tidak memenuhi aturan."],
      "P0001":[409,"BUSINESS_RULE_VIOLATION","Perubahan tidak dapat dilakukan karena aturan bisnis."],
      "P0002":[404,"NOT_FOUND","Data tidak ditemukan."],
      "22023":[422,"VALIDATION_ERROR","Data yang dikirim tidak valid."]
    };
    const mapped = statusMap[error && error.code];
    if (mapped) return json(req,mapped[0],failure(mapped[0],mapped[1],mapped[2]));
    console.error("Kita Nyala API error:",error);
    return json(req,500,failure(500,"INTERNAL_ERROR","Terjadi kesalahan pada server."));
  }
});
