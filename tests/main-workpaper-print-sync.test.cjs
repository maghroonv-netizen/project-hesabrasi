'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'audit-google-auto-redesigned.html'), 'utf8');

test('main workpaper print clones the paginated preview pages, so row heights are shared', () => {
  const match = html.match(/function printPaper\(\)\{[\s\S]*?\n\}/) || html.match(/function printPaper\(\)\{[^\n]*\}/);
  assert.ok(match, 'main workpaper print handler exists');
  assert.match(match[0], /#mwPreview \.mw-paper/, 'print reads the same .mw-paper pages shown in preview');
  assert.doesNotMatch(match[0], /paginate\(|paginateContent\(/, 'print does not re-paginate with a separate layout');
});

test('row-height variables survive into print through the cloned page', () => {
  assert.match(html, /\.mw-paper\[style\*="--mw-user-title-row"\] \.mw-paper-table tbody tr:not\(\.mw-total\)>td\{height:var\(--mw-user-title-row\)!important\}/);
  assert.match(html, /\.mw-paper\[style\*="--mw-user-total-row"\] \.mw-paper-table tbody tr\.mw-total>td\{height:var\(--mw-user-total-row\)!important\}/);
  const match = html.match(/function printPaper\(\)\{[\s\S]*?\n\}/) || html.match(/function printPaper\(\)\{[^\n]*\}/);
  assert.doesNotMatch(match[0], /removeProperty\('--mw-user/, 'print does not strip the row-height variables');
});

test('main workpaper print keeps the preview background colours (header tint, zebra rows)', () => {
  const match = html.match(/function printPaper\(\)\{[\s\S]*?\n\}/) || html.match(/function printPaper\(\)\{[^\n]*\}/);
  assert.match(match[0], /\.mw-paper,\.mw-paper \*\{-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important\}/,
    'print forces exact colour printing so backgrounds are not stripped by the browser');
});
