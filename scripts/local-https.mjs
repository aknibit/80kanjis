import { execFileSync } from 'node:child_process';
import { X509Certificate, createPrivateKey } from 'node:crypto';
import { chmod, mkdir, mkdtemp, readFile, rename, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const certificateDirectory = fileURLToPath(new URL('../.local-https/', import.meta.url));

function validPair(cert, key) {
  try {
    const certificate = new X509Certificate(cert);
    return certificate.checkIP('127.0.0.1') && certificate.checkHost('localhost')
      && Date.parse(certificate.validFrom) <= Date.now()
      && Date.parse(certificate.validTo) > Date.now() + 86400000
      && certificate.checkPrivateKey(createPrivateKey(key));
  } catch { return false; }
}

/** Local TLS material stays outside public/, source modules and the production build. */
export async function ensureLocalHttps(directory = certificateDirectory) {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const certPath = resolve(directory, 'cert.pem');
  const keyPath = resolve(directory, 'key.pem');
  try {
    const [cert, key] = await Promise.all([readFile(certPath), readFile(keyPath)]);
    if (validPair(cert, key)) {
      await chmod(keyPath, 0o600);
      return { cert, key };
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw new Error('No se pudo leer el certificado HTTPS local.');
  }
  const temporary = await mkdtemp(resolve(directory, 'generate-'));
  try {
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-sha256', '-nodes', '-days', '365',
      '-subj', '/CN=80kanjis local development',
      '-addext', 'subjectAltName=IP:127.0.0.1,DNS:localhost',
      '-addext', 'basicConstraints=critical,CA:FALSE', '-addext', 'extendedKeyUsage=serverAuth',
      '-keyout', resolve(temporary, 'key.pem'), '-out', resolve(temporary, 'cert.pem')],
    { stdio: 'pipe', timeout: 30000 });
    await chmod(resolve(temporary, 'key.pem'), 0o600);
    // Install only a complete generated pair; interruption is detected on the next launch.
    await rename(resolve(temporary, 'key.pem'), keyPath);
    await rename(resolve(temporary, 'cert.pem'), certPath);
    return { cert: await readFile(certPath), key: await readFile(keyPath) };
  } catch {
    throw new Error('No se pudo generar HTTPS local. Instala OpenSSL o proporciona .local-https/cert.pem y key.pem válidos para 127.0.0.1.');
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await ensureLocalHttps();
  console.log('Certificado local: ' + resolve(certificateDirectory, 'cert.pem'));
  console.log('Es autofirmado. Confía únicamente en este certificado de desarrollo desde tu navegador o llavero; no compartas key.pem.');
}
