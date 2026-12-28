// Builds one merged mesh from the world, skipping faces that touch a solid neighbour.

import { BLOCKS, tileUV } from './blocks.js';

// dir, side index in BLOCKS.tiles (0 top, 1 bottom, 2 side), shade, corners
const FACES = [
  { dir: [0, 1, 0], side: 0, shade: 1.0, corners: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]] },
  { dir: [0, -1, 0], side: 1, shade: 0.62, corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { dir: [1, 0, 0], side: 2, shade: 0.86, corners: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] },
  { dir: [-1, 0, 0], side: 2, shade: 0.86, corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { dir: [0, 0, 1], side: 2, shade: 0.93, corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { dir: [0, 0, -1], side: 2, shade: 0.93, corners: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]] },
];

const UVS = [[0, 0], [1, 0], [1, 1], [0, 1]];

export function buildGeometry(world, THREE) {
  const pos = [];
  const uv = [];
  const col = [];
  const idx = [];

  for (let y = 0; y < world.data.length / (96 * 96); y++) {
    for (let z = 0; z < 96; z++) {
      for (let x = 0; x < 96; x++) {
        const id = world.get(x, y, z);
        if (id === 0) continue;
        const def = BLOCKS[id];
        if (!def || !def.tiles) continue;

        for (const f of FACES) {
          const nx = x + f.dir[0], ny = y + f.dir[1], nz = z + f.dir[2];
          const nid = world.get(nx, ny, nz);
          if (nid !== 0 && BLOCKS[nid] && BLOCKS[nid].solid) continue;

          const [u0, v0, u1, v1] = tileUV(def.tiles[f.side]);
          const base = pos.length / 3;
          for (let i = 0; i < 4; i++) {
            const c = f.corners[i];
            pos.push(x + c[0], y + c[1], z + c[2]);
            const tu = UVS[i][0], tv = UVS[i][1];
            uv.push(u0 + (u1 - u0) * tu, v0 + (v1 - v0) * tv);
            col.push(f.shade, f.shade, f.shade);
          }
          idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
      }
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
