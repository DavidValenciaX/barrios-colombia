// @vitest-environment happy-dom
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { hydrateIcons, icon, neighborhoodThumbnail } from '../../src/icons.ts';
import { makeNeighborhood, square } from './fixtures.ts';

test('icons are decorative and an unknown name falls back to the pin', () => {
  assert.match(icon('search'), /^<svg [^>]*aria-hidden="true">/);
  assert.notEqual(icon('search'), icon('pin'));
  assert.equal(icon('no existe'), icon('pin'));
});

test('hydration only fills marked elements inside the given root', () => {
  document.body.innerHTML = '<div id="in"><i data-icon="close"></i><b></b></div><i id="out" data-icon="close"></i>';
  hydrateIcons(document.getElementById('in')!);
  assert.ok(document.querySelector('#in i svg'));
  assert.equal(document.querySelector('#in b')!.innerHTML, '');
  assert.equal(document.getElementById('out')!.innerHTML, '');
  hydrateIcons();
  assert.ok(document.querySelector('#out svg'));
});

test('a thumbnail fits the outline in its box with north up', () => {
  const svg = neighborhoodThumbnail(makeNeighborhood());
  assert.equal(svg.getAttribute('viewBox'), '0 0 36 36');
  assert.equal(svg.getAttribute('aria-hidden'), 'true');
  // The ring starts at the south-west corner: left and bottom, 4 units from each edge.
  assert.equal(svg.querySelector('path')!.getAttribute('d'), 'M4.0,32.0 L32.0,32.0 L32.0,4.0 L4.0,4.0 L4.0,32.0Z');
});

test('a thumbnail draws holes and every part of a multipolygon', () => {
  const withHole = [...square().coordinates, ...square(-75.297, 2.903, 0.004).coordinates];
  const svg = neighborhoodThumbnail(makeNeighborhood({}, {
    type: 'MultiPolygon', coordinates: [withHole, square(-75.28, 2.9).coordinates],
  }));
  const path = svg.querySelector('path')!;
  assert.equal(path.getAttribute('d')!.match(/M/g)?.length, 3);
  assert.equal(path.getAttribute('fill-rule'), 'evenodd');
});
