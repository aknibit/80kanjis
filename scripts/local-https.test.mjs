import assert from 'node:assert/strict';
import { X509Certificate } from 'node:crypto';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { request, createServer } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { ensureLocalHttps } from './local-https.mjs';

test('local HTTPS uses a reusable loopback certificate and a private key, and repairs an invalid pair', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), '80kanjis-https-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const first = await ensureLocalHttps(directory);
  const certificate = new X509Certificate(first.cert);
  assert.equal(certificate.checkIP('127.0.0.1'), '127.0.0.1');
  assert.equal(certificate.checkHost('localhost'), 'localhost');
  assert.equal(certificate.checkHost('example.com'), undefined);
  assert.equal((await stat(join(directory, 'key.pem'))).mode & 0o777, 0o600);
  const again = await ensureLocalHttps(directory);
  assert.deepEqual(first, again);
  assert.deepEqual(await readFile(join(directory, 'cert.pem')), first.cert);
  await writeFile(join(directory, 'key.pem'), 'invalid development fixture');
  const repaired = await ensureLocalHttps(directory);
  assert.notDeepEqual(repaired.cert, first.cert);
});

test('local HTTPS completes a verified TLS handshake for 127.0.0.1 without disabling certificate validation', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), '80kanjis-tls-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const pair = await ensureLocalHttps(directory);
  const server = createServer(pair, (_request, response) => response.end('secure local development'));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const address = server.address();
  const body = await new Promise((resolve, reject) => {
    request({ hostname: '127.0.0.1', port: address.port, ca: pair.cert }, (response) => {
      assert.equal(response.socket.authorized, true);
      let text = '';
      response.setEncoding('utf8').on('data', (chunk) => { text += chunk; });
      response.on('end', () => resolve(text));
    }).on('error', reject).end();
  });
  assert.equal(body, 'secure local development');
});
