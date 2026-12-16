import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyEasing,
  applySceneChoreography,
  evaluateAnimationAtTime,
  samplePolylineAtIntervals,
} from './animationEngine';
import { computeSmartSnap } from './smartGuides';
import {
  computePointerAngleDeg,
  normalizeAngleDeg,
  rotateByStep,
  snapRotationAngle,
} from './transformMath';
import { CARD_FONTS, FONT_PAIRINGS } from '../i18n/translations';
import {
  alignSelectedItems,
  commitHistory,
  createHistory,
  deserializeProject,
  distributeSelectedItems,
  duplicateSelectedItems,
  groupSelectedItems,
  moveItemLayer,
  redoHistory,
  serializeProject,
  undoHistory,
  ungroupSelectedItems,
} from './documentOps';
import {
  applyQuickMagicAction,
  createCraftsWorkshopDoc,
  createSnowglobeWorkshopDoc,
  createSnowmanWorkshopDoc,
  createSurpriseGiftWorkshopDoc,
  createTreeWorkshopDoc,
  generateMagicChristmasCard,
} from './magicComposer';
import { TEMPLATES_CATALOG } from '../templates/templatesCatalog';
import {
  CHARACTER_STYLE_GROUPS,
  SVG_ASSET_MANIFEST,
  getAssetById,
  getCharactersByStyle,
} from '../assets/svgLibrary';
import { createDefaultAnimation, createEmptyDocument, type ShapeItem } from '../types/document';
import { stripWhiteBackgroundPixels } from './spriteProcessor';

test('animation engine evaluates deterministic transforms at arbitrary timestamps', () => {
  assert.equal(applyEasing(0, 'easeInOut'), 0);
  assert.equal(applyEasing(1, 'easeInOut'), 1);

  const fadeAnim = { ...createDefaultAnimation(), type: 'fadeIn' as const, startTime: 1, duration: 2, repeat: false, easing: 'linear' as const };
  assert.equal(evaluateAnimationAtTime(fadeAnim, 0.5).opacityMul, 0);
  assert.equal(evaluateAnimationAtTime(fadeAnim, 2.0).opacityMul, 0.5);
  assert.equal(evaluateAnimationAtTime(fadeAnim, 3.5).opacityMul, 1);

  const spinAnim = { ...createDefaultAnimation(), type: 'spin' as const, startTime: 0, duration: 4, intensity: 1, repeat: true, easing: 'linear' as const };
  assert.equal(evaluateAnimationAtTime(spinAnim, 1).dRotation, 90);
  assert.equal(evaluateAnimationAtTime(spinAnim, 5).dRotation, 90);

  const pathAnim = {
    ...createDefaultAnimation(),
    type: 'followPath' as const,
    startTime: 0,
    duration: 2,
    repeat: false,
    easing: 'linear' as const,
    pathPoints: [0, 0, 100, 200],
  };
  const mid = evaluateAnimationAtTime(pathAnim, 1);
  assert.deepEqual(mid.overridePos, { x: 50, y: 100 });
});

test('polyline interval sampler distributes garland bulbs evenly along curved paths', () => {
  const samples = samplePolylineAtIntervals([0, 0, 100, 0, 100, 100], 50);
  assert.equal(samples.length, 5);
  assert.equal(samples[0].x, 0);
  assert.equal(samples[2].x, 100);
  assert.equal(samples[4].y, 100);
});

test('document history undo/redo, layers, grouping, alignment, and serialization work reliably', () => {
  const base = createEmptyDocument({ name: 'Test Card' });
  const makeBox = (id: string, x: number): ShapeItem => ({
    id,
    name: id,
    type: 'shape',
    shapeKind: 'rect',
    x,
    y: 100,
    width: 100,
    height: 100,
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
    opacity: 1,
    visible: true,
    locked: false,
    fill: '#B91C2E',
    stroke: 'transparent',
    strokeWidth: 0,
    cornerRadius: 8,
    craftMaterial: 'none',
    animation: createDefaultAnimation(),
  });

  let hist = createHistory(base);
  const withItems = { ...base, items: [makeBox('a', 100), makeBox('b', 300), makeBox('c', 900)] };
  hist = commitHistory(hist, withItems);
  assert.equal(hist.present.items.length, 3);

  hist = undoHistory(hist);
  assert.equal(hist.present.items.length, 0);

  hist = redoHistory(hist);
  assert.equal(hist.present.items.length, 3);

  const moved = moveItemLayer(hist.present.items, 'a', 'top');
  assert.equal(moved[moved.length - 1].id, 'a');

  const grouped = groupSelectedItems(hist.present.items, ['a', 'b']);
  assert.ok(grouped[0].groupId);
  assert.equal(grouped[0].groupId, grouped[1].groupId);
  const ungrouped = ungroupSelectedItems(grouped, ['a']);
  assert.equal(ungrouped[0].groupId, undefined);
  assert.equal(ungrouped[1].groupId, undefined);

  const aligned = alignSelectedItems(hist.present.items, ['a'], 'centerX', 1200, 900);
  assert.equal(aligned[0].x, 550);

  const distributed = distributeSelectedItems(hist.present.items, ['a', 'b', 'c'], 'horizontal');
  assert.equal(distributed[1].x, 500);

  const dup = duplicateSelectedItems(hist.present.items, ['a']);
  assert.equal(dup.items.length, 4);
  assert.equal(dup.newIds.length, 1);

  const raw = serializeProject(hist.present);
  const parsed = deserializeProject(raw);
  assert.equal(parsed.version, '1.0.0');
  assert.equal(parsed.items.length, 3);
});

test('all 40 templates build valid independent editable items referencing existing SVG manifest assets', () => {
  assert.ok(TEMPLATES_CATALOG.length >= 40, `Expected at least 40 templates, found ${TEMPLATES_CATALOG.length}`);
  assert.ok(SVG_ASSET_MANIFEST.length >= 60);

  for (const tpl of TEMPLATES_CATALOG) {
    const doc = tpl.build();
    assert.equal(doc.version, '1.0.0');
    assert.ok(doc.items.length >= 3, `Template ${tpl.id} must have multiple editable items`);
    for (const item of doc.items) {
      if (item.type === 'svg') {
        assert.ok(getAssetById(item.assetId), `Missing SVG asset ${item.assetId} in template ${tpl.id}`);
      }
    }
  }
});

test('all 5 special workshops and Magia Navideña actions generate valid compositions', () => {
  const tree = createTreeWorkshopDoc();
  assert.equal(tree.workshopMode, 'tree');
  assert.ok(tree.items.length >= 8);

  const snowman = createSnowmanWorkshopDoc({ hatStyle: 'txapela' });
  assert.equal(snowman.workshopMode, 'snowman');
  assert.ok(snowman.items.length >= 10);

  const globe = createSnowglobeWorkshopDoc();
  assert.equal(globe.snowglobe.enabled, true);

  const surprise = createSurpriseGiftWorkshopDoc();
  assert.equal(surprise.surpriseGift.enabled, true);

  const crafts = createCraftsWorkshopDoc();
  assert.equal(crafts.workshopMode, 'crafts');

  const magic = generateMagicChristmasCard('eu', 42);
  assert.ok(magic.items.length >= 6);

  const lit = applyQuickMagicAction(magic, 'turnOnLights', 'eu');
  assert.equal(lit.effects.lightsOn, true);
  const snowy = applyQuickMagicAction(lit, 'addSnow', 'eu');
  assert.ok(snowy.effects.snow >= 0.35);
});

test('white background stripper removes outer white pixels while preserving enclosed white character details', () => {
  // 10x10 synthetic sprite: white background, dark outline box [2..7, 2..7], pure white interior [3..6, 3..6]
  const w = 10;
  const h = 10;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = (y * w + x) * 4;
      const onOutline =
        (x >= 2 && x <= 7 && (y === 2 || y === 7)) || (y >= 2 && y <= 7 && (x === 2 || x === 7));
      if (onOutline) {
        rgba[p] = 45;
        rgba[p + 1] = 35;
        rgba[p + 2] = 30;
        rgba[p + 3] = 255;
      } else {
        rgba[p] = 255;
        rgba[p + 1] = 255;
        rgba[p + 2] = 255;
        rgba[p + 3] = 255;
      }
    }
  }

  const bounds = stripWhiteBackgroundPixels(rgba, w, h);
  // Outer corner (0,0) must be transparent
  assert.equal(rgba[3], 0);
  // Enclosed white interior pixel (5,5) — e.g. Santa beard / Snowman belly — must remain opaque!
  assert.equal(rgba[(5 * w + 5) * 4 + 3], 255);
  // Bounds must tighten around the dark outline [2..7]
  assert.equal(bounds.minX, 2);
  assert.equal(bounds.minY, 2);
  assert.equal(bounds.maxX, 7);
  assert.equal(bounds.maxY, 7);
});

test('all 7 artistic drawing styles, 18+ illustrated characters, and 8 decorative frames render valid assets', () => {
  assert.equal(CHARACTER_STYLE_GROUPS.length, 7);
  for (const grp of CHARACTER_STYLE_GROUPS) {
    const chars = getCharactersByStyle(grp.id);
    assert.ok(chars.length >= 2, `Style group ${grp.id} should have at least 2 characters`);
  }

  const illustratedChars = SVG_ASSET_MANIFEST.filter((a) => a.isCharacter && Boolean(a.imageUrl));
  assert.ok(illustratedChars.length >= 18, `Expected at least 18 illustrated characters, found ${illustratedChars.length}`);

  const decorativeFrames = SVG_ASSET_MANIFEST.filter((a) => !a.isCharacter && a.category === 'frames');
  assert.ok(decorativeFrames.length >= 8, `Expected at least 8 decorative frames, found ${decorativeFrames.length}`);

  for (const entry of SVG_ASSET_MANIFEST) {
    const rendered = entry.renderSvg(entry.defaultColors).trim();
    assert.ok(rendered.startsWith('<svg'), `Asset ${entry.id} did not render valid SVG`);
    assert.ok(rendered.endsWith('</svg>'), `Asset ${entry.id} missing closing </svg>`);
  }
});

test('new expressive animations, one-click scene choreography, smart guides, and accessories pack work accurately', () => {
  // 5 new animation types
  const popMid = evaluateAnimationAtTime(
    { ...createDefaultAnimation(), type: 'popIn', startTime: 0, duration: 1, repeat: false },
    0.5
  );
  assert.ok(popMid.dScaleX > 0.7 && popMid.opacityMul > 0.7);

  const driftMid = evaluateAnimationAtTime(
    { ...createDefaultAnimation(), type: 'snowfallDrift', startTime: 0, duration: 3, repeat: true },
    0.75
  );
  assert.ok(Math.abs(driftMid.dx) > 1);

  const heart = evaluateAnimationAtTime(
    { ...createDefaultAnimation(), type: 'heartbeat', startTime: 0, duration: 1.5, repeat: true },
    0.15
  );
  assert.ok(heart.dScaleX > 1.0);

  const twinkle = evaluateAnimationAtTime(
    { ...createDefaultAnimation(), type: 'sparkleTwinkle', startTime: 0, duration: 2, repeat: true },
    0.5
  );
  assert.ok(twinkle.glowBoost > 0);

  const sleigh = evaluateAnimationAtTime(
    { ...createDefaultAnimation(), type: 'sleighFly', startTime: 0, duration: 2.5, repeat: true },
    1.25
  );
  assert.ok(sleigh.dy < 0);

  // One-click scene choreography
  const baseDoc = TEMPLATES_CATALOG[0].build();
  const cascaded = applySceneChoreography(baseDoc, 'cascade');
  assert.ok(cascaded.items.some((i) => i.animation.type !== 'none'));
  const party = applySceneChoreography(baseDoc, 'party');
  assert.ok(party.items.some((i) => i.animation.type === 'bounce' || i.animation.type === 'heartbeat'));
  const cleared = applySceneChoreography(party, 'clear');
  assert.ok(cleared.items.every((i) => i.animation.type === 'none'));

  // Smart alignment guides snap to canvas center and sibling edges
  const snapCenter = computeSmartSnap(
    { id: 'm', x: 503, y: 352, width: 200, height: 200 },
    [{ id: 's', x: 100, y: 350, width: 120, height: 200 }],
    1200,
    900,
    10
  );
  assert.equal(snapCenter.snappedX, 500);
  assert.equal(snapCenter.snappedY, 350);
  assert.ok(snapCenter.guides.length >= 2);

  // Accessories pack + total studio raster count
  const accessories = SVG_ASSET_MANIFEST.filter((a) => a.category === 'accessories');
  assert.ok(accessories.length >= 16, `Expected at least 16 accessories, found ${accessories.length}`);
  const totalIllustrated = SVG_ASSET_MANIFEST.filter((a) => Boolean(a.imageUrl));
  assert.ok(totalIllustrated.length >= 24, `Expected at least 24 studio raster illustrations, found ${totalIllustrated.length}`);
});

test('Canva rotation math snaps magnetically and 26 curated Google Fonts + 10 pairings are registered', () => {
  assert.equal(normalizeAngleDeg(270), -90);
  assert.equal(normalizeAngleDeg(-270), 90);
  assert.equal(normalizeAngleDeg(360), 0);
  assert.equal(Math.round(computePointerAngleDeg(100, 100, 200, 100)), 0);
  assert.equal(Math.round(computePointerAngleDeg(100, 100, 100, 200)), 90);

  // Magnetic snap within 5 degrees of 0, 45, 90
  const nearZero = snapRotationAngle(3.2);
  assert.equal(nearZero.angle, 0);
  assert.equal(nearZero.snapped, true);

  const near45 = snapRotationAngle(43.5);
  assert.equal(near45.angle, 45);
  assert.equal(near45.snapped, true);

  // Free angle outside snap zone
  const free = snapRotationAngle(22.4);
  assert.equal(free.angle, 22);
  assert.equal(free.snapped, false);

  // Shift 15-degree step snap
  const step15 = snapRotationAngle(23, { step15: true });
  assert.equal(step15.angle, 30);
  assert.equal(step15.snapped, true);

  // Alt disableSnap
  const altFree = snapRotationAngle(44.2, { disableSnap: true });
  assert.equal(altFree.angle, 44);
  assert.equal(altFree.snapped, false);

  assert.equal(rotateByStep(170, 20), -170);
  assert.equal(rotateByStep(0, -90), -90);

  // 26 curated Google Fonts & 10 pairings
  assert.ok(CARD_FONTS.length >= 26, `Expected at least 26 fonts, found ${CARD_FONTS.length}`);
  assert.ok(FONT_PAIRINGS.length >= 10, `Expected at least 10 font pairings, found ${FONT_PAIRINGS.length}`);
  for (const f of CARD_FONTS) {
    assert.ok(f.id.length > 0 && f.category.length > 0);
  }
});



