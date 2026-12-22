const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_URGENCIES = new Set([
  'Marca y contenido',
  'Web y captación',
  'IA y automatizaciones',
  'Proyecto integral',
]);

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'Método no permitido.' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ ok: false, error: 'Cuerpo JSON no válido.' });
    }
  }
  if (!body || typeof body !== 'object') {
    return res.status(400).json({ ok: false, error: 'Faltan los datos del formulario.' });
  }

  // Honeypot antispam: silently accept bots without sending emails
  if (body.company_fax && String(body.company_fax).trim() !== '') {
    return res.status(200).json({ ok: true, mode: 'filtered', message: 'Recibido.' });
  }

  const name = String(body.name || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  const website = String(body.website || '').trim();
  const message = String(body.message || '').replace(/\r\n/g, '\n').trim();
  const urgency = String(body.urgency || '').trim();
  const privacyAccepted = body.privacyAccepted === true;
  const turnstileToken = String(body.turnstileToken || '').trim();

  if (name.length < 2 || name.length > 120) {
    return res.status(400).json({ ok: false, field: 'name', error: 'Introduce tu nombre (mínimo 2 caracteres).' });
  }
  if (!EMAIL_RE.test(email) || email.length > 180) {
    return res.status(400).json({ ok: false, field: 'email', error: 'Introduce un email válido para que podamos responderte.' });
  }
  if (website.length > 200) {
    return res.status(400).json({ ok: false, field: 'website', error: 'La web o usuario de Instagram es demasiado largo.' });
  }
  if (message.length > 1000) {
    return res.status(400).json({ ok: false, field: 'message', error: 'El mensaje puede tener como máximo 1000 caracteres.' });
  }
  if (!ALLOWED_URGENCIES.has(urgency)) {
    return res.status(400).json({ ok: false, field: 'urgency', error: 'Selecciona en qué podemos ayudarte.' });
  }
  if (!privacyAccepted) {
    return res.status(400).json({ ok: false, field: 'privacyAccepted', error: 'Debes aceptar la Política de Privacidad para continuar.' });
  }

  // Optional Cloudflare Turnstile server-side verification
  const turnstileSecret = process.env.TURNSTILE_SECRET_KEY;
  if (turnstileSecret) {
    if (!turnstileToken) {
      return res.status(400).json({ ok: false, error: 'Completa la verificación antispam antes de enviar.' });
    }
    try {
      const formData = new URLSearchParams();
      formData.append('secret', turnstileSecret);
      formData.append('response', turnstileToken);
      const verifyResp = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        body: formData,
      });
      const verifyData = await verifyResp.json();
      if (!verifyData.success) {
        return res.status(400).json({ ok: false, error: 'La verificación antispam ha fallado. Inténtalo de nuevo.' });
      }
    } catch {
      return res.status(502).json({ ok: false, error: 'No se pudo validar la verificación antispam.' });
    }
  }

  // Check Resend configuration
  const resendKey = process.env.RESEND_API_KEY;
  const toEmail = process.env.CONTACT_TO_EMAIL || 'hola@4thisagency.com';
  const fromEmail = process.env.CONTACT_FROM_EMAIL || '4THIS Web <web@4thisagency.com>';

  if (!resendKey) {
    const missingEnv = ['RESEND_API_KEY'];
    if (!process.env.CONTACT_TO_EMAIL) missingEnv.push('CONTACT_TO_EMAIL');
    if (!process.env.CONTACT_FROM_EMAIL) missingEnv.push('CONTACT_FROM_EMAIL');
    return res.status(200).json({
      ok: true,
      mode: 'preview',
      missingEnv,
      message:
        'Formulario validado correctamente en modo preview. Para activar el envío real por email en producción falta configurar RESEND_API_KEY en Vercel. Mientras tanto puedes escribirnos directamente a hola@4thisagency.com.',
    });
  }

  // Send real email via Resend REST API
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #1D1D1F; max-width: 560px;">
      <p style="font-size: 12px; letter-spacing: 0.1em; text-transform: uppercase; color: #083AFD; font-weight: 700;">Nuevo lead · 4thisagency.com</p>
      <h2 style="margin: 8px 0 16px;">${escapeHtml(name)} dice hola!</h2>
      <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
        <tr><td style="padding: 8px 0; color: #5C5E64; width: 140px;">Nombre</td><td style="padding: 8px 0; font-weight: 600;">${escapeHtml(name)}</td></tr>
        <tr><td style="padding: 8px 0; color: #5C5E64;">Email</td><td style="padding: 8px 0;"><a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a></td></tr>
        <tr><td style="padding: 8px 0; color: #5C5E64;">Web / Instagram</td><td style="padding: 8px 0;">${escapeHtml(website || 'No indicado')}</td></tr>
        ${message ? `<tr><td style="padding: 8px 0; color: #5C5E64; vertical-align: top;">Proyecto</td><td style="padding: 8px 0; white-space: pre-wrap;">${escapeHtml(message)}</td></tr>` : ''}
        <tr><td style="padding: 8px 0; color: #5C5E64;">Prioridad</td><td style="padding: 8px 0; font-weight: 600; color: #083AFD;">${escapeHtml(urgency)}</td></tr>
        <tr><td style="padding: 8px 0; color: #5C5E64;">RGPD aceptado</td><td style="padding: 8px 0;">Sí</td></tr>
      </table>
    </div>
  `;

  try {
    const resendResp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [toEmail],
        reply_to: email,
        subject: `[4THIS Web] ${urgency} · ${name}`,
        html,
      }),
    });

    if (!resendResp.ok) {
      const detail = await resendResp.text().catch(() => '');
      return res.status(502).json({
        ok: false,
        error: 'No se pudo enviar el mensaje en este momento. Escríbenos a hola@4thisagency.com.',
        detail: detail.slice(0, 200),
      });
    }

    return res.status(200).json({
      ok: true,
      mode: 'live',
      message: 'Consulta recibida. Te responderemos en menos de 24 horas.',
    });
  } catch {
    return res.status(502).json({
      ok: false,
      error: 'Error de conexión al enviar. Escríbenos directamente a hola@4thisagency.com.',
    });
  }
}
