import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createDefaultAnimation, type PhotoItem, type TextItem } from '../types/document';
import { scenes, sceneUrl, type Scene } from '../templates/illustrations';
import { TEMPLATES_CATALOG } from '../templates/templatesCatalog';
import { deserializeProject, duplicateSelectedItems, groupSelectedItems, serializeProject } from './documentOps';
import { fitPage, fitTextLines, formats, placePhoto } from './layout';

const template = (id: string) => TEMPLATES_CATALOG.find(t => t.id === id)!;

test('all illustrated cards have local artwork and independent editable layers in every locale', () => {
  assert.equal(new Set(TEMPLATES_CATALOG.map(t => t.id)).size, TEMPLATES_CATALOG.length);
  assert.ok(TEMPLATES_CATALOG.length >= 52);
  for (const scene of Object.keys(scenes) as Scene[]) {
    const card = template('illustration_' + scene);
    assert.ok(existsSync('public' + sceneUrl(scene)));
    for (const lang of ['es', 'eu', 'en'] as const) {
      const doc = card.build(lang);
      assert.equal(doc.name, scenes[scene][lang]);
      assert.equal(doc.background.scene, scene);
      assert.ok(doc.items.some(i => i.type === 'text' && !i.locked));
      assert.notEqual(doc.id, card.build(lang).id);
      assert.equal(deserializeProject(serializeProject(doc)).background.scene, scene);
    }
  }
});

test('page conversion keeps the original center and translates drawing and animation paths', () => {
  const page = template('tpl_foto_duende').build();
  page.items[1].animation.pathPoints = [0, 0, 1200, 900];
  const story = formats.find(f => f.label.includes('9:16'))!;
  const resized = fitPage(page, story.w, story.h);
  assert.equal(resized.width / resized.height, 9 / 16);
  assert.deepEqual(resized.items[1].animation.pathPoints, [0, 462.5, 900, 1137.5]);
  assert.equal(resized.items[0].type, 'magic');
  assert.equal(resized.items[0].points[0], 37.5);
  assert.equal(resized.items[0].y, 462.5);
  const title = resized.items.at(-1)!;
  assert.equal(title.type, 'text');
  assert.equal(title.fontSize, 54 * 0.75);
  assert.equal(page.width, 1200);
});

test('line fitting wraps whole words, preserves explicit breaks and scales long names', () => {
  const field = { width: 100, height: 45, fontSize: 20, lineHeight: 1.2 } as TextItem;
  const measure = (str: string) => str.length * 10;
  assert.deepEqual(fitTextLines('Gabon Zoriontsuak', field, measure).lines, ['Gabon', 'Zoriontsuak']);
  assert.deepEqual(fitTextLines('Ane\nIker', field, measure).lines, ['Ane', 'Iker']);
  assert.equal(fitTextLines('12345678901234567890', field, measure).scale, 0.5);
  assert.equal(fitTextLines('', field, measure).scale, 1);
});

test('a photo fills the selected frame before other free frames and retains the layer order', () => {
  const { items } = template('tpl_postal_polaroid_familia').build();
  const slots = items.filter(i => i.type === 'shape' && i.photoSlot);
  const photo: PhotoItem = {
    id: 'my-photo', type: 'photo', name: 'Photo', x: 0, y: 0, width: 320, height: 320, rotation: 0,
    scaleX: 1, scaleY: 1, opacity: 1, visible: true, locked: false, animation: createDefaultAnimation(),
    assetKey: 'blob_local', mask: 'circle', baubleCapColor: '#ffffff', frameStyle: 'none',
    frameColor: '#ffffff', borderWidth: 3, cropX: 0, cropY: 0, cropZoom: 1,
    filters: { brightness: 0, contrast: 0, saturation: 0, grayscale: false, sepia: false },
  };
  const replaced = placePhoto(items, photo, [slots[1].id]);
  const frame = replaced[items.indexOf(slots[1])];
  assert.equal(frame.id, photo.id);
  assert.equal(frame.rotation, slots[1].rotation);
  assert.equal(frame.width, slots[1].width);
  const filled = placePhoto(replaced, { ...photo, id: 'second' }, []);
  assert.equal(filled.filter(i => i.type === 'photo').length, 2);
  assert.equal(filled.length, items.length);
  assert.equal(placePhoto(filled, photo, []).length, items.length + 1);
});

test('duplicated groups move independently and malformed project files are rejected', () => {
  const doc = template('illustration_holly').build();
  const ids = doc.items.map(item => item.id);
  const grouped = groupSelectedItems(doc.items, ids);
  const { items, newIds } = duplicateSelectedItems(grouped, ids);
  const copies = items.filter(i => newIds.includes(i.id));
  assert.equal(new Set(copies.map(i => i.groupId)).size, 1);
  assert.notEqual(grouped[0].groupId, copies[0].groupId);
  assert.throws(() => deserializeProject('{"version":"1.0.0","items":[]}'));
  assert.throws(() => deserializeProject(JSON.stringify({ ...doc, width: -2 })));
});
