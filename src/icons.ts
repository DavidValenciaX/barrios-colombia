import { geometryBounds } from './data.ts';
import type { Neighborhood } from './data.ts';

const paths: Record<string, string> = {
  search: '<circle cx="10.7" cy="10.7" r="6.7"/><path d="m16 16 4.2 4.2"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7v.1"/>',
  pin: '<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  expand: '<path d="M9 4H4v5M15 4h5v5M20 15v5h-5M9 20H4v-5"/><path d="m4 4 5 5m11-5-5 5m5 11-5-5M4 20l5-5"/>',
  back: '<path d="m11 5-7 7 7 7M4 12h16"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
  link: '<path d="m10 14 4-4M9 16l-2 2a4.2 4.2 0 0 1-6-6l5-5a4.2 4.2 0 0 1 6 0m0 10a4.2 4.2 0 0 0 6 0l5-5a4.2 4.2 0 0 0-6-6l-2 2" transform="translate(1 0) scale(.92)"/>',
  external: '<path d="M14 4h6v6M20 4 10 14M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-5"/>',
  pointer: '<path d="m5 3 14 9-7 1-3 7-4-17Z"/>',
};

export function icon(name: string): string {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.pin}</svg>`;
}

export function hydrateIcons(root: ParentNode = document): void {
  for (const element of root.querySelectorAll<HTMLElement>('[data-icon]')) {
    element.innerHTML = icon(element.dataset.icon!);
  }
}

export function neighborhoodThumbnail(feature: Neighborhood): SVGSVGElement {
  const [[south, west], [north, east]] = geometryBounds(feature.geometry);
  const scale = 28 / Math.max(east - west, north - south, 0.000001);
  const horizontal = (36 - (east - west) * scale) / 2;
  const vertical = (36 - (north - south) * scale) / 2;
  const polygons = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
  const pathData = polygons.flatMap((polygon) => polygon.map((ring) => ring.map(([lng, lat], i) =>
    `${i ? 'L' : 'M'}${((lng - west) * scale + horizontal).toFixed(1)},${((north - lat) * scale + vertical).toFixed(1)}`,
  ).join(' ') + 'Z')).join(' ');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 36 36');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('neighborhood-thumbnail');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', pathData);
  path.setAttribute('fill-rule', 'evenodd');
  svg.append(path);
  return svg;
}
