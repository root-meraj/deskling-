// Turns the CC0 Quaternius animation libraries into one small file that any humanoid skeleton can play.
// node tools/build-motions.mjs UAL1_Standard.glb UAL2_Standard.glb assets/motions.bin
// Each frame stores how far every bone has turned from its rest pose, in world space, so the target's own bone axes do not matter.
import fs from 'node:fs';
import * as THREE from 'three';

const [a, b, out] = process.argv.slice(2), FPS = 24;
const CLIPS = ['Idle_Loop', 'Idle_Talking_Loop', 'Walk_Loop', 'Walk_Formal_Loop', 'Jog_Fwd_Loop', 'Dance_Loop', 'Sitting_Enter', 'Sitting_Idle_Loop', 'Sitting_Talking_Loop', 'Sitting_Exit', 'Jump_Start', 'Jump_Loop', 'Jump_Land', 'Crouch_Idle_Loop',
  'Roll', 'Punch_Jab', 'Punch_Cross', 'Hit_Head', 'Hit_Chest', 'Interact', 'Swim_Idle_Loop', 'Spell_Simple_Enter', 'Spell_Simple_Idle_Loop', 'Spell_Simple_Shoot', 'Spell_Simple_Exit',
  'Idle_FoldArms_Loop', 'Idle_No_Loop', 'Yes', 'Chest_Open', 'Consume', 'LayToIdle', 'Melee_Hook', 'NinjaJump_Start', 'NinjaJump_Idle_Loop', 'NinjaJump_Land', 'OverhandThrow', 'Zombie_Idle_Loop', 'Idle_TalkingPhone_Loop'];

function open(file) {
  const buf = fs.readFileSync(file), len = buf.readUInt32LE(12), j = JSON.parse(buf.toString('utf8', 20, 20 + len)), bin = buf.subarray(28 + len);
  const read = (i) => { const x = j.accessors[i], v = j.bufferViews[x.bufferView], n = x.count * { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 }[x.type]; if (x.componentType !== 5126) throw new Error('only float data is supported'); const at = bin.byteOffset + (v.byteOffset ?? 0) + (x.byteOffset ?? 0); return new Float32Array(bin.buffer.slice(at, at + n * 4)); };
  const nodes = j.nodes.map((n) => { const o = new THREE.Object3D(); o.name = n.name; if (n.translation) o.position.fromArray(n.translation); if (n.rotation) o.quaternion.fromArray(n.rotation); if (n.scale) o.scale.fromArray(n.scale); return o; });
  const top = new THREE.Object3D(); j.nodes.forEach((n, i) => (n.children ?? []).forEach((c) => nodes[i].add(nodes[c]))); nodes.forEach((n) => n.parent ?? top.add(n));
  return { j, read, nodes, top };
}
function sample(times, values, size, t) {
  let i = 0; while (i < times.length - 1 && times[i + 1] <= t) i++;
  const k = Math.min(i + 1, times.length - 1), w = k === i ? 0 : THREE.MathUtils.clamp((t - times[i]) / (times[k] - times[i]), 0, 1), at = (n) => Array.from(values.subarray(n * size, n * size + size));
  return size === 4 ? new THREE.Quaternion().fromArray(at(i)).slerp(new THREE.Quaternion().fromArray(at(k)), w) : new THREE.Vector3().fromArray(at(i)).lerp(new THREE.Vector3().fromArray(at(k)), w);
}

let bones, rest; const clips = [], data = [], drop = [];
for (const file of [a, b]) {
  const { j, read, nodes, top } = open(file), skin = j.skins[0], ibm = read(skin.inverseBindMatrices);
  const names = skin.joints.map((i) => j.nodes[i].name).filter((n) => !/leaf|^root$/.test(n)); bones ??= names; if (names.join() !== bones.join()) throw new Error('the two libraries use different skeletons');
  top.updateMatrixWorld(true); const armature = nodes[skin.joints[0]].parent.matrixWorld, home = {};
  skin.joints.forEach((n, i) => { const p = new THREE.Vector3(), q = new THREE.Quaternion(); new THREE.Matrix4().copy(armature).multiply(new THREE.Matrix4().fromArray(ibm, i * 16).invert()).decompose(p, q, new THREE.Vector3()); home[j.nodes[n].name] = { p, q, node: nodes[n] }; });
  rest ??= Object.fromEntries(Object.entries(home).map(([n, h]) => [n, h.p.toArray().map((v) => +v.toFixed(4))]));
  for (const anim of j.animations.filter((x) => CLIPS.includes(x.name))) {
    const end = Math.max(...anim.samplers.map((s) => j.accessors[s.input].max[0])), frames = Math.max(2, Math.round(end * FPS) + 1);
    const tracks = anim.channels.filter((c) => c.target.path !== 'scale').map((c) => { const s = anim.samplers[c.sampler]; return { node: nodes[c.target.node], path: c.target.path, times: read(s.input), values: read(s.output) }; });
    clips.push({ name: anim.name, start: data.length / (bones.length * 4), frames, seconds: +end.toFixed(3) });
    for (let f = 0; f < frames; f++) {
      const t = end * f / (frames - 1);
      for (const k of tracks) k.path === 'rotation' ? k.node.quaternion.copy(sample(k.times, k.values, 4, t)) : k.node.position.copy(sample(k.times, k.values, 3, t));
      top.updateMatrixWorld(true);
      for (const n of bones) { const q = new THREE.Quaternion(); home[n].node.matrixWorld.decompose(new THREE.Vector3(), q, new THREE.Vector3()); q.multiply(home[n].q.clone().invert()).normalize(); if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); data.push(...q.toArray().map((v) => Math.round(v * 32767))); }
      const p = new THREE.Vector3().setFromMatrixPosition(home.pelvis.node.matrixWorld).sub(home.pelvis.p).divideScalar(home.pelvis.p.y); drop.push(...p.toArray());
    }
  }
}
const missing = CLIPS.filter((n) => !clips.some((c) => c.name === n)); if (missing.length) throw new Error(`not found: ${missing}`);
const head = Buffer.from(JSON.stringify({ bones, rest, clips, frames: drop.length / 3 })), size = Buffer.alloc(4), pad = Buffer.alloc((4 - (head.length % 4)) % 4, 32); size.writeUInt32LE(head.length + pad.length);
fs.writeFileSync(out, Buffer.concat([size, head, pad, Buffer.from(Float32Array.from(drop).buffer), Buffer.from(Int16Array.from(data).buffer)]));
console.log(`${clips.length} clips, ${drop.length / 3} frames, ${bones.length} bones, ${fs.statSync(out).size} bytes`);
