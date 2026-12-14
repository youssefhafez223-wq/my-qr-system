import { DurableObject } from "cloudflare:workers";

export class LoginRateLimiter extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS login_state (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          failed_attempts INTEGER NOT NULL DEFAULT 0,
          locked_until INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS feedback_rate_state (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          window_started INTEGER NOT NULL,
          attempts INTEGER NOT NULL DEFAULT 0
        )
      `);
    });
  }

  async checkFeedback() {
    const now = Date.now();
    const windowMs = 10 * 60 * 1000;
    const maxAttempts = 20;
    const rows = this.ctx.storage.sql.exec(
      "SELECT window_started, attempts FROM feedback_rate_state WHERE id = 1"
    ).toArray();
    const state = rows[0];
    if (!state || now - state.window_started >= windowMs) {
      this.ctx.storage.sql.exec(
        `INSERT INTO feedback_rate_state (id, window_started, attempts)
         VALUES (1, ?, 1)
         ON CONFLICT(id) DO UPDATE SET window_started = excluded.window_started, attempts = 1`,
        now
      );
      return { allowed: true, retryAfter: 0 };
    }
    if (state.attempts >= maxAttempts) {
      return { allowed: false, retryAfter: Math.max(1, Math.ceil((state.window_started + windowMs - now) / 1000)) };
    }
    this.ctx.storage.sql.exec(
      "UPDATE feedback_rate_state SET attempts = attempts + 1 WHERE id = 1"
    );
    return { allowed: true, retryAfter: 0 };
  }

  async check(passwordIsValid) {
    const now = Date.now();
    const rows = this.ctx.storage.sql.exec(
      "SELECT failed_attempts, locked_until FROM login_state WHERE id = 1"
    ).toArray();
    const state = rows[0] || { failed_attempts: 0, locked_until: 0 };

    if (state.locked_until > now) {
      return {
        allowed: false,
        locked: true,
        retryAfter: Math.max(1, Math.ceil((state.locked_until - now) / 1000))
      };
    }

    if (passwordIsValid) {
      this.ctx.storage.sql.exec("DELETE FROM login_state WHERE id = 1");
      return { allowed: true, locked: false, retryAfter: 0 };
    }

    const failedAttempts = state.locked_until > 0 ? 1 : state.failed_attempts + 1;
    const lockedUntil = failedAttempts >= 3 ? now + 60_000 : 0;
    const savedFailures = lockedUntil > 0 ? 0 : failedAttempts;

    this.ctx.storage.sql.exec(
      `INSERT INTO login_state (id, failed_attempts, locked_until)
       VALUES (1, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         failed_attempts = excluded.failed_attempts,
         locked_until = excluded.locked_until`,
      savedFailures,
      lockedUntil
    );

    return {
      allowed: false,
      locked: lockedUntil > now,
      retryAfter: lockedUntil > now ? 60 : 0
    };
  }
}


function smartReviewPage(code, destinationUrl) {
  // Escape HTML-significant characters before embedding database values in an inline script.
  const safeCode = JSON.stringify(code).replace(/[<>&\u2028\u2029]/g, char => ({
    "<": "\\u003c", ">": "\\u003e", "&": "\\u0026",
    "\u2028": "\\u2028", "\u2029": "\\u2029"
  })[char]);
  const safeDestination = JSON.stringify(destinationUrl).replace(/[<>&\u2028\u2029]/g, char => ({
    "<": "\\u003c", ">": "\\u003e", "&": "\\u0026",
    "\u2028": "\\u2028", "\u2029": "\\u2029"
  })[char]);
  return `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>قيّم تجربتك</title>
  <style>
  *{box-sizing:border-box}body{margin:0;min-height:100vh;background:#101014;color:#fff;font-family:Arial,sans-serif;display:grid;place-items:center;padding:20px}
  .card{width:min(100%,430px);background:#1b1b22;border:1px solid #383842;border-radius:18px;padding:26px;text-align:center}
  h1{font-size:24px;margin:4px 0 10px;color:#f4c542}p{color:#c9c9ce;line-height:1.7}.stars{display:flex;justify-content:center;gap:8px;direction:ltr;margin:18px 0}
  .stars button{font-size:32px;background:#30303a;color:#777;border:0;border-radius:10px;padding:8px 10px;cursor:pointer}.stars button.selected{color:#f4c542}
  .reviewLink{display:block;margin:18px 0;padding:14px;background:#f4c542;color:#111;border-radius:9px;text-decoration:none;font-weight:bold}
  input,textarea{width:100%;margin:8px 0;padding:13px;background:#111;color:#fff;border:1px solid #444;border-radius:8px;font:inherit}
  textarea{min-height:110px;resize:vertical}button.send{width:100%;padding:13px;background:#f4c542;color:#111;border:0;border-radius:8px;font-weight:bold;font-size:16px;cursor:pointer}
  #complaint{display:none;text-align:right}#status{min-height:24px;color:#f4c542}
  </style><main class="card"><h1>رأيك يهمنا</h1><p>لو حابب تشارك تجربتك علنًا، تقدر تفتح رابط التقييم في أي وقت.</p>
  <a id="publicReviewLink" class="reviewLink" target="_blank" rel="noopener noreferrer">افتح رابط التقييم العام</a>
  <p>وتقدر كمان تقيّم تجربتك هنا بشكل اختياري:</p>
  <div class="stars" aria-label="تقييم اختياري"><button type="button" data-rating="1" aria-label="نجمة واحدة">★</button><button type="button" data-rating="2" aria-label="نجمتان">★</button><button type="button" data-rating="3" aria-label="ثلاث نجوم">★</button><button type="button" data-rating="4" aria-label="أربع نجوم">★</button><button type="button" data-rating="5" aria-label="خمس نجوم">★</button></div>
  <section id="complaint"><h2>تحب تبعتلنا ملاحظة خاصة؟</h2><p>الملاحظة دي هتوصل لإدارة المكان بشكل خاص، ورابط التقييم العام يفضل متاح ليك.</p>
  <form id="feedbackForm"><input id="website" name="website" type="text" tabindex="-1" autocomplete="off" aria-hidden="true" style="display:none"><input id="customerName" maxlength="100" placeholder="الاسم (اختياري)"><input id="customerPhone" maxlength="30" inputmode="tel" placeholder="رقم الهاتف (اختياري)"><textarea id="message" maxlength="3000" required placeholder="اكتب ملاحظتك هنا"></textarea><button class="send" type="submit">إرسال الملاحظة الخاصة</button></form></section>
  <p id="status" role="status"></p></main>
  <script>
  const code=${safeCode};const reviewUrl=${safeDestination};let chosen=0;document.getElementById("publicReviewLink").href=reviewUrl;const stars=[...document.querySelectorAll("[data-rating]")];
  stars.forEach(b=>b.addEventListener("click",()=>{chosen=Number(b.dataset.rating);stars.forEach(x=>x.classList.toggle("selected",Number(x.dataset.rating)<=chosen));const complaint=document.getElementById("complaint");const status=document.getElementById("status");if(chosen<=2){complaint.style.display="block";status.textContent="";}else{complaint.style.display="none";status.textContent="شكراً ليك. رابط التقييم العام موجود فوق وتقدر تستخدمه لو حابب.";}}));
  document.getElementById("feedbackForm").addEventListener("submit",async e=>{e.preventDefault();const status=document.getElementById("status");const message=document.getElementById("message").value.trim();if(!message){status.textContent="اكتب ملاحظتك الأول.";return}try{const r=await fetch("/api/public/feedback",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({code,rating:chosen,message,website:document.getElementById("website").value,customer_name:document.getElementById("customerName").value.trim(),customer_phone:document.getElementById("customerPhone").value.trim()})});const d=await r.json();if(!r.ok)throw new Error(d.error||"تعذّر الإرسال");document.getElementById("feedbackForm").reset();document.getElementById("complaint").style.display="none";status.textContent="شكراً ليك، ملاحظتك وصلت بشكل خاص. رابط التقييم العام ما زال متاحاً فوق."}catch(err){status.textContent=err.message}});
  </script></html>`;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // Dashboard
    if (url.pathname === "/") {
      return env.ASSETS.fetch(request);
    }

    // QR Redirect
    if (url.pathname.startsWith("/r/")) {
      const code = url.pathname.slice(3);

      if (!code || !/^[a-zA-Z0-9_-]+$/.test(code)) {
        return new Response("Invalid QR code", { status: 400 });
      }

      try {
        if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
          return new Response("Service unavailable", { status: 503 });
        }

        const supabaseUrl = env.SUPABASE_URL.replace(/\/+$/, "");

        const lookupHeaders = {
          apikey: env.SUPABASE_SERVICE_ROLE_KEY,
          Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
          Accept: "application/json"
        };
        let response = await fetch(
          `${supabaseUrl}/rest/v1/qr_codes?code=eq.${encodeURIComponent(code)}&select=destination_url,is_active,smart_review_enabled&deleted_at=is.null&limit=1`,
          { headers: lookupHeaders }
        );
        // Before the additive migration is applied, preserve the original lookup behavior.
        if (!response.ok) {
          response = await fetch(
            `${supabaseUrl}/rest/v1/qr_codes?code=eq.${encodeURIComponent(code)}&select=destination_url,is_active&deleted_at=is.null&limit=1`,
            { headers: lookupHeaders }
          );
        }
        if (!response.ok) {
          return new Response("Service unavailable", { status: 503 });
        }

        const data = await response.json();
        const item = data[0];

        if (!item || !item.is_active) {
          return new Response("QR code not found", { status: 404 });
        }

        const destination = new URL(item.destination_url);

        if (!["https:", "http:"].includes(destination.protocol)) {
          return new Response("Invalid destination", { status: 400 });
        }

        // Record one scan when the QR opens.
        ctx.waitUntil(
          fetch(supabaseUrl + "/rest/v1/qr_scans", {
            method: "POST",
            headers: {
              apikey: env.SUPABASE_SERVICE_ROLE_KEY,
              Authorization: "Bearer " + env.SUPABASE_SERVICE_ROLE_KEY,
              "Content-Type": "application/json",
              Prefer: "return=minimal"
            },
            body: JSON.stringify({ code })
          }).then(response => {
            if (!response.ok) console.error("QR scan logging failed:", response.status);
          }).catch(error => {
            console.error("QR scan logging error:", error);
          })
        );

        if (item.smart_review_enabled) {
          return new Response(smartReviewPage(code, destination.toString()), {
            status: 200,
            headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }
          });
        }
        return Response.redirect(destination.toString(), 302);
      } catch {
        return new Response("Service unavailable", { status: 503 });
      }
    }

    // API response helper
    const json = (data, status = 200) =>
      new Response(JSON.stringify(data), {
        status,
        headers: { "Content-Type": "application/json" }
      });


    // Public customer feedback submission. No IP address is collected or stored.
    if (url.pathname === "/api/public/feedback" && request.method === "POST") {
      try {
        const body = await request.json();
        const code = String(body.code || "");
        const rating = Number(body.rating);
        const message = String(body.message || "").trim();
        const customerName = String(body.customer_name || "").trim().slice(0, 100);
        const customerPhone = String(body.customer_phone || "").trim().slice(0, 30);
        if (!/^[a-zA-Z0-9_-]+$/.test(code)) return json({ error: "كود QR غير صالح" }, 400);
        if (![1, 2].includes(rating)) return json({ error: "التقييم غير صالح" }, 400);
        if (!message || message.length > 3000) return json({ error: "اكتب ملاحظتك (حتى 3000 حرف)" }, 400);
        const supabaseUrl = env.SUPABASE_URL ? env.SUPABASE_URL.replace(/\/+$/, "") : "";
        if (!supabaseUrl || !env.SUPABASE_SERVICE_ROLE_KEY) return json({ error: "الخدمة غير متاحة حالياً" }, 503);
        const headers = { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, "Content-Type": "application/json", Accept: "application/json" };
        const qrResponse = await fetch(`${supabaseUrl}/rest/v1/qr_codes?code=eq.${encodeURIComponent(code)}&select=code,is_active,smart_review_enabled,review_alert_email&deleted_at=is.null&limit=1`, { headers });
        if (!qrResponse.ok) return json({ error: "تعذّر التحقق من كود QR" }, 502);
        const qrRows = await qrResponse.json();
        const qr = qrRows[0];
        if (!qr || !qr.is_active || !qr.smart_review_enabled) return json({ error: "صفحة التقييم غير متاحة" }, 404);
        const origin = request.headers.get("Origin");
        if (origin && origin !== url.origin) return json({ error: "طلب غير صالح" }, 403);
        if (String(body.website || "").trim()) return json({ success: true });
        const feedbackGuard = env.LOGIN_GUARD.getByName("feedback-" + code);
        const rateDecision = await feedbackGuard.checkFeedback();
        if (!rateDecision.allowed) return json({ error: "تم استلام عدد كبير من الملاحظات لهذا الكود. حاول بعد قليل." }, 429);
        const saveResponse = await fetch(`${supabaseUrl}/rest/v1/qroma_feedback`, {
          method: "POST", headers: { ...headers, Prefer: "return=minimal" },
          body: JSON.stringify({ code, rating, message, customer_name: customerName || null, customer_phone: customerPhone || null })
        });
        if (!saveResponse.ok) {
          console.error("Save private feedback failed:", saveResponse.status, await saveResponse.text());
          return json({ error: "تعذّر حفظ الملاحظة، حاول مرة تانية" }, 502);
        }
        if (qr.review_alert_email && env.RESEND_API_KEY && env.RESEND_FROM_EMAIL) {
          try {
            const emailResponse = await fetch("https://api.resend.com/emails", {
              method: "POST",
              headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
              body: JSON.stringify({
                from: env.RESEND_FROM_EMAIL,
                to: [qr.review_alert_email],
                subject: "New private QROMA feedback",
                text: `QR: ${code}\nRating: ${rating}/5\nName: ${customerName || "-"}\nPhone: ${customerPhone || "-"}\nMessage: ${message}`
              })
            });
            if (!emailResponse.ok) console.error("Resend alert failed:", emailResponse.status, await emailResponse.text());
          } catch (emailError) { console.error("Resend alert error:", emailError); }
        }
        return json({ success: true });
      } catch (error) {
        console.error("Public feedback submission failed:", error);
        return json({ error: "تعذّر إرسال الملاحظة" }, 400);
      }
    }

    // Encode / decode token helpers
    const encode = (value) => {
      const bytes = new TextEncoder().encode(value);
      let binary = "";
      for (const byte of bytes) binary += String.fromCharCode(byte);
      return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    };

    const decode = (value) => {
      const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
      const binary = atob(base64);
      const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
      return new TextDecoder().decode(bytes);
    };

    const getKey = async () => {
      if (!env.ADMIN_PASSWORD) {
        throw new Error("Admin password is not configured");
      }

      return crypto.subtle.importKey(
        "raw",
        new TextEncoder().encode(env.ADMIN_PASSWORD),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign", "verify"]
      );
    };

    // Create signed admin token
    const createToken = async () => {
      const payload = encode(JSON.stringify({
        exp: Date.now() + 12 * 60 * 60 * 1000
      }));

      const key = await getKey();

      const signature = await crypto.subtle.sign(
        "HMAC",
        key,
        new TextEncoder().encode(payload)
      );

      const bytes = new Uint8Array(signature);
      let binary = "";

      for (const byte of bytes) binary += String.fromCharCode(byte);

      const signed = btoa(binary)
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");

      return `${payload}.${signed}`;
    };

    // Check admin token
    const isAuthorized = async () => {
      try {
        const auth = request.headers.get("Authorization") || "";

        if (!auth.startsWith("Bearer ")) return false;

        const token = auth.slice(7).split(".");

        if (token.length !== 2) return false;

        const key = await getKey();

        const signatureBase64 = token[1]
          .replace(/-/g, "+")
          .replace(/_/g, "/");

        const signatureBinary = atob(signatureBase64);

        const signature = Uint8Array.from(
          signatureBinary,
          c => c.charCodeAt(0)
        );

        const valid = await crypto.subtle.verify(
          "HMAC",
          key,
          signature,
          new TextEncoder().encode(token[0])
        );

        if (!valid) return false;

        const payload = JSON.parse(decode(token[0]));

        return payload.exp > Date.now();
      } catch {
        return false;
      }
    };

    // Admin login with failed-attempt rate limiting
    if (url.pathname === "/api/login" && request.method === "POST") {
      try {
        const body = await request.json();

        if (!env.ADMIN_PASSWORD) {
          return json({ error: "Admin password is not configured" }, 500);
        }

        const ip = request.headers.get("CF-Connecting-IP") || "unknown";
        const loginGuard = env.LOGIN_GUARD.getByName(ip);
        const decision = await loginGuard.check(body.password === env.ADMIN_PASSWORD);

        if (decision.locked) {
          return json({
            error: `Too many failed attempts. Please wait ${decision.retryAfter} seconds and try again.`
          }, 429);
        }

        if (!decision.allowed) {
          return json({ error: "Wrong password" }, 401);
        }

        return json({ token: await createToken() });
      } catch (error) {
        console.error("Login failed:", error);
        return json({ error: "Login failed" }, 400);
      }
    }

    // Admin API
    if (url.pathname.startsWith("/api/")) {
      if (!(await isAuthorized())) {
        return json({ error: "Unauthorized" }, 401);
      }

      if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
        return json({ error: "Supabase settings are missing" }, 500);
      }

      const supabaseUrl = env.SUPABASE_URL.replace(/\/+$/, "");

      const headers = {
        apikey: env.SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
        "Content-Type": "application/json",
        Accept: "application/json"
      };

      

      // Per-QR Smart Review configuration. Existing and future QR codes use this same endpoint.
      if (url.pathname.startsWith("/api/qr/") && url.pathname.endsWith("/smart-review") && request.method === "PATCH") {
        try {
          const code = decodeURIComponent(url.pathname.slice("/api/qr/".length, -"/smart-review".length));
          if (!/^[a-zA-Z0-9_-]+$/.test(code)) return json({ error: "Invalid QR code" }, 400);
          const body = await request.json();
          if (typeof body.enabled !== "boolean") return json({ error: "Invalid Smart Review state" }, 400);
          const email = String(body.review_alert_email || "").trim();
          if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return json({ error: "Enter a valid alert email" }, 400);
          const check = await fetch(`${supabaseUrl}/rest/v1/qr_codes?code=eq.${encodeURIComponent(code)}&select=is_locked&deleted_at=is.null&limit=1`, { headers });
          if (!check.ok) return json({ error: "Could not verify QR code" }, 502);
          const rows = await check.json();
          if (!rows[0]) return json({ error: "QR code not found" }, 404);
          if (rows[0].is_locked) return json({ error: "Unlock this QR code before changing its settings" }, 423);
          const update = { smart_review_enabled: body.enabled, review_alert_email: email || null };
          const saved = await fetch(`${supabaseUrl}/rest/v1/qr_codes?code=eq.${encodeURIComponent(code)}&deleted_at=is.null`, {
            method: "PATCH", headers: { ...headers, Prefer: "return=representation" }, body: JSON.stringify(update)
          });
          if (!saved.ok) {
            const detail = await saved.text();
            console.error("Smart Review update failed:", saved.status, detail);
            return json({ error: "Smart Review migration is not ready or the setting could not be saved" }, 502);
          }
          return json({ success: true, item: (await saved.json())[0] || null });
        } catch (error) {
          console.error("Smart Review settings failed:", error);
          return json({ error: "Could not save Smart Review settings" }, 400);
        }
      }

      // Private feedback inbox.
      if (url.pathname === "/api/feedback" && request.method === "GET") {
        try {
          const q = String(url.searchParams.get("q") || "").trim().slice(0, 100);
          const feedbackResponse = await fetch(`${supabaseUrl}/rest/v1/qroma_feedback?select=id,code,rating,customer_name,customer_phone,message,is_read,created_at&order=created_at.desc&limit=1000`, { headers });
          if (!feedbackResponse.ok) return json({ error: "Could not load private feedback" }, 502);
          let feedback = await feedbackResponse.json();
          const codes = [...new Set(feedback.map(row => row.code))];
          let qrRows = [];
          if (codes.length) {
            const inList = codes.map(code => encodeURIComponent(code)).join(",");
            const qrResponse = await fetch(`${supabaseUrl}/rest/v1/qr_codes?code=in.(${inList})&select=code,title,store_id&limit=1000`, { headers });
            if (qrResponse.ok) qrRows = await qrResponse.json();
          }
          const storesResponse = await fetch(`${supabaseUrl}/rest/v1/stores?select=id,name&limit=1000`, { headers });
          const storeRows = storesResponse.ok ? await storesResponse.json() : [];
          const qrMap = Object.fromEntries(qrRows.map(row => [row.code, row]));
          const storeMap = Object.fromEntries(storeRows.map(row => [row.id, row.name]));
          const enriched = feedback.map(row => ({ ...row, qr_title: qrMap[row.code]?.title || row.code, store_name: storeMap[qrMap[row.code]?.store_id] || "" }));
          const filtered = q ? enriched.filter(row => [row.code,row.qr_title,row.store_name,row.customer_name,row.customer_phone,row.message].some(value => String(value || "").toLowerCase().includes(q.toLowerCase()))) : enriched;
          return json(filtered);
        } catch (error) {
          console.error("Load private feedback failed:", error);
          return json({ error: "Could not load private feedback" }, 502);
        }
      }

      if (url.pathname.startsWith("/api/feedback/") && request.method === "PATCH") {
        try {
          const id = decodeURIComponent(url.pathname.slice("/api/feedback/".length));
          if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "Invalid feedback ID" }, 400);
          const body = await request.json();
          if (typeof body.is_read !== "boolean") return json({ error: "Invalid read state" }, 400);
          const response = await fetch(`${supabaseUrl}/rest/v1/qroma_feedback?id=eq.${encodeURIComponent(id)}`, {
            method: "PATCH", headers: { ...headers, Prefer: "return=representation" }, body: JSON.stringify({ is_read: body.is_read })
          });
          if (!response.ok) return json({ error: "Could not update feedback" }, 502);
          return json(await response.json());
        } catch (error) { return json({ error: "Could not update feedback" }, 400); }
      }

      if (url.pathname.startsWith("/api/feedback/") && request.method === "DELETE") {
        try {
          const id = decodeURIComponent(url.pathname.slice("/api/feedback/".length));
          if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "Invalid feedback ID" }, 400);
          const response = await fetch(`${supabaseUrl}/rest/v1/qroma_feedback?id=eq.${encodeURIComponent(id)}`, { method: "DELETE", headers: { ...headers, Prefer: "return=minimal" } });
          if (!response.ok) return json({ error: "Could not delete feedback" }, 502);
          return json({ success: true });
        } catch (error) { return json({ error: "Could not delete feedback" }, 400); }
      }

      // Shop and QR reporting in Africa/Cairo local time.
      if (url.pathname === "/api/reports" && request.method === "GET") {
        try {
          const fetchPagedRows = async (resource, maxRows = 10000) => {
            const rows = [];
            for (let offset = 0; offset < maxRows; offset += 1000) {
              const pageResponse = await fetch(`${supabaseUrl}/rest/v1/${resource}`, {
                headers: { ...headers, Range: `${offset}-${offset + 999}`, "Range-Unit": "items" }
              });
              if (!pageResponse.ok) throw new Error(`Could not read ${resource}: ${pageResponse.status}`);
              const page = await pageResponse.json();
              rows.push(...page);
              if (page.length < 1000) break;
            }
            return rows;
          };
          const [qrResponse, storesResponse, statsResponse, scans, feedback] = await Promise.all([
            fetch(`${supabaseUrl}/rest/v1/qr_codes?select=code,title,store_id,is_active&deleted_at=is.null&limit=1000`, { headers }),
            fetch(`${supabaseUrl}/rest/v1/stores?select=id,name&limit=1000`, { headers }),
            fetch(`${supabaseUrl}/rest/v1/qr_scan_stats?select=code,scan_count,last_scanned_at&limit=1000`, { headers }),
            fetchPagedRows("qr_scans?select=id,code,scanned_at&order=scanned_at.desc,id.desc"),
            fetchPagedRows("qroma_feedback?select=code,rating,is_read,created_at&order=created_at.desc")
          ]);
          if (!qrResponse.ok) return json({ error: "Could not load QR codes for report" }, 502);
          const qrs = await qrResponse.json();
          const shops = storesResponse.ok ? await storesResponse.json() : [];
          const stats = statsResponse.ok ? await statsResponse.json() : [];
          const shopMap = Object.fromEntries(shops.map(shop => [shop.id, shop.name]));
          const statMap = Object.fromEntries(stats.map(row => [row.code, Number(row.scan_count) || 0]));
          const historyCounts = new Map();
          const hours = new Array(24).fill(0);
          const days = new Array(7).fill(0);
          const hourFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hour: "2-digit", hourCycle: "h23" });
          const dayFmt = new Intl.DateTimeFormat("en-US", { timeZone: "Africa/Cairo", weekday: "long" });
          for (const scan of scans) {
            historyCounts.set(scan.code, (historyCounts.get(scan.code) || 0) + 1);
            const date = new Date(scan.scanned_at);
            if (!Number.isNaN(date.getTime())) {
              const hour = Number(hourFmt.format(date));
              if (hour >= 0 && hour < 24) hours[hour]++;
              const day = dayFmt.format(date);
              const dayIndex = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"].indexOf(day);
              if (dayIndex >= 0) days[dayIndex]++;
            }
          }
          const qrStats = qrs.map(q => ({
            code: q.code,
            title: q.title || q.code,
            store_id: q.store_id || null,
            shop_name: shopMap[q.store_id] || "",
            is_active: q.is_active,
            scans: Object.prototype.hasOwnProperty.call(statMap, q.code) ? statMap[q.code] : (historyCounts.get(q.code) || 0)
          })).sort((a, b) => b.scans - a.scans);
          const feedbackByCode = feedback.reduce((acc, row) => { acc[row.code] = (acc[row.code] || 0) + 1; return acc; }, Object.create(null));
          const shopTotals = new Map();
          for (const qr of qrStats) {
            const key = qr.store_id || "__unassigned";
            if (!shopTotals.has(key)) shopTotals.set(key, { shop_name: qr.shop_name || "Unassigned", qr_count: 0, scans: 0, feedback: 0 });
            const shop = shopTotals.get(key);
            shop.qr_count++;
            shop.scans += qr.scans;
            shop.feedback += feedbackByCode[qr.code] || 0;
          }
          const shopStats = [...shopTotals.values()].sort((a, b) => b.scans - a.scans);
          const busiestHourCount = Math.max(...hours);
          const busiestDayCount = Math.max(...days);
          const busiestHour = busiestHourCount ? { hour: hours.indexOf(busiestHourCount), scans: busiestHourCount } : null;
          const busiestDay = busiestDayCount ? { day: ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][days.indexOf(busiestDayCount)], scans: busiestDayCount } : null;
          return json({
            timezone: "Africa/Cairo",
            scan_rows_counted: scans.length,
            scan_history_capped: scans.length >= 10000,
            qr_stats: qrStats,
            shop_stats: shopStats,
            busiest_hour: busiestHour,
            busiest_day: busiestDay,
            feedback: {
              total: feedback.length,
              unread: feedback.filter(row => !row.is_read).length,
              low_ratings: feedback.length,
              by_code: feedbackByCode
            }
          });
        } catch (error) {
          console.error("Build report failed:", error);
          return json({ error: "Could not build QROMA report" }, 502);
        }
      }

      // Shop management
      if (url.pathname === "/api/stores" && request.method === "GET") {
        try {
          const response = await fetch(`${supabaseUrl}/rest/v1/stores?select=id,name,slug,address,phone,destination_url,is_active,is_locked,created_at&order=name.asc`, { headers });
          if (!response.ok) return json({ error: "Could not load shops" }, 502);
          return json(await response.json());
        } catch (error) {
          console.error("List shops failed:", error);
          return json({ error: "Could not load shops" }, 502);
        }
      }

      if (url.pathname === "/api/stores" && request.method === "POST") {
        try {
          const body = await request.json();
          const name = String(body.name || "").trim();
          if (!name || name.length > 100) return json({ error: "Enter a shop name (up to 100 characters)" }, 400);
          let destination;
          try { destination = new URL(String(body.destination_url || "")); } catch { return json({ error: "Enter a valid Shop URL" }, 400); }
          if (!["http:", "https:"].includes(destination.protocol)) return json({ error: "Shop URL must start with http:// or https://" }, 400);
          const slug = "shop-" + crypto.randomUUID().slice(0, 8);
          const response = await fetch(`${supabaseUrl}/rest/v1/stores`, {
            method: "POST",
            headers: { ...headers, Prefer: "return=representation" },
            body: JSON.stringify({ name, slug, address: String(body.address || "").trim() || null, phone: String(body.phone || "").trim() || null, destination_url: destination.toString(), is_active: true })
          });
          if (!response.ok) {
            const detail = await response.text();
            console.error("Create shop failed:", response.status, detail);
            return json({ error: "Could not create shop" }, 502);
          }
          return json(await response.json(), 201);
        } catch (error) {
          console.error("Create shop failed:", error);
          return json({ error: "Invalid shop data" }, 400);
        }
      }

      if (url.pathname.startsWith("/api/stores/") && url.pathname.endsWith("/lock") && request.method === "POST") {
        try {
          const id = decodeURIComponent(url.pathname.slice("/api/stores/".length, -"/lock".length));
          if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "Invalid shop ID" }, 400);
          const body = await request.json();
          if (typeof body.is_locked !== "boolean") return json({ error: "Invalid lock state" }, 400);
          const response = await fetch(`${supabaseUrl}/rest/v1/stores?id=eq.${encodeURIComponent(id)}`, {
            method: "PATCH", headers: { ...headers, Prefer: "return=representation" },
            body: JSON.stringify({ is_locked: body.is_locked })
          });
          if (!response.ok) return json({ error: "Could not update shop lock" }, 502);
          return json(await response.json());
        } catch (error) {
          console.error("Shop lock update failed:", error);
          return json({ error: "Could not update shop lock" }, 400);
        }
      }

      if (url.pathname.startsWith("/api/stores/") && request.method === "PATCH") {
        try {
          const id = decodeURIComponent(url.pathname.slice("/api/stores/".length));
          if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "Invalid shop ID" }, 400);
          const currentResponse = await fetch(`${supabaseUrl}/rest/v1/stores?id=eq.${encodeURIComponent(id)}&select=id,is_locked,slug&limit=1`, { headers });
          if (!currentResponse.ok) return json({ error: "Could not verify shop lock" }, 502);
          const currentRows = await currentResponse.json();
          const currentShop = currentRows[0];
          if (!currentShop) return json({ error: "Shop not found" }, 404);
          if (currentShop.is_locked) return json({ error: "This shop is locked. Unlock it before editing." }, 423);
          const body = await request.json();
          if (body.name !== undefined || body.destination_url !== undefined || body.is_active !== undefined) {
            const linkedQrResponse = await fetch(`${supabaseUrl}/rest/v1/qr_codes?code=eq.${encodeURIComponent(currentShop.slug)}&store_id=eq.${encodeURIComponent(id)}&select=code,is_locked&limit=1`, { headers });
            if (!linkedQrResponse.ok) return json({ error: "Could not verify the shop QR lock" }, 502);
            const linkedQrs = await linkedQrResponse.json();
            if (linkedQrs[0]?.is_locked) return json({ error: "The shop's QR code is locked. Unlock that QR code before changing the shop name, URL, or active state." }, 423);
          }
          const update = {};
          if (body.name !== undefined) {
            const name = String(body.name).trim();
            if (!name || name.length > 100) return json({ error: "Invalid shop name" }, 400);
            update.name = name;
          }
          if (body.address !== undefined) update.address = String(body.address || "").trim() || null;
          if (body.phone !== undefined) update.phone = String(body.phone || "").trim() || null;
          if (body.destination_url !== undefined) {
            let destination;
            try { destination = new URL(String(body.destination_url || "")); } catch { return json({ error: "Invalid Shop URL" }, 400); }
            if (!["http:", "https:"].includes(destination.protocol)) return json({ error: "Shop URL must start with http:// or https://" }, 400);
            update.destination_url = destination.toString();
          }
          if (body.is_active !== undefined) update.is_active = Boolean(body.is_active);
          if (Object.keys(update).length === 0) return json({ error: "Nothing to update" }, 400);
          const response = await fetch(`${supabaseUrl}/rest/v1/stores?id=eq.${encodeURIComponent(id)}`, {
            method: "PATCH",
            headers: { ...headers, Prefer: "return=representation" },
            body: JSON.stringify(update)
          });
          if (!response.ok) return json({ error: "Could not update shop" }, 502);
          const updatedShop = await response.json();
          const qrUpdate = {};
          if (update.name !== undefined) qrUpdate.title = update.name;
          if (update.destination_url !== undefined) qrUpdate.destination_url = update.destination_url;
          if (update.is_active !== undefined) qrUpdate.is_active = update.is_active;
          const savedShop = Array.isArray(updatedShop) ? updatedShop[0] : null;
          if (Object.keys(qrUpdate).length && savedShop?.slug) {
            // Sync only the shop's dedicated QR (code = shop slug).
            // Legacy QR codes linked to this shop keep their own destinations.
            const sync = await fetch(`${supabaseUrl}/rest/v1/qr_codes?code=eq.${encodeURIComponent(savedShop.slug)}&store_id=eq.${encodeURIComponent(id)}`, {
              method: "PATCH", headers: { ...headers, Prefer: "return=minimal" }, body: JSON.stringify(qrUpdate)
            });
            if (!sync.ok) return json({ error: "Shop was updated, but its dedicated QR code could not be synchronized. Please retry Edit." }, 502);
          }
          return json(updatedShop);
        } catch (error) {
          console.error("Update shop failed:", error);
          return json({ error: "Invalid shop data" }, 400);
        }
      }

      if (url.pathname.startsWith("/api/stores/") && url.pathname.endsWith("/generate") && request.method === "POST") {
        try {
          const id = decodeURIComponent(url.pathname.slice("/api/stores/".length, -"/generate".length));
          if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "Invalid shop ID" }, 400);
          const storeResponse = await fetch(`${supabaseUrl}/rest/v1/stores?id=eq.${encodeURIComponent(id)}&select=id,name,slug,destination_url,is_active,is_locked&limit=1`, { headers });
          if (!storeResponse.ok) return json({ error: "Could not load shop" }, 502);
          const shops = await storeResponse.json();
          const shop = shops[0];
          if (!shop) return json({ error: "Shop not found" }, 404);
          if (!shop.destination_url) return json({ error: "Add a Shop URL in Edit before generating its QR code." }, 400);
          // Reuse only the dedicated shop QR whose permanent code equals the shop slug.
          // Do not hijack older QR codes that happen to be linked to the same shop.
          const existingResponse = await fetch(`${supabaseUrl}/rest/v1/qr_codes?code=eq.${encodeURIComponent(shop.slug)}&store_id=eq.${encodeURIComponent(id)}&select=code&limit=1`, { headers });
          if (!existingResponse.ok) return json({ error: "Could not check existing shop QR code" }, 502);
          const existing = await existingResponse.json();
          if (existing.length) {
            const code = existing[0].code;
            const existingQrCheck = await fetch(`${supabaseUrl}/rest/v1/qr_codes?code=eq.${encodeURIComponent(code)}&select=is_locked&limit=1`, { headers });
            if (!existingQrCheck.ok) return json({ error: "Could not verify the existing QR code" }, 502);
            const existingQrRows = await existingQrCheck.json();
            if (!shop.is_locked && !existingQrRows[0]?.is_locked) {
              const sync = await fetch(`${supabaseUrl}/rest/v1/qr_codes?code=eq.${encodeURIComponent(code)}`, {
                method: "PATCH", headers: { ...headers, Prefer: "return=minimal" },
                body: JSON.stringify({ title: shop.name, destination_url: shop.destination_url, is_active: shop.is_active })
              });
              if (!sync.ok) return json({ error: "Could not refresh the shop QR code" }, 502);
            }
            return json({ code, existing: true });
          }
          const code = shop.slug;
          const created = await fetch(`${supabaseUrl}/rest/v1/qr_codes`, {
            method: "POST", headers: { ...headers, Prefer: "return=representation" },
            body: JSON.stringify({ title: shop.name, code, destination_url: shop.destination_url, is_active: shop.is_active, store_id: id })
          });
          if (!created.ok) {
            const detail = await created.text();
            console.error("Generate shop QR failed:", created.status, detail);
            return json({ error: "Could not generate the shop QR code" }, 502);
          }
          return json({ code, existing: false }, 201);
        } catch (error) {
          console.error("Generate shop QR failed:", error);
          return json({ error: "Could not generate the shop QR code" }, 502);
        }
      }

      if (url.pathname.startsWith("/api/stores/") && request.method === "DELETE") {
        try {
          const id = decodeURIComponent(url.pathname.slice("/api/stores/".length));
          if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "Invalid shop ID" }, 400);
          const shopCheck = await fetch(`${supabaseUrl}/rest/v1/stores?id=eq.${encodeURIComponent(id)}&select=is_locked&limit=1`, { headers });
          if (!shopCheck.ok) return json({ error: "Could not verify shop lock" }, 502);
          const shopRows = await shopCheck.json();
          if (!shopRows[0]) return json({ error: "Shop not found" }, 404);
          if (shopRows[0].is_locked) return json({ error: "This shop is locked. Unlock it before removing it." }, 423);
          const linkedCheck = await fetch(`${supabaseUrl}/rest/v1/qr_codes?store_id=eq.${encodeURIComponent(id)}&select=code,is_locked`, { headers });
          if (!linkedCheck.ok) return json({ error: "Could not verify linked QR codes" }, 502);
          const linkedCodes = await linkedCheck.json();
          if (linkedCodes.some(item => item.is_locked)) return json({ error: "At least one linked QR code is locked. Unlock it before removing this shop." }, 423);
          // Unlink QR codes first; never delete QR codes or scan history with a shop. never delete QR codes or scan history with a shop.
          const unlink = await fetch(`${supabaseUrl}/rest/v1/qr_codes?store_id=eq.${encodeURIComponent(id)}`, {
            method: "PATCH",
            headers: { ...headers, Prefer: "return=minimal" },
            body: JSON.stringify({ store_id: null })
          });
          if (!unlink.ok) return json({ error: "Could not unlink QR codes from this shop" }, 502);
          const response = await fetch(`${supabaseUrl}/rest/v1/stores?id=eq.${encodeURIComponent(id)}`, {
            method: "DELETE",
            headers: { ...headers, Prefer: "return=minimal" }
          });
          if (!response.ok) return json({ error: "Could not remove shop" }, 502);
          return json({ success: true });
        } catch (error) {
          console.error("Delete shop failed:", error);
          return json({ error: "Could not remove shop" }, 502);
        }
      }

      // List QR codes with scan statistics
      if (url.pathname === "/api/qr" && request.method === "GET") {
        try {
          const response = await fetch(
            `${supabaseUrl}/rest/v1/qr_codes?select=title,code,destination_url,is_active,store_id,is_locked,created_at,smart_review_enabled,review_alert_email&deleted_at=is.null&order=code.asc`,
            { headers }
          );

          if (!response.ok) {
            const legacyResponse = await fetch(
              `${supabaseUrl}/rest/v1/qr_codes?select=title,code,destination_url,is_active,store_id,is_locked,created_at&deleted_at=is.null&order=code.asc`,
              { headers }
            );
            if (legacyResponse.ok) {
              const legacyItems = await legacyResponse.json();
              return json(legacyItems.map(item => ({ ...item, smart_review_enabled: false, review_alert_email: null, smart_review_schema_ready: false })));
            }
            const errorText = await response.text();
            console.error("Supabase list error:", response.status, errorText);

            return json({
              error: `Could not load QR codes (${response.status})`
            }, 502);
          }

          const items = await response.json();

          try {
            const statsResponse = await fetch(
              `${supabaseUrl}/rest/v1/qr_scan_stats?select=code,scan_count,last_scanned_at`,
              { headers }
            );

            if (statsResponse.ok) {
              const stats = await statsResponse.json();
              const statsByCode = new Map(
                stats.map(item => [item.code, item])
              );

              return json(items.map(item => {
                const stat = statsByCode.get(item.code);
                return {
                  ...item,
                  scan_count: stat ? Number(stat.scan_count) : 0,
                  last_scanned_at: stat ? stat.last_scanned_at : null
                };
              }));
            }

            console.error(
              "Supabase scan stats unavailable:",
              statsResponse.status,
              await statsResponse.text()
            );
          } catch (statsError) {
            console.error("Scan stats request failed:", statsError);
          }

          return json(items.map(item => ({
            ...item,
            scan_count: null,
            last_scanned_at: null
          })));
        } catch (error) {
          console.error("List request failed:", error);
          return json({ error: "Could not connect to Supabase" }, 502);
        }
      }

      // List QR codes in the 30-day recycle bin.
      if (url.pathname === "/api/qr/trash" && request.method === "GET") {
        try {
          const response = await fetch(
            `${supabaseUrl}/rest/v1/qr_codes?select=title,code,destination_url,is_active,store_id,is_locked,deleted_at,expires_at&deleted_at=not.is.null&expires_at=gt.${encodeURIComponent(new Date().toISOString())}&order=deleted_at.desc`,
            { headers }
          );
          if (!response.ok) return json({ error: "Could not load the recycle bin" }, 502);
          return json(await response.json());
        } catch (error) {
          console.error("Load recycle bin failed:", error);
          return json({ error: "Could not load the recycle bin" }, 502);
        }
      }

      // Add QR code
      if (url.pathname === "/api/qr" && request.method === "POST") {
        try {
          const body = await request.json();

          const code = body.code
            ? String(body.code).trim()
            : "q-" + crypto.randomUUID().replace(/-/g, "").slice(0, 16);

          if (!/^[a-zA-Z0-9_-]+$/.test(code)) {
            return json({ error: "Invalid QR code name" }, 400);
          }

          let destination;

          try {
            destination = new URL(body.destination_url);
          } catch {
            return json({ error: "Invalid destination URL" }, 400);
          }

          if (!["http:", "https:"].includes(destination.protocol)) {
            return json({ error: "Invalid destination URL" }, 400);
          }

          const response = await fetch(
            `${supabaseUrl}/rest/v1/qr_codes`,
            {
              method: "POST",
              headers: {
                ...headers,
                Prefer: "return=representation"
              },
              body: JSON.stringify({
                title: String(body.title || "").trim() || code,
                code,
                destination_url: destination.toString(),
                is_active: true,
                store_id: body.store_id || null
              })
            }
          );

          if (!response.ok) {
            const errorText = await response.text();

            console.error(
              "Supabase insert failed:",
              response.status,
              errorText
            );

            let detail = errorText;

            try {
              const parsed = JSON.parse(errorText);

              detail = [
                parsed.message,
                parsed.details,
                parsed.hint,
                parsed.code
              ].filter(Boolean).join(" | ") || errorText;
            } catch {
              // Keep original error text
            }

            return json({
              error: `Supabase insert failed (${response.status}): ${detail}`
            }, 502);
          }

          return json(await response.json(), 201);

        } catch (error) {
          console.error("Add QR request failed:", error);

          return json({
            error: "Invalid data or request failed"
          }, 400);
        }
      }

      // Restore a QR code before its 30-day retention period expires.
      if (url.pathname.startsWith("/api/qr/") && url.pathname.endsWith("/restore") && request.method === "POST") {
        try {
          const code = decodeURIComponent(url.pathname.slice("/api/qr/".length, -"/restore".length));
          if (!/^[a-zA-Z0-9_-]+$/.test(code)) return json({ error: "Invalid QR code" }, 400);
          const now = new Date().toISOString();
          const response = await fetch(
            `${supabaseUrl}/rest/v1/qr_codes?code=eq.${encodeURIComponent(code)}&deleted_at=not.is.null&expires_at=gt.${encodeURIComponent(now)}`,
            {
              method: "PATCH",
              headers: { ...headers, Prefer: "return=representation" },
              body: JSON.stringify({ deleted_at: null, expires_at: null })
            }
          );
          if (!response.ok) {
            console.error("Restore QR failed:", response.status, await response.text());
            return json({ error: "Could not restore this QR code" }, 502);
          }
          const restored = await response.json();
          if (!restored.length) return json({ error: "The 30-day period has expired or this QR is not in the recycle bin" }, 410);
          return json({ success: true, item: restored[0] });
        } catch (error) {
          console.error("Restore QR failed:", error);
          return json({ error: "Could not restore QR code" }, 400);
        }
      }

      // Update QR code
      if (url.pathname.startsWith("/api/qr/") && url.pathname.endsWith("/lock") && request.method === "POST") {
        try {
          const code = decodeURIComponent(url.pathname.slice("/api/qr/".length, -"/lock".length));
          if (!/^[a-zA-Z0-9_-]+$/.test(code)) return json({ error: "Invalid QR code" }, 400);
          const body = await request.json();
          if (typeof body.is_locked !== "boolean") return json({ error: "Invalid lock state" }, 400);
          const response = await fetch(`${supabaseUrl}/rest/v1/qr_codes?code=eq.${encodeURIComponent(code)}`, {
            method: "PATCH", headers: { ...headers, Prefer: "return=representation" },
            body: JSON.stringify({ is_locked: body.is_locked })
          });
          if (!response.ok) return json({ error: "Could not update QR lock" }, 502);
          return json(await response.json());
        } catch (error) {
          console.error("QR lock update failed:", error);
          return json({ error: "Could not update QR lock" }, 400);
        }
      }

      if (url.pathname.startsWith("/api/qr/") && request.method === "PATCH") {
        try {
          const code = decodeURIComponent(
            url.pathname.slice("/api/qr/".length)
          );

          if (!/^[a-zA-Z0-9_-]+$/.test(code)) {
            return json({ error: "Invalid QR code" }, 400);
          }

          const lockCheck = await fetch(`${supabaseUrl}/rest/v1/qr_codes?code=eq.${encodeURIComponent(code)}&select=is_locked&limit=1`, { headers });
          if (!lockCheck.ok) return json({ error: "Could not verify QR lock" }, 502);
          const lockRows = await lockCheck.json();
          if (!lockRows[0]) return json({ error: "QR code not found" }, 404);
          if (lockRows[0].is_locked) return json({ error: "This QR code is locked. Unlock it before editing." }, 423);
          const body = await request.json();
          const update = {};

          if (body.title !== undefined) {
            const title = String(body.title || "").trim();
            if (!title || title.length > 120) return json({ error: "QR name is required (up to 120 characters)" }, 400);
            update.title = title;
          }

          if (body.destination_url !== undefined) {
            let destination;

            try {
              destination = new URL(body.destination_url);
            } catch {
              return json({ error: "Invalid destination URL" }, 400);
            }

            if (!["https:", "http:"].includes(destination.protocol)) {
              return json({ error: "Invalid destination URL" }, 400);
            }

            update.destination_url = destination.toString();
          }

          if (body.is_active !== undefined) {
            update.is_active = Boolean(body.is_active);
          }
          if (body.store_id !== undefined) {
            if (body.store_id !== null && !/^[0-9a-f-]{36}$/i.test(String(body.store_id))) {
              return json({ error: "Invalid shop selection" }, 400);
            }
            update.store_id = body.store_id;
          }

          if (Object.keys(update).length === 0) {
            return json({ error: "Nothing to update" }, 400);
          }

          const response = await fetch(
            `${supabaseUrl}/rest/v1/qr_codes?code=eq.${encodeURIComponent(code)}`,
            {
              method: "PATCH",
              headers: {
                ...headers,
                Prefer: "return=representation"
              },
              body: JSON.stringify(update)
            }
          );

          if (!response.ok) {
            const errorText = await response.text();

            console.error("Supabase update failed:", response.status, errorText);

            return json({
              error: `Could not update QR code (${response.status}): ${errorText}`
            }, 502);
          }

          return json(await response.json());

        } catch (error) {
          console.error("Update request failed:", error);
          return json({ error: "Invalid data" }, 400);
        }
      }

      // Private admin notes linked to a shop, a QR code, or both.
      if (url.pathname === "/api/notes" && request.method === "GET") {
        try {
          const response = await fetch(`${supabaseUrl}/rest/v1/qroma_notes?select=id,store_id,code,note,status,created_at,updated_at&order=created_at.desc`, { headers });
          if (!response.ok) return json({ error: "Could not load notes" }, 502);
          return json(await response.json());
        } catch (error) {
          console.error("Load notes failed:", error);
          return json({ error: "Could not load notes" }, 502);
        }
      }

      if (url.pathname === "/api/notes" && request.method === "POST") {
        try {
          const body = await request.json();
          const note = String(body.note || "").trim();
          const status = String(body.status || "pending");
          if (!note || note.length > 4000) return json({ error: "Write a note (up to 4000 characters)." }, 400);
          if (!["done", "pending", "rejected"].includes(status)) return json({ error: "Invalid note status" }, 400);
          if (!body.store_id && !body.code) return json({ error: "Choose a shop or QR code for this note." }, 400);
          if (body.store_id && !/^[0-9a-f-]{36}$/i.test(String(body.store_id))) return json({ error: "Invalid shop selection" }, 400);
          if (body.code && !/^[a-zA-Z0-9_-]+$/.test(String(body.code))) return json({ error: "Invalid QR selection" }, 400);
          const response = await fetch(`${supabaseUrl}/rest/v1/qroma_notes`, {
            method: "POST", headers: { ...headers, Prefer: "return=representation" },
            body: JSON.stringify({ store_id: body.store_id || null, code: body.code || null, note, status })
          });
          if (!response.ok) {
            const detail = await response.text();
            console.error("Create note failed:", response.status, detail);
            return json({ error: "Could not save note" }, 502);
          }
          return json(await response.json(), 201);
        } catch (error) {
          console.error("Create note failed:", error);
          return json({ error: "Could not save note" }, 400);
        }
      }

      if (url.pathname.startsWith("/api/notes/") && request.method === "PATCH") {
        try {
          const id = decodeURIComponent(url.pathname.slice("/api/notes/".length));
          if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "Invalid note ID" }, 400);
          const body = await request.json();
          const update = {};
          if (body.note !== undefined) {
            const note = String(body.note || "").trim();
            if (!note || note.length > 4000) return json({ error: "Write a note (up to 4000 characters)." }, 400);
            update.note = note;
          }
          if (body.status !== undefined) {
            if (!["done", "pending", "rejected"].includes(String(body.status))) return json({ error: "Invalid note status" }, 400);
            update.status = String(body.status);
          }
          if (!Object.keys(update).length) return json({ error: "Nothing to update" }, 400);
          update.updated_at = new Date().toISOString();
          const response = await fetch(`${supabaseUrl}/rest/v1/qroma_notes?id=eq.${encodeURIComponent(id)}`, {
            method: "PATCH", headers: { ...headers, Prefer: "return=representation" },
            body: JSON.stringify(update)
          });
          if (!response.ok) return json({ error: "Could not update note" }, 502);
          return json(await response.json());
        } catch (error) {
          console.error("Update note failed:", error);
          return json({ error: "Could not update note" }, 400);
        }
      }

      if (url.pathname.startsWith("/api/notes/") && request.method === "DELETE") {
        try {
          const id = decodeURIComponent(url.pathname.slice("/api/notes/".length));
          if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: "Invalid note ID" }, 400);
          const response = await fetch(`${supabaseUrl}/rest/v1/qroma_notes?id=eq.${encodeURIComponent(id)}`, {
            method: "DELETE", headers: { ...headers, Prefer: "return=minimal" }
          });
          if (!response.ok) return json({ error: "Could not delete note" }, 502);
          return json({ success: true });
        } catch (error) {
          console.error("Delete note failed:", error);
          return json({ error: "Could not delete note" }, 400);
        }
      }

      // Admin-only scan history, newest records first.
      if (url.pathname === "/api/scans/history" && request.method === "GET") {
        try {
          const requested = Number(url.searchParams.get("limit") || 100);
          const limit = Math.min(100, Math.max(1, Number.isFinite(requested) ? Math.floor(requested) : 100));
          const response = await fetch(
            `${supabaseUrl}/rest/v1/qr_scans?select=id,code,scanned_at&order=scanned_at.desc,id.desc&limit=${limit}`,
            { headers }
          );
          if (!response.ok) {
            console.error("Load scan history failed:", response.status, await response.text());
            return json({ error: "Could not load scan history" }, 502);
          }
          return json(await response.json());
        } catch (error) {
          console.error("Load scan history failed:", error);
          return json({ error: "Could not load scan history" }, 502);
        }
      }

      // Scan counter and history management. Omit codes to apply an action to all QR codes.
      if (url.pathname === "/api/scans/manage" && request.method === "POST") {
        try {
          const body = await request.json();
          const action = String(body.action || "");
          const allowed = ["reset_counters", "delete_history", "delete_all_history"];
          if (!allowed.includes(action)) return json({ error: "Invalid scan management action" }, 400);
          let codes = null;
          if (body.codes !== undefined && body.codes !== null) {
            if (!Array.isArray(body.codes) || body.codes.length > 200 || body.codes.some(code => !/^[a-zA-Z0-9_-]+$/.test(String(code)))) {
              return json({ error: "Invalid QR code selection" }, 400);
            }
            codes = [...new Set(body.codes.map(String))];
            if (!codes.length) return json({ error: "Select at least one QR code." }, 400);
          }
          if (action === "delete_history" && !codes) return json({ error: "Select QR codes before deleting selected history." }, 400);
          const response = await fetch(`${supabaseUrl}/rest/v1/rpc/qroma_manage_scans`, {
            method: "POST", headers,
            body: JSON.stringify({ action, codes })
          });
          if (!response.ok) {
            const detail = await response.text();
            console.error("Scan management failed:", response.status, detail);
            return json({ error: "Could not update scan records" }, 502);
          }
          return json(await response.json());
        } catch (error) {
          console.error("Scan management failed:", error);
          return json({ error: "Could not update scan records" }, 502);
        }
      }

      // Permanently delete a QR code only when it is already in the recycle bin.
      if (url.pathname.startsWith("/api/qr/") && url.pathname.endsWith("/permanent") && request.method === "DELETE") {
        try {
          const code = decodeURIComponent(url.pathname.slice("/api/qr/".length, -"/permanent".length));
          if (!/^[a-zA-Z0-9_-]+$/.test(code)) return json({ error: "Invalid QR code" }, 400);
          const response = await fetch(
            `${supabaseUrl}/rest/v1/rpc/qroma_permanently_delete_trashed_qr`,
            {
              method: "POST",
              headers: { ...headers, "Content-Type": "application/json" },
              body: JSON.stringify({ p_code: code })
            }
          );
          if (!response.ok) {
            console.error("Permanent QR delete failed:", response.status, await response.text());
            return json({ error: "Could not permanently delete this QR code" }, 502);
          }
          const deleted = await response.json();
          if (deleted !== true) return json({ error: "QR code is not in the recycle bin or was already deleted" }, 404);
          return json({ success: true });
        } catch (error) {
          console.error("Permanent QR delete failed:", error);
          return json({ error: "Could not permanently delete this QR code" }, 502);
        }
      }

      // Move QR code to the recycle bin for 30 days (keep scan history and code reserved).
      if (url.pathname.startsWith("/api/qr/") && request.method === "DELETE") {
        try {
          const code = decodeURIComponent(url.pathname.slice("/api/qr/".length));
          if (!/^[a-zA-Z0-9_-]+$/.test(code)) return json({ error: "Invalid QR code" }, 400);
          const lockCheck = await fetch(
            `${supabaseUrl}/rest/v1/qr_codes?code=eq.${encodeURIComponent(code)}&deleted_at=is.null&select=is_locked&limit=1`,
            { headers }
          );
          if (!lockCheck.ok) return json({ error: "Could not verify QR lock. Please retry." }, 502);
          const lockRows = await lockCheck.json();
          if (!lockRows[0]) return json({ error: "QR code not found" }, 404);
          if (lockRows[0].is_locked) return json({ error: "This QR code is locked. Unlock it before deleting." }, 423);
          const deletedAt = new Date();
          const expiresAt = new Date(deletedAt.getTime() + 30 * 24 * 60 * 60 * 1000);
          const response = await fetch(
            `${supabaseUrl}/rest/v1/qr_codes?code=eq.${encodeURIComponent(code)}&deleted_at=is.null`,
            {
              method: "PATCH",
              headers: { ...headers, Prefer: "return=representation" },
              body: JSON.stringify({ deleted_at: deletedAt.toISOString(), expires_at: expiresAt.toISOString() })
            }
          );
          if (!response.ok) {
            console.error("Move QR to recycle bin failed:", response.status, await response.text());
            return json({ error: "Could not move QR code to the recycle bin" }, 502);
          }
          const moved = await response.json();
          if (!moved.length) return json({ error: "QR code not found" }, 404);
          return json({ success: true, deleted_at: deletedAt.toISOString(), expires_at: expiresAt.toISOString() });
        } catch (error) {
          console.error("Move QR to recycle bin failed:", error);
          return json({ error: "Could not move QR code to the recycle bin" }, 400);
        }
      }

      return json({ error: "API route not found" }, 404);
    }

    return new Response("Not Found", { status: 404 });
  },
  async scheduled(controller, env) {
    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error("Supabase settings are missing for recycle-bin cleanup");
    }
    const supabaseUrl = env.SUPABASE_URL.replace(/\/+$/, "");
    const response = await fetch(
      `${supabaseUrl}/rest/v1/rpc/qroma_purge_expired_qr_codes`,
      {
        method: "POST",
        headers: {
          apikey: env.SUPABASE_SERVICE_ROLE_KEY,
          Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
          "Content-Type": "application/json"
        },
        body: "{}"
      }
    );
    if (!response.ok) {
      throw new Error(`Recycle-bin cleanup failed: ${response.status} ${await response.text()}`);
    }
  }
};
