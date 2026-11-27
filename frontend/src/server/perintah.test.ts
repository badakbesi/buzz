import test from 'node:test';
import assert from 'node:assert/strict';
import { bantuan, handleArg, menitArg, ruangArg, sesudahArgPertama, teksBiasa, urai } from './perintah';

test('urai perintah slash', () => {
  assert.equal(urai('halo'), null);
  assert.equal(urai('//bukan perintah'), null);
  assert.deepEqual(urai('/KICK @Budi  spam terus '), { nama: 'kick', args: ['@Budi', 'spam', 'terus'], sisa: '@Budi  spam terus' });
  assert.deepEqual(urai('/part'), { nama: 'part', args: [], sisa: '' });
  assert.equal(urai('/')?.nama, undefined);
});

test('argumen', () => {
  assert.equal(teksBiasa('//ini teks'), '/ini teks');
  assert.equal(teksBiasa(' biasa '), 'biasa');
  assert.equal(handleArg('@@Budi_Sby'), 'Budi_Sby');
  assert.equal(handleArg(undefined), '');
  assert.equal(ruangArg('Lobi-Nusantara'), '#Lobi-Nusantara');
  assert.equal(ruangArg('#Bengkel-Rust'), '#Bengkel-Rust');
  assert.equal(ruangArg(''), '');
  assert.equal(menitArg(undefined, 10), 10);
  assert.equal(menitArg('0', 10), 0);
  assert.equal(menitArg('15', 10), 15);
  assert.equal(menitArg('x', 10), null);
  assert.equal(menitArg('-1', 10), null);
  const p = urai('/msg @Citra halo apa kabar')!;
  assert.equal(sesudahArgPertama(p), 'halo apa kabar');
  assert.equal(sesudahArgPertama(urai('/kick @Budi')!), '');
});

test('bantuan dua bahasa', () => {
  assert.match(bantuan('id'), /\/kick @user/);
  assert.match(bantuan('en'), /Buzz commands/);
});
