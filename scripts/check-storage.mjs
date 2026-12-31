import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import ts from 'typescript';

/** Audit native storage access in authored code, not unused defaults inside a pinned OIDC library. */
export async function checkStorageSources() {
  const paths = (await readdir('src', { recursive: true })).filter((path) => path.endsWith('.ts') && !path.endsWith('.test.ts'));
  for (const path of paths) {
    const source = ts.createSourceFile(path, await readFile('src/' + path, 'utf8'), ts.ScriptTarget.Latest, true);
    function inspect(node) {
      if (ts.isIdentifier(node) && ['localStorage', 'sessionStorage', 'indexedDB'].includes(node.text)) {
        if (path === 'auth/storage.ts' && node.text !== 'indexedDB'
          && ts.isPropertyAccessExpression(node.parent) && node.parent.expression.getText(source) === 'window') return;
        const property = node.parent;
        const call = property?.parent;
        const allowed = node.text === 'localStorage' && ts.isPropertyAccessExpression(property)
          && ['getItem', 'setItem', 'removeItem'].includes(property.name.text) && ts.isCallExpression(call)
          && ts.isStringLiteral(call.arguments[0])
          && /^80kanjis-(theme|difficulty|flashcards|help)$/.test(call.arguments[0].text);
        assert.ok(allowed, 'Unauthorized browser storage in src/' + path + ': ' + node.text);
      }
      if (ts.isPropertyAccessExpression(node) && node.expression.getText(source) === 'document' && node.name.text === 'cookie') {
        assert.fail('Auth uses no application cookies: src/' + path);
      }
      ts.forEachChild(node, inspect);
    }
    inspect(source);
  }
}
