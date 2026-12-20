import test from 'node:test';
import assert from 'node:assert/strict';
import { strFromU8, inflateSync } from 'fflate';
import { TEMPLATES_CATALOG, getTemplateById } from '../templates/templatesCatalog';
import { createEmptyDocument, type ProjectDocument } from '../types/document';
import { encodeCard, decodeCard } from '../storage/cardLink';
import { applyTemplate, editPages, frameAt, pagesOf, resizeProject, totalDuration } from './pages';
import { commitHistory, createHistory, deserializeProject, redoHistory, serializeProject, undoHistory } from './documentOps';

const dinner = () => getTemplateById('album_spruce')!.build('es');
const content = (doc: ProjectDocument) => pagesOf(doc).map(p => p.items);

test('one-page files stay flat, and invalid page indices or nested pages cannot be imported', () => {
  const doc = createEmptyDocument();
  assert.deepEqual(deserializeProject(serializeProject(doc)), doc);
  assert.equal(editPages(doc, 'remove'), doc);
  const added = editPages(doc, 'blank');
  const removed = editPages(added, 'remove');
  assert.deepEqual(removed, doc);
  for (const invalid of [{ pageIndex: 2 }, { pageIndex: null }, { pageIndex: -1 }, { pageIndex: 0.1 },
    { otherPages: null }, { otherPages: [added] }, { otherPages: [null] }, { otherPages: [{...doc, duration: -1}] }]) {
    assert.throws(() => deserializeProject(JSON.stringify({ ...added, ...invalid })));
  }
});

test('selection, moving, undo and redo keep the correct page active', () => {
  const initial = createHistory(dinner());
  const [cover, message] = content(initial.present);
  const second = editPages(initial.present, 1);
  const moved = commitHistory({ ...initial, present: second }, editPages(second, 'previous'));
  assert.equal(moved.present.pageIndex, 0);
  assert.deepEqual(content(moved.present), [message, cover]);
  const undo = undoHistory(moved);
  assert.equal(undo.present.pageIndex, 1);
  assert.deepEqual(content(undo.present), [cover, message]);
  assert.deepEqual(redoHistory(undo).present, moved.present);
  assert.equal(editPages(second, 'next'), second);
  assert.equal(editPages(second, 99), second);
  assert.deepEqual(content(editPages(moved.present, 'next')), [cover, message]);
});

test('duplicate isolates layers and effects, including after saving with an interior page selected', () => {
  const doc = dinner();
  const copy = editPages(doc, 'duplicate');
  copy.items[0].x += 50;
  copy.effects.snow = 0.8;
  const restored = deserializeProject(serializeProject(copy));
  assert.equal(restored.pageIndex, 1);
  assert.equal(restored.effects.snow, 0.8);
  assert.equal(editPages(restored, 0).items[0].x, restored.items[0].x - 50);
  assert.deepEqual(content(editPages(restored, 'remove')), content(deserializeProject(serializeProject(doc))));
});

test('adding or replacing with a complete template preserves neighbouring pages, format and audio', () => {
  const doc = resizeProject(dinner(), 900, 1600);
  doc.audio.volume = 0.24;
  const template = getTemplateById('album_deer')!.build();
  const [cover, message] = content(doc);
  const imported = content(resizeProject(template, 900, 1600));
  for (const replace of [false, true]) {
    const next = applyTemplate(doc, template, replace);
    assert.equal(next.pageIndex, replace ? 0 : 1);
    assert.deepEqual(content(next), [...(replace ? [] : [cover]), ...imported, message]);
    for (const page of pagesOf(next)) {
      assert.equal(page.id, doc.id);
      assert.equal(page.audio.volume, 0.24);
      assert.deepEqual([page.width, page.height], [900, 1600]);
      assert.equal(page.otherPages, undefined);
    }
  }
});

test('the preview and exports observe exact boundaries for unequal durations', () => {
  const pages = pagesOf(dinner());
  pages[0].duration = 3;
  pages[1].duration = 15;
  assert.equal(totalDuration(pages), 18);
  assert.equal(frameAt(pages, -1).time, 0);
  assert.equal(frameAt(pages, 2.99).index, 0);
  assert.deepEqual(frameAt(pages, 3), { page: pages[1], index: 1, time: 0 });
  assert.equal(frameAt(pages, 18.5).time, 15);
});

test('links round-trip the entire gallery in three languages, always opening the cover', () => {
  assert.ok(TEMPLATES_CATALOG.filter(t => t.hasInside).length >= 6);
  for (const template of TEMPLATES_CATALOG) for (const lang of ['es', 'eu', 'en'] as const) {
    const doc = template.build(lang);
    const encoded = encodeCard(template.hasInside ? editPages(doc, 1) : doc, lang);
    assert.ok(encoded, template.id);
    const received = decodeCard(encoded);
    assert.equal(received.lang, lang);
    assert.equal(received.doc.pageIndex ?? 0, 0);
    const texts = (project: ProjectDocument) => content(project).map(items =>
      items.flatMap(i => i.type === 'text' && i.visible ? [i.text] : []));
    assert.deepEqual(texts(received.doc), texts(doc));
    assert.equal(pagesOf(received.doc).length, template.hasInside ? 2 : 1);
  }
});

test('render links exclude private data and reject attachments, oversized or malformed cards', () => {
  const doc = dinner();
  doc.name = 'private-name';
  doc.items[0].visible = false;
  doc.items[1].name = 'private-layer';
  assert.equal(doc.items[0].type, 'text');
  doc.items[0].text = 'private-text';
  const encoded = encodeCard(doc, 'eu')!;
  const bytes = Uint8Array.from(atob(encoded.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
  const raw = strFromU8(inflateSync(bytes));
  assert.ok(!raw.includes('private-') && !raw.includes(doc.id));
  assert.equal(decodeCard(encoded).doc.items.length, doc.items.length - 1);
  const voice = { ...doc, audio: { ...doc.audio, voiceKey: 'voice' } };
  assert.equal(encodeCard(voice, 'es'), null);
  const attachment = { ...doc.items[0], type: 'photo', assetKey: 'photo' } as unknown as ProjectDocument['items'][number];
  doc.otherPages![0].items.push(attachment);
  assert.equal(encodeCard(doc, 'es'), null);
  for (const bad of ['', 'bad%url', '1234', 'a'.repeat(5501)]) assert.throws(() => decodeCard(bad));
});
