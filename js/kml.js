// KML 2.2 내보내기 (Google 내 지도·Google Earth 가져오기용). 순수 문자열 생성.
// 경로는 일시정지 구간마다 LineString 으로 나누고, 출발·도착·메모·사진 위치는 Placemark 로 넣음.
// 사진 이미지는 KML 에 넣을 수 없으므로 위치와 설명만 담음.

import { getType } from './activity-types.js';
import { escapeXml } from './gpx.js';

/** '#rrggbb' → KML 색상 'aabbggrr' */
export function kmlColor(hex, alpha = 'ff') {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex ?? ''));
  if (!m) return `${alpha}0000ff`;
  return `${alpha}${m[3]}${m[2]}${m[1]}`.toLowerCase();
}

function coord(p) {
  const ele = Number.isFinite(p.ele) ? `,${p.ele.toFixed(1)}` : '';
  return `${p.lon.toFixed(7)},${p.lat.toFixed(7)}${ele}`;
}

// 사진·메모 위치: 지도 표시와 같게 경로 지점(index)을 우선, 없으면 자체 좌표
function placeOf(item, points) {
  const p = Number.isInteger(item.index) ? points[item.index] : null;
  if (p) return p;
  if (Number.isFinite(item.lat) && Number.isFinite(item.lon)) return { lat: item.lat, lon: item.lon };
  return null;
}

function cdata(s) {
  return `<![CDATA[${String(s ?? '').replace(/]]>/g, ']]]]><![CDATA[>')}]]>`;
}

function timeText(ms) {
  return Number.isFinite(ms) ? new Date(ms).toISOString() : '';
}

function pointPlacemark({ name, style, description, place, time }) {
  return [
    '    <Placemark>',
    `      <name>${escapeXml(name)}</name>`,
    description ? `      <description>${cdata(description)}</description>` : null,
    Number.isFinite(time) ? `      <TimeStamp><when>${timeText(time)}</when></TimeStamp>` : null,
    `      <styleUrl>#${style}</styleUrl>`,
    `      <Point><coordinates>${coord({ lat: place.lat, lon: place.lon })}</coordinates></Point>`,
    '    </Placemark>',
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * 활동을 KML 2.2 문자열로 직렬화
 * @param {{ name: string, type: string, points: import('./geo.js').TrackPoint[], stats?: { distance?: number } }} activity
 * @param {{ notes?: Array<{ text: string, index?: number, lat?: number, lon?: number, time?: number }>,
 *           photos?: Array<{ index?: number, lat?: number|null, lon?: number|null, time?: number }> }} [extras]
 */
export function toKml({ name, type, points, stats }, { notes = [], photos = [] } = {}) {
  const t = getType(type);
  const bySeg = new Map();
  for (const p of points) {
    if (!bySeg.has(p.seg)) bySeg.set(p.seg, []);
    bySeg.get(p.seg).push(p);
  }
  const lines = [...bySeg.values()]
    .filter((pts) => pts.length >= 2)
    .map((pts) => `        <LineString><tessellate>1</tessellate><coordinates>\n${pts.map(coord).join('\n')}\n        </coordinates></LineString>`);
  const first = points[0];
  const last = points[points.length - 1];
  const distKm = Number.isFinite(stats?.distance) ? `${(stats.distance / 1000).toFixed(2)} km` : '';
  const trackDesc = [`${t.icon} ${t.label}`, distKm, timeText(first?.time).slice(0, 10)].filter(Boolean).join(' · ');

  const marks = [];
  if (first) marks.push(pointPlacemark({ name: '출발', style: 'start', place: first, time: first.time }));
  if (last && points.length > 1) marks.push(pointPlacemark({ name: '도착', style: 'end', place: last, time: last.time }));
  notes.forEach((n, i) => {
    const place = placeOf(n, points);
    if (!place) return;
    const text = String(n.text ?? '');
    const title = text.replace(/\s+/g, ' ').trim().slice(0, 30) || `메모 ${i + 1}`;
    marks.push(pointPlacemark({ name: `📝 ${title}`, style: 'note', description: text, place, time: n.time }));
  });
  photos.forEach((ph, i) => {
    const place = placeOf(ph, points);
    if (!place) return;
    marks.push(pointPlacemark({ name: `📷 사진 ${i + 1}`, style: 'photo', place, time: ph.time }));
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<kml xmlns="http://www.opengis.net/kml/2.2">',
    '  <Document>',
    `    <name>${escapeXml(name)}</name>`,
    `    <description>${cdata(trackDesc)}</description>`,
    `    <Style id="track"><LineStyle><color>${kmlColor(t.color)}</color><width>5</width></LineStyle></Style>`,
    `    <Style id="start"><IconStyle><color>${kmlColor('#2e9e5b')}</color></IconStyle></Style>`,
    `    <Style id="end"><IconStyle><color>${kmlColor('#d64545')}</color></IconStyle></Style>`,
    `    <Style id="note"><IconStyle><color>${kmlColor('#f2c230')}</color></IconStyle></Style>`,
    `    <Style id="photo"><IconStyle><color>${kmlColor('#2f7fd8')}</color></IconStyle></Style>`,
    '    <Placemark>',
    `      <name>${escapeXml(name)}</name>`,
    `      <description>${cdata(trackDesc)}</description>`,
    '      <styleUrl>#track</styleUrl>',
    '      <MultiGeometry>',
    ...lines,
    '      </MultiGeometry>',
    '    </Placemark>',
    ...marks,
    '  </Document>',
    '</kml>',
    '',
  ].join('\n');
}
