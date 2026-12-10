const { spawn } = require('node:child_process');

try {
  const [profile = 'local', task = 'serve', ...args] = process.argv.slice(2);
  if (profile === 'production') throw new Error('Production setup is pending. No production profile is enabled.');
  if (!['local', 'dev'].includes(profile) || !['serve', 'build'].includes(task)) throw new Error('Choose local/dev and serve/build.');
  const options = task === 'serve'
    ? ['--configuration', 'development', '--proxy-config', profile === 'local' ? 'proxy.conf.json' : 'proxy.dev.conf.cjs']
    : ['--configuration', profile === 'local' ? 'development' : 'production'];
  console.log(`Dashboard ${profile.toUpperCase()}: ${profile === 'local' ? 'http://127.0.0.1:4000' : process.env.DEV_API_URL || 'https://dev.api.enerbuff.com'}`);
  const child = spawn(process.execPath, [require.resolve('@angular/cli/bin/ng.js'), task, ...options, ...args], { stdio: 'inherit', env: process.env });
  child.on('error', error => { console.error(error.message); process.exitCode = 1; });
  child.on('exit', code => { process.exitCode = code ?? 1; });
} catch (error) { console.error(error.message); process.exitCode = 1; }
