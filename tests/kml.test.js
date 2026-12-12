import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toKml, kmlColor } from '../js/kml.js';

const T0 = Date.UTC(2026, 9, 3, 0, 0, 0);
const pts = [
  { lat: 37.5, lon: 127.0, ele: 50, time: T0, seg: 0 },
  { lat: 37.5001, lon: 127.0001, ele: 51, time: T0 + 5000, seg: 0 },
  { lat: 37.5002, lon: 127.0002, ele: null, time: T0 + 60000, seg: 1 },
  { lat: 37.5003, lon: 127.0003, ele: 52, time: T0 + 65000, seg: 1 },
];

test('kmlColor: #rrggbb → aabbggrr', () => {
  assert.equal(kmlColor('#e8603c'), 'ff3c60e8');
  assert.equal(kmlColor('bad'), 'ff0000ff');
});

test('toKml: 일시정지 구간별 LineString, 경도·위도 순서, 종류 색', () => {
  const kml = toKml({ name: 'A & <B>', type: 'run', points: pts, stats: { distance: 1234 } });
  assert.match(kml, /^<\?xml/);
  assert.match(kml, /<kml xmlns="http:\/\/www\.opengis\.net\/kml\/2\.2">/);
  assert.equal((kml.match(/<LineString>/g) ?? []).length, 2);
  assert.match(kml, /127\.0000000,37\.5000000,50\.0/);
  assert.match(kml, /127\.0002000,37\.5002000\n/); // 고도 없으면 생략
  assert.match(kml, /<name>A &amp; &lt;B&gt;<\/name>/);
  assert.match(kml, /<color>ff3c60e8<\/color>/);
  assert.match(kml, /1\.23 km/);
  assert.match(kml, /<name>출발<\/name>/);
  assert.match(kml, /<name>도착<\/name>/);
});

test('toKml: 메모·사진은 경로 지점 위치, 위치 없으면 제외, CDATA 안전', () => {
  const kml = toKml(
    { name: 'x', type: 'hike', points: pts },
    {
      notes: [{ text: '정상 ]]> 도착', index: 3, time: T0 }, { text: '위치없음' }],
      photos: [{ index: 1, lat: null, lon: null }, { lat: 37.6, lon: 127.1 }],
    },
  );
  assert.match(kml, /<name>📝 정상 ]]&gt; 도착<\/name>/);
  assert.match(kml, /<!\[CDATA\[정상 ]]]]><!\[CDATA\[> 도착]]>/);
  assert.doesNotMatch(kml, /위치없음/);
  assert.match(kml, /📷 사진 1<\/name>[\s\S]*?<coordinates>127\.0001000,37\.5001000<\/coordinates>/);
  assert.match(kml, /📷 사진 2<\/name>[\s\S]*?<coordinates>127\.1000000,37\.6000000<\/coordinates>/);
});
