// Builds one merged mesh from the world, skipping faces that touch a solid neighbour.
// Each face vertex is darkened by the blocks that sit around its corner (ambient
// occlusion) and every block gets a small tint, so walls and roofs read as 3D.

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

// darkness for 0, 1, 2 or 3 blocks around a corner
const AO_LEVELS = [0.55, 0.72, 0.87, 1.0];

function hash3(x, y, z) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 1000003) + Math.imul(z, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

export function buildGeometry(world, THREE) {
  const pos = [];
  const uv = [];
  const col = [];
  const idx = [];

  const SY = 96;
  const SXZ = SY * SY;

  // id -> solid, so the AO samples are one array read each
  const idSolid = new Uint8Array(256);
  BLOCKS.forEach((b, id) => { idSolid[id] = b && b.solid ? 1 : 0; });
  const data = world.data;

  const solidAt = (x, y, z) => {
    if (x < 0 || z < 0 || x >= SY || z >= SY || y < 0) return 0;
    const i = y * SXZ + z * SY + x;
    return i < data.length ? idSolid[data[i]] : 0;
  };

  for (let y = 0; y < world.data.length / (SY * SY); y++) {
    for (let z = 0; z < SY; z++) {
      for (let x = 0; x < SY; x++) {
        const id = world.get(x, y, z);
        if (id === 0) continue;
        const def = BLOCKS[id];
        if (!def || !def.tiles) continue;

        const tint = 0.94 + hash3(x, y, z) * 0.08;

        for (const f of FACES) {
          const nx = x + f.dir[0], ny = y + f.dir[1], nz = z + f.dir[2];
          if (solidAt(nx, ny, nz)) continue;

          // the two axes that run along this face
          const a = f.dir[0] !== 0 ? 0 : f.dir[1] !== 0 ? 1 : 2;
          const u = (a + 1) % 3;
          const v = (a + 2) % 3;

          const [u0, v0, u1, v1] = tileUV(def.tiles[f.side]);
          const base = pos.length / 3;
          for (let i = 0; i < 4; i++) {
            const c = f.corners[i];
            pos.push(x + c[0], y + c[1], z + c[2]);

            const tu = UVS[i][0], tv = UVS[i][1];
            uv.push(u0 + (u1 - u0) * tu, v0 + (v1 - v0) * tv);

            // sample the three blocks that touch this corner, on the open side
            const su = c[u] === 1 ? 1 : -1;
            const sv = c[v] === 1 ? 1 : -1;
            const p1 = [nx, ny, nz];
            const p2 = [nx, ny, nz];
            const p3 = [nx, ny, nz];
            p1[u] += su;
            p2[v] += sv;
            p3[u] += su; p3[v] += sv;
            const s1 = solidAt(p1[0], p1[1], p1[2]);
            const s2 = solidAt(p2[0], p2[1], p2[2]);
            const s3 = solidAt(p3[0], p3[1], p3[2]);
            const ao = Math.max(0, 3 - (s1 + s2 + s3 + (s1 && s2 ? 1 : 0)));

            const light = f.shade * AO_LEVELS[ao] * tint;
            col.push(light, light, light);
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
