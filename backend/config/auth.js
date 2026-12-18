// Settings for sign-in sessions. Loaded after dotenv, so JWT_SECRET comes from .env.

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET || JWT_SECRET.length < 32) {
  throw new Error(
    "JWT_SECRET is missing or too short (min 32 characters). " +
      "Generate one with: node -e \"console.log(require('crypto').randomBytes(48).toString('hex'))\"",
  );
}

module.exports = {
  JWT_SECRET,
  COOKIE_NAME: "helpdesk_session",
  SESSION_HOURS: 8,
  isProduction: process.env.NODE_ENV === "production",
};
