import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const frontendDir = resolve(__dirname, '..');
const envProdPath = resolve(frontendDir, 'src/environments/environment.prod.ts');

const rawApiUrl = (process.env.NG_APP_API_URL ?? '').trim();

if (!rawApiUrl) {
  console.error(
    '[build:cloudflare] ERRO: Variável de ambiente NG_APP_API_URL não definida.\n' +
      'Configure NG_APP_API_URL na Cloudflare Pages com a URL HTTPS da API na Azure.\n' +
      'Exemplo: NG_APP_API_URL=https://skyline-drones-api.brazilsouth.cloudapp.azure.com',
  );
  process.exit(1);
}

let parsedUrl;
try {
  parsedUrl = new URL(rawApiUrl);
} catch {
  console.error(`[build:cloudflare] ERRO: NG_APP_API_URL inválida: "${rawApiUrl}"`);
  process.exit(1);
}

if (parsedUrl.protocol !== 'https:') {
  console.error(
    `[build:cloudflare] ERRO: NG_APP_API_URL deve usar HTTPS em produção (recebido: "${rawApiUrl}").`,
  );
  process.exit(1);
}

const normalizedApiUrl = rawApiUrl.replace(/\/+$/, '');
const originalContent = readFileSync(envProdPath, 'utf8');

const generatedContent = `export const environment = {\n  production: true,\n  apiUrl: ${JSON.stringify(normalizedApiUrl)},\n};\n`;

console.log(`[build:cloudflare] Compilando Angular apontando para API: ${normalizedApiUrl}`);

try {
  writeFileSync(envProdPath, generatedContent, 'utf8');
  const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const result = spawnSync(npmBin, ['run', 'build', '--', '--configuration', 'production'], {
    cwd: frontendDir,
    stdio: 'inherit',
    env: process.env,
  });

  if (result.error) {
    throw result.error;
  }
  process.exitCode = result.status ?? 1;
} finally {
  writeFileSync(envProdPath, originalContent, 'utf8');
}
