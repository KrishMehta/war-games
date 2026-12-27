// Regenerate the engraving with node --import tsx scripts/valley-chart.mjs
import { readFileSync, writeFileSync } from 'node:fs';

import { Ground } from '../src/sim/land.ts';

const soil = readFileSync('public/world/valley.bin');
const land = new Ground(new Int16Array(soil.buffer, soil.byteOffset, soil.byteLength/2));
const cols = 72, rows = 46, scale = 20;
const grid = Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: cols + 1 }, (_, i) =>
  land.base((i - cols/2)*22, (j - rows/2)*22)));

// Link crossings of each contour at the cell edges, then round the bends
// with quadratic splines. A quarter-metre offset avoids coincident edges.
function contours(level) {
  const edges = new Map();
  const join = (a,b) => {
    if (!edges.has(a)) edges.set(a, []);
    edges.get(a).push(b);
  };
  const point = (x, y) => Math.round(x*scale) + ' ' + Math.round(y*scale);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const p = [];
    for (const [u,v,s,t] of [[0,0,1,0],[1,0,1,1],[0,1,1,1],[0,0,0,1]]) {
      const a = grid[y+v][x+u], b = grid[y+t][x+s];
      if ((a < level) === (b < level)) continue;
      const r = (level-a)/(b-a);
      p.push(point(x+u+(s-u)*r, y+v+(t-v)*r));
    }
    for (let i=0; i<p.length; i+=2) {
      if (p[i] === p[i+1]) continue;
      join(p[i],p[i+1]);
      join(p[i+1],p[i]);
    }
  }
  const paths = [];
  const trace = start => {
    const steps = [start];
    let current = start;
    while (edges.get(current)?.length) {
      const next = edges.get(current).pop();
      const peers = edges.get(next);
      peers.splice(peers.indexOf(current),1);
      steps.push(next);
      current = next;
    }
    if (steps.length < 4) return;
    const coords = steps.map(q => q.split(' ').map(Number));
    const mid = i => coords[i].map((v,k) => Math.round((v+coords[i+1][k])/2)).join(' ');
    const loop = start === current;
    let d = 'M' + (loop ? mid(0) : start) + 'Q';
    for (let i=1; i<steps.length-1; i++) d += steps[i] + ' ' + mid(i) + ' ';
    paths.push(d + current + ' ' + (loop ? mid(0)+'Z' : current));
  };
  for (const [start, links] of edges) if (links.length === 1) trace(start);
  for (const start of edges.keys()) trace(start);
  return paths.join('');
}

let body = '';
for (let level = -264; level <= 480; level += 36) {
  const paths = contours(level+.25);
  if (paths) body += `<path stroke-width="${(level+264)%108 ? 0.72 : 1.45}" d="${paths}"/>\n`;
}
writeFileSync('src/valley-chart.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cols*scale} ${rows*scale}" stroke="#d8b97b" fill="none">
<title>Flight valley contours. Alpine terrain adapted from swissALTI3D, ©swisstopo.</title>
${body}</svg>\n`);
