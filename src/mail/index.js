const nodemailer = require('nodemailer');

/** Railway bazen True/1; MAIL_FORCE_SMTP string karsilastirmasi yanlis sonuc vermesin */
function envIsTrue(name) {
  const v = String(process.env[name] ?? '').trim().toLowerCase();
  return v === 'true' || v === '1' || v === 'yes';
}

/** Gmail app sifresi genelde 16 karakter; aradaki bosluklar SMTP'de hata yapabiliyor */
const SMTP_USER = String(process.env.EMAIL_USER || '').trim();
const SMTP_PASS = String(process.env.EMAIL_PASS || '').replace(/\s+/g, '').trim();

/** Brevo SMTP: auth kullanici genelde xxx@smtp-brevo.com; From ayri dogrulanmis adres olmali */
function smtpFromHeader() {
  const raw = String(process.env.EMAIL_FROM || process.env.SMTP_FROM || '').trim();
  if (raw) {
    return raw.replace(/^["']+|["']+$/g, '');
  }
  return `"WordBoost" <${SMTP_USER}>`;
}

// NODEMAILER CONFIG (SMTP fallback; Railway/Render IP'lerinde Gmail bazen reddeder)
const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST || 'smtp.gmail.com',
  port: Number(process.env.EMAIL_PORT) || 587,
  secure: process.env.EMAIL_SECURE === 'true',
  auth: {
    user: SMTP_USER,
    pass: SMTP_PASS
  },
  tls: {
    rejectUnauthorized: false
  },
  // Varsayılan 2 dakika: şifre sıfırlama isteği o kadar bekletilmesin.
  connectionTimeout: 15000,
  greetingTimeout: 15000,
  debug: process.env.NODE_ENV !== 'production',
  logger: process.env.NODE_ENV !== 'production'
});

const MAIL_SEND_TIMEOUT_MS = 15000;

/**
 * Resend HTTP API (Önerilen: bulut sunucularda SMTP yerine daha güvenilir teslimat)
 * https://resend.com/docs/api-reference/emails/send-email
 */
async function sendMailViaResend({ to, subject, html, text }) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return { success: false, error: 'RESEND_API_KEY not set' };
  }

  const from = process.env.RESEND_FROM || 'WordBoost <onboarding@resend.dev>';

  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), MAIL_SEND_TIMEOUT_MS);

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject,
        html,
        text: text || undefined
      }),
      signal: controller.signal
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      console.error('Resend API error:', res.status, data);
      return {
        success: false,
        error: data.message || data.name || `Resend ${res.status}`
      };
    }

    console.log('Resend mail sent:', data.id);
    return { success: true, messageId: data.id };
  } catch (err) {
    console.error('Resend request failed:', err);
    return { success: false, error: err.message || 'Resend failed' };
  } finally {
    clearTimeout(t);
  }
}

/**
 * Brevo (Sendinblue) Transactional API
 * Domain gerekmez: app.brevo.com -> Senders & IP -> gonderici e-postayi dogrula
 * https://developers.brevo.com/reference/sendtransacemail
 */
function brevoSenderEmail() {
  return String(process.env.BREVO_FROM_EMAIL || process.env.EMAIL_USER || SMTP_USER || '').trim();
}

async function sendMailViaBrevo({ to, subject, html, text }) {
  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) {
    return { success: false, error: 'BREVO_API_KEY not set' };
  }

  const fromEmail = brevoSenderEmail();
  const fromName = String(process.env.BREVO_FROM_NAME || 'WordBoost').trim();

  if (!fromEmail) {
    return {
      success: false,
      error: 'BREVO_FROM_EMAIL veya EMAIL_USER (gonderici) ayarla; Brevo panelinde bu adresi dogrula'
    };
  }

  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), MAIL_SEND_TIMEOUT_MS);

  try {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'Content-Type': 'application/json',
        'api-key': apiKey
      },
      body: JSON.stringify({
        sender: { name: fromName, email: fromEmail },
        to: [{ email: to }],
        subject,
        htmlContent: html,
        textContent: text || undefined
      }),
      signal: controller.signal
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      console.error('Brevo API error:', res.status, data);
      return {
        success: false,
        error: data.message || data.code || `Brevo ${res.status}`
      };
    }

    console.log('Brevo mail sent:', data.messageId);
    return { success: true, messageId: data.messageId };
  } catch (err) {
    console.error('Brevo request failed:', err);
    return { success: false, error: err.message || 'Brevo failed' };
  } finally {
    clearTimeout(t);
  }
}

console.log(
  '[Mail] MAIL_FORCE_SMTP=%s | BREVO_API_KEY=%s | BREVO_FROM_EMAIL=%s',
  envIsTrue('MAIL_FORCE_SMTP') ? 'true (Brevo/Resend API atlanir, sadece SMTP)' : 'false/empty',
  process.env.BREVO_API_KEY ? 'set' : 'MISSING',
  brevoSenderEmail() || '(bos ? BREVO_FROM_EMAIL veya EMAIL_USER gerek)'
);

/**
 * onboarding@resend.dev = Resend "sandbox" gonderici; sadece hesapta dogrulanmis
 * alici adreslerine izin verir. Gercek kullanicilara mail icin domain dogrula veya SMTP kullan.
 */
function shouldSkipResendSandbox() {
  const from = (process.env.RESEND_FROM || '').toLowerCase();
  return from.includes('onboarding@resend.dev');
}

async function sendVerificationEmail(email, username, code) {
  console.log(`Sending verification email to ${email}...`);

  // Unicode escapes: e-posta istemcilerinde UTF-8 dogru gorunsun (kaynak dosya kodlamasindan bagimsiz)
  const subject = 'WordBoost \u2014 Do\u011frulama kodu';
  const text = `Merhaba ${username},

Hesab\u0131n\u0131 do\u011frulamak i\u00E7in kodun: ${code}

Bu kod 1 saat s\u00FCreyle ge\u00E7erlidir.

\u2014 WordBoost`;
  const html = `<!DOCTYPE html>
<html lang="tr">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
<meta charset="utf-8" />
</head>
<body style="margin:0;padding:0;background:#fafafa;">
        <div style="font-family: 'Segoe UI', Arial, Helvetica, sans-serif; padding: 24px; color: #333; max-width: 560px;">
          <h2 style="color: #FF9F1C;">WordBoost</h2>
          <p>Merhaba <strong>${username}</strong>,</p>
          <p>Hesab\u0131n\u0131 do\u011frulamak i\u00E7in a\u015fa\u011f\u0131daki kodu kullanabilirsin:</p>
          <div style="background: #f4f4f4; padding: 15px; border-radius: 10px; font-size: 24px; font-weight: bold; text-align: center; letter-spacing: 5px; color: #333;">
            ${code}
          </div>
          <p>Bu kod 1 saat s\u00FCreyle ge\u00E7erlidir.</p>
          <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;">
          <p style="font-size: 12px; color: #999;">Bu i\u015Flemi sen yapmad\u0131ysan bu e-postay\u0131 yok sayabilirsin.</p>
        </div>
</body>
</html>`;

  // Zorunlu SMTP (Gmail vb.) ? Brevo/Resend kullanma
  if (envIsTrue('MAIL_FORCE_SMTP')) {
    if (!SMTP_USER || !SMTP_PASS) {
      console.error('SMTP skipped: EMAIL_USER / EMAIL_PASS not set');
      return { success: false, error: 'No mail provider configured (set BREVO_API_KEY, RESEND_API_KEY or EMAIL_*)' };
    }
    const mailPromise = transporter.sendMail({
      from: smtpFromHeader(),
      to: email,
      subject,
      text,
      html
    });
    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('SMTP timeout')), MAIL_SEND_TIMEOUT_MS)
    );
    try {
      const info = await Promise.race([mailPromise, timeoutPromise]);
      console.log('SMTP mail sent:', info.messageId);
      const accepted = Array.isArray(info.accepted) ? info.accepted : [];
      const rejected = Array.isArray(info.rejected) ? info.rejected : [];
      if (!accepted.includes(email)) {
        return {
          success: false,
          error: `SMTP rejected: ${rejected.join(', ') || 'unknown'}`
        };
      }
      return { success: true, messageId: info.messageId };
    } catch (error) {
      console.error('SMTP send failed:', error);
      return { success: false, error: error.message || 'Mail sending failed' };
    }
  }

  // 1) Brevo ? domain gerekmez; gonderici Brevo'da dogrulanmis olmali
  // 2) Resend ? yedek
  // BREVO_API_KEY varken basarisizlikta Gmail SMTP'ye DUSME (Railway'de timeout + yaniltici "SMTP timeout")
  const skipResend = shouldSkipResendSandbox() && SMTP_USER && SMTP_PASS;
  let lastMailError = null;

  if (process.env.BREVO_API_KEY) {
    const br = await sendMailViaBrevo({ to: email, subject, html, text });
    if (br.success) return br;
    lastMailError = br.error;
    console.warn('Brevo failed:', br.error);
  }

  if (process.env.RESEND_API_KEY && !skipResend) {
    const resendResult = await sendMailViaResend({ to: email, subject, html, text });
    if (resendResult.success) return resendResult;
    lastMailError = resendResult.error;
    console.warn('Resend failed:', resendResult.error);
  } else if (skipResend && shouldSkipResendSandbox()) {
    console.log('Skipping Resend (onboarding@resend.dev sandbox); using SMTP for all recipients.');
  }

  if (process.env.BREVO_API_KEY) {
    return {
      success: false,
      error:
        lastMailError ||
        'Brevo failed. Panelde API anahtarini etkinlestir (Transactional / Send emails).'
    };
  }

  // 3) SMTP (Gmail vb.) ? sadece BREVO_API_KEY yokken
  if (!SMTP_USER || !SMTP_PASS) {
    console.error('SMTP skipped: EMAIL_USER / EMAIL_PASS not set');
    return { success: false, error: 'No mail provider configured (set BREVO_API_KEY, RESEND_API_KEY or EMAIL_*)' };
  }

  const mailPromise = transporter.sendMail({
    from: smtpFromHeader(),
    to: email,
    subject,
    text,
    html
  });

  const timeoutPromise = new Promise((_, reject) =>
    setTimeout(() => reject(new Error('SMTP timeout')), MAIL_SEND_TIMEOUT_MS)
  );

  try {
    const info = await Promise.race([mailPromise, timeoutPromise]);
    console.log('SMTP mail sent:', info.messageId);
    const accepted = Array.isArray(info.accepted) ? info.accepted : [];
    const rejected = Array.isArray(info.rejected) ? info.rejected : [];
    if (!accepted.includes(email)) {
      return {
        success: false,
        error: `SMTP rejected: ${rejected.join(', ') || 'unknown'}`
      };
    }
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error('SMTP send failed:', error);
    return { success: false, error: error.message || 'Mail sending failed' };
  }
}


let mailTransportVerified = false;

async function ensureMailTransport() {
  if (mailTransportVerified) return true;

  try {
    await transporter.verify();
    mailTransportVerified = true;
    console.log("Mail transport ready");
    return true;
  } catch (error) {
    console.error("Mail transport verification failed:", error);
    return false;
  }
}

async function sendPasswordResetEmail(email, resetCode) {
  const subject = 'WordBoost \u2014 \u015Eifre s\u0131f\u0131rlama';
  const text = `Merhaba,

\u015Eifreni s\u0131f\u0131rlamak i\u00E7in kodun: ${resetCode}

Bu kod 1 saat s\u00FCreyle ge\u00E7erlidir.

\u2014 WordBoost`;
  const html = `<!DOCTYPE html>
<html lang="tr">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
<meta charset="utf-8" />
</head>
<body style="margin:0;padding:0;background:#fafafa;">
    <div style="font-family: 'Segoe UI', Arial, Helvetica, sans-serif; padding: 24px; color: #333; max-width: 560px;">
      <h2 style="color: #FF9F1C;">\u015Eifre s\u0131f\u0131rlama</h2>
      <p>\u015Eifreni s\u0131f\u0131rlamak i\u00E7in a\u015fa\u011f\u0131daki kodu kullan:</p>
      <div style="background: #f4f4f4; padding: 15px; border-radius: 10px; font-size: 24px; font-weight: bold; text-align: center;">${resetCode}</div>
      <p style="font-size: 12px; color: #999; margin-top: 16px;">Bu kod 1 saat s\u00FCreyle ge\u00E7erlidir.</p>
      <p style="font-size: 12px; color: #999;">Bu i\u015Flemi sen yapmad\u0131ysan bu e-postay\u0131 yok sayabilirsin.</p>
    </div>
</body>
</html>`;

  if (envIsTrue('MAIL_FORCE_SMTP')) {
    if (!SMTP_USER || !SMTP_PASS) {
      return { success: false, error: 'No mail provider configured' };
    }
    const transportOk = await ensureMailTransport();
    if (!transportOk) {
      return { success: false, error: 'Mail transport is not ready' };
    }
    try {
      const info = await transporter.sendMail({
        from: smtpFromHeader(),
        to: email,
        subject,
        text,
        html
      });
      const accepted = Array.isArray(info.accepted) ? info.accepted : [];
      const rejected = Array.isArray(info.rejected) ? info.rejected : [];
      if (!accepted.includes(email)) {
        return {
          success: false,
          error: `SMTP rejected: ${rejected.join(', ') || 'unknown'}`
        };
      }
      return { success: true, messageId: info.messageId };
    } catch (error) {
      console.error('Password reset mail failed:', error);
      return { success: false, error: error.message || 'Mail sending failed' };
    }
  }

  const skipResend = shouldSkipResendSandbox() && SMTP_USER && SMTP_PASS;
  let lastPwMailError = null;

  if (process.env.BREVO_API_KEY) {
    const br = await sendMailViaBrevo({ to: email, subject, html, text });
    if (br.success) return br;
    lastPwMailError = br.error;
    console.warn('Brevo password reset failed:', br.error);
  }

  if (process.env.RESEND_API_KEY && !skipResend) {
    const r = await sendMailViaResend({ to: email, subject, html, text });
    if (r.success) return r;
    lastPwMailError = r.error;
    console.warn('Resend password reset failed:', r.error);
  }

  if (process.env.BREVO_API_KEY) {
    return {
      success: false,
      error:
        lastPwMailError ||
        'Brevo failed. Panelde API anahtarini etkinlestir (Transactional / Send emails).'
    };
  }

  if (!SMTP_USER || !SMTP_PASS) {
    return { success: false, error: 'No mail provider configured' };
  }

  const transportOk = await ensureMailTransport();
  if (!transportOk) {
    return { success: false, error: 'Mail transport is not ready' };
  }

  try {
    const info = await transporter.sendMail({
      from: smtpFromHeader(),
      to: email,
      subject,
      text,
      html
    });

    const accepted = Array.isArray(info.accepted) ? info.accepted : [];
    const rejected = Array.isArray(info.rejected) ? info.rejected : [];

    if (!accepted.includes(email)) {
      return {
        success: false,
        error: `SMTP rejected: ${rejected.join(', ') || 'unknown'}`
      };
    }

    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error('Password reset mail failed:', error);
    return { success: false, error: error.message || 'Mail sending failed' };
  }
}

/** Sağlık kontrolü için: yapılandırılmış mail sağlayıcıları + transport doğrulama durumu. */
function getMailStatus() {
  const providers = [];
  if (process.env.BREVO_API_KEY) providers.push('brevo');
  if (process.env.RESEND_API_KEY) providers.push('resend');
  if (SMTP_USER && SMTP_PASS) providers.push('smtp');
  return {
    configured: providers.length > 0,
    providers,
    transportVerified: mailTransportVerified,
  };
}

module.exports = {
  envIsTrue,
  SMTP_USER,
  SMTP_PASS,
  smtpFromHeader,
  transporter,
  MAIL_SEND_TIMEOUT_MS,
  sendMailViaResend,
  brevoSenderEmail,
  sendMailViaBrevo,
  shouldSkipResendSandbox,
  sendVerificationEmail,
  ensureMailTransport,
  sendPasswordResetEmail,
  getMailStatus,
};
