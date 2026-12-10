module.exports = {
  '/dashboard/**': {
    target: process.env.DEV_API_URL || 'https://dev.api.enerbuff.com',
    secure: true,
    changeOrigin: true,
    cookieDomainRewrite: '',
    headers: { origin: 'https://dev.dr.enerbuff.com' },
  },
};
