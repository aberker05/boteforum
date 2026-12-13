import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  stripMarkdownForSearch,
  stripMarkdownForExcerpt,
  sanitizeCardPreviewContent,
  buildContextualExcerpt,
} from '@/lib/searchIndexCache';

describe('Arama İndeksi Temizleme ve Bağlamsal Özet (searchIndexCache.ts)', () => {
  it('Base64 görsel yüklerini arama metninden ve kart önizlemesinden tamamen arındırır', () => {
    const fakeB64 = 'data:image/png;base64,' + 'A'.repeat(2000);
    const md = `# Başlık\nMerhaba **dünya** ![ekran](${fakeB64}) ve \`kod\``;

    const searchClean = stripMarkdownForSearch(md);
    assert.equal(searchClean.includes('base64'), false);
    assert.equal(searchClean.includes('AAAA'), false);
    assert.match(searchClean, /Başlık/);

    const excerpt = stripMarkdownForExcerpt(md);
    assert.equal(excerpt.includes('base64'), false);
    assert.match(excerpt, /\[Görsel\]/);

    const cardPreview = sanitizeCardPreviewContent(md, 200);
    assert.equal(cardPreview.includes('data:image/png;base64'), false);
    assert.ok(cardPreview.length <= 240);
  });

  it('aranan terimin geçtiği bağlam penceresini kırpar', () => {
    const longText =
      'Başlangıç metni oldukça uzun bir giriş paragrafından oluşuyor ve devam ediyor. ' +
      'Burada PostgreSQL bileşik indeks optimizasyonu anlatılmaktadır. ' +
      'Son kısımda ek notlar yer almaktadır.';
    const snippet = buildContextualExcerpt(longText, ['postgresql'], 90);
    assert.match(snippet, /PostgreSQL/i);
    assert.ok(snippet.length <= 96);
  });
});

describe('Supabase Şema Güvenlik Değişmezleri (supabase/schema.sql)', () => {
  it('public şemadaki her tablo için RLS etkinleştirilmiş ve anon/authenticated erişimi kapatılmıştır', () => {
    const schemaSql = readFileSync(
      join(process.cwd(), 'supabase', 'schema.sql'),
      'utf8'
    );

    const createdTables = Array.from(
      schemaSql.matchAll(/CREATE TABLE IF NOT EXISTS\s+"([^"]+)"/g)
    ).map((m) => m[1]);

    assert.ok(createdTables.length >= 15, 'Beklenen çekirdek ve yardımcı tablolar bulunmalıdır');

    for (const table of createdTables) {
      const rlsPattern = new RegExp(
        `ALTER TABLE\\s+"${table}"\\s+ENABLE ROW LEVEL SECURITY;`,
        'i'
      );
      assert.match(
        schemaSql,
        rlsPattern,
        `"${table}" tablosu için ENABLE ROW LEVEL SECURITY eksik!`
      );
    }

    const revokeIndex = schemaSql.indexOf(
      'REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;'
    );
    assert.ok(revokeIndex > 0, 'REVOKE ALL güvenlik satırı eksik!');

    const lastCreateTableIndex = schemaSql.lastIndexOf('CREATE TABLE IF NOT EXISTS');
    assert.ok(
      revokeIndex > lastCreateTableIndex,
      'REVOKE ALL satırı tüm CREATE TABLE tanımlarından sonra gelmelidir!'
    );
  });
});
