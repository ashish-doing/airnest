'use strict';
const crypto = require('crypto');

const COOKIE = 'an_id';
const ONE_YEAR_S = 60 * 60 * 24 * 365;

const sign = (id, secret) => crypto.createHmac('sha256', secret).update(id).digest('base64url');

function readCookie(header, name) {
  if (!header) return null;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0 && part.slice(0, idx).trim() === name) return part.slice(idx + 1).trim();
  }
  return null;
}

function verify(value, secret) {
  if (!value) return null;
  const [id, sig] = value.split('.');
  if (!id || !sig) return null;
  const expected = sign(id, secret);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? id : null;
}

/**
 * Anonymous, signed, HttpOnly member identity. No sign-up, no personal data:
 * the cookie only proves "this is the same browser as before".
 */
function sessionMiddleware({ secret, secure }) {
  return (req, res, next) => {
    let id = verify(readCookie(req.headers.cookie, COOKIE), secret);
    if (!id) {
      id = crypto.randomUUID();
      const attrs = [`${COOKIE}=${id}.${sign(id, secret)}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${ONE_YEAR_S}`];
      if (secure) attrs.push('Secure');
      res.append('Set-Cookie', attrs.join('; '));
    }
    req.memberId = id;
    next();
  };
}

module.exports = { sessionMiddleware, sign, verify };
