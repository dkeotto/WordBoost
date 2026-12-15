const allowedOrigins = [
  'https://wordboost.com.tr',
  'https://www.wordboost.com.tr',
  ...(process.env.FRONTEND_URL ? [String(process.env.FRONTEND_URL).replace(/\/$/, '')] : []),
  'http://localhost:5173',
  'http://localhost:3000',
];

function isAllowedOrigin(origin) {
  return !origin || allowedOrigins.includes(origin);
}

module.exports = { allowedOrigins, isAllowedOrigin };
