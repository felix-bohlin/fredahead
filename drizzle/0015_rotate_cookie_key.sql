-- Rotates the HMAC key for signed cookies (src/lib/server/auth/keys.ts): the
-- next request generates a new one. Only WebAuthn ceremonies started in the
-- last 5 minutes are lost; members retry.
DELETE FROM `app_settings` WHERE `key` = 'cookie_key';
