// Camera: where the person is, how they feel at a glance, and hand signs. Only runs while the camera button is on.
// Pictures go to a worker (this same file, see the end) that keeps nothing and can reach nothing but local files.
// It never works out who someone is. A hand sign is only a signal: it must never approve anything.
const VIEW = 45; // usual up-down viewing angle of a laptop camera in degrees. Makes `distance` right to about a quarter.
const LIMITS = { close: 40, left: 10e3, rest: 5 * 60e3, sit: 50 * 60e3, sitAgain: 30 * 60e3, posture: 20e3, newPosture: 60e3 }; // cm, ms

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];

/** One face, from MediaPipe's 478 points, expression scores and head matrix. Only these few numbers leave the worker. */
export function readFace(points, shapes, matrix, view = VIEW) {
  const s = Object.fromEntries(shapes.map((c) => [c.categoryName, c.score])), eyes = { x: (points[33].x + points[263].x) / 2, y: (points[33].y + points[263].y) / 2 };
  const [fx, fy, fz] = matrix.slice(8, 11), deg = 180 / Math.PI; // the way the face points
  return {
    x: clamp(1 - 2 * eyes.x, -1, 1), y: clamp(1 - 2 * eyes.y, -1, 1), // mirrored: +x is the right side of the screen, +y is up
    height: 2 * Math.abs(points[152].y - points[10].y), // forehead to chin, in the same units as y
    distance: -matrix[14] * Math.tan(63 / 2 / deg) / Math.tan(view / 2 / deg), // MediaPipe assumes a 63 degree camera
    yaw: Math.atan2(fx, fz) * deg, pitch: Math.atan2(fy, Math.hypot(fx, fz)) * deg,
    smile: ((s.mouthSmileLeft ?? 0) + (s.mouthSmileRight ?? 0)) / 2, blink: Math.min(s.eyeBlinkLeft ?? 0, s.eyeBlinkRight ?? 0), jaw: s.jawOpen ?? 0,
  };
}

/** One hand, from 21 points and MediaPipe's best guess of the sign. `aspect` is picture width / height. */
export function readHand(points, sign, aspect = 4 / 3) {
  const p = (i) => ({ x: points[i].x * aspect, y: points[i].y });
  return { sign: sign?.score > 0.5 ? sign.categoryName : 'None', size: far(p(0), p(9)), thumb: p(4), index: p(8), tip: p(12) };
}

/** How often a list of positions changes side by at least `step`. */
export function swings(list, step) {
  let turn = list[0], way = 0, count = 0;
  for (const v of list) {
    if (way && (v - turn) * way > 0) turn = v; // still going the same way
    else if (Math.abs(v - turn) >= step) { way = Math.sign(v - turn); turn = v; count++; }
  }
  return count;
}

/** Two hands making a heart: thumb tips meet, fingertips meet, and there is a hole between them. */
export function isHeart([a, b] = []) {
  if (!a || !b) return false;
  const size = (a.size + b.size) / 2, gap = ((a.thumb.y + b.thumb.y) - (a.index.y + b.index.y)) / 2;
  return far(a.thumb, b.thumb) < size * 0.5 && far(a.index, b.index) < size * 0.5 && gap > size * 0.35;
}

/** True once when something has lasted `need` ms. Short gaps are forgiven, and it stays quiet for `pause` ms afterwards. */
export function lasting(need, grace, pause) {
  let since = null, seen = 0, done = false, told = -Infinity;
  return (on, now) => {
    if (on) { seen = now; since ??= now; } else if (since !== null && now - seen > grace) { since = null; done = false; }
    if (!on || done || now - since < need || now - told < pause) return false;
    done = true; told = now; return true;
  };
}

/** Turns what each picture shows into a state and a few events. Pure: the clock comes in from outside. */
export function createWatcher({ onState = () => {}, onEvent = () => {}, limits } = {}) {
  const L = { ...LIMITS, ...limits };
  const on = {
    arrive: lasting(600, 500, 0), company: lasting(1500, 3000, 10 * 60e3), smile: lasting(700, 300, 2 * 60e3), yawn: lasting(1300, 0, 60e3),
    close: lasting(6000, 1000, 10 * 60e3), slouch: lasting(25e3, 3000, 15 * 60e3), away: lasting(1000, 300, 0),
    thumbs_up: lasting(500, 350, 5000), palm: lasting(500, 350, 3000), peace: lasting(500, 350, 5000), heart: lasting(400, 350, 5000),
  };
  let here = false, met = false, seenAt = 0, satSince = 0, nextBreak = 0, base = null, sample = [], sampleAt = null, soft = null, jaws = [], moves = [], waved = -Infinity, shutSince = null, awaySince = null;
  const tell = (type, now, more) => onEvent({ type, at: now, ...more });
  const sitDown = (now) => { satSince = now; nextBreak = now + L.sit; };
  const newPosture = () => { base = null; sample = []; sampleAt = null; };

  function presence(face, people, now) {
    if (here && now - seenAt >= L.rest) sitDown(now); // the PC slept, or pictures stopped for a while
    const came = on.arrive(!!face && !here, now);
    if (came) {
      const away = now - seenAt; here = true;
      if (!met || away >= L.rest) sitDown(now);
      if (!met || away >= L.newPosture) newPosture();
      tell(met ? 'returned' : 'arrived', now, met ? { away } : {}); met = true;
    }
    if (face && here) seenAt = now;
    if (here && now - seenAt >= L.left) { here = false; tell('left', now); }
    if (here && face && now >= nextBreak) { nextBreak = now + L.sitAgain; tell('break', now, { minutes: Math.round((now - satSince) / 60e3) }); }
    if (on.company(people > 1, now)) tell('company', now);
  }

  function posture(face, facing, now) {
    if (on.close(!!face && face.distance < L.close, now)) tell('too_close', now);
    if (!here || !face || !facing) return on.slouch(false, now);
    if (!base) {
      sampleAt ??= now; sample.push(face);
      if (now - sampleAt >= L.posture) { base = { y: median(sample.map((f) => f.y)), height: median(sample.map((f) => f.height)) }; sample = []; }
      return;
    }
    const drop = (base.y - face.y) / base.height; // in face heights
    if (on.slouch(drop > 0.45 || (drop > 0.2 && face.height > base.height * 1.35), now)) tell('slouch', now);
  }

  function signs(hands, now) {
    const hand = hands.reduce((a, b) => (b.size > (a?.size ?? 0) ? b : a), null), has = (sign) => hands.some((h) => h.sign === sign);
    moves = moves.filter((m) => now - m.now < 2000);
    if (hand && !['Closed_Fist', 'Thumb_Up', 'Thumb_Down', 'Victory'].includes(hand.sign)) moves.push({ now, x: hand.tip.x, size: hand.size });
    const recent = moves.filter((m) => now - m.now < 700).map((m) => m.x), step = moves.length ? median(moves.map((m) => m.size)) * 0.4 : 1;
    if (now - waved > 5000 && moves.length >= 4 && swings(moves.map((m) => m.x), step) >= 3) { waved = now; moves = []; tell('wave', now); }
    const heart = isHeart(hands), steady = Math.max(...recent) - Math.min(...recent) < step;
    if (on.heart(heart, now)) tell('heart', now);
    if (on.palm(has('Open_Palm') && steady && !heart && now - waved > 2000, now)) tell('open_palm', now);
    if (on.thumbs_up(has('Thumb_Up') && !heart, now)) tell('thumbs_up', now);
    if (on.peace(has('Victory') && !heart, now)) tell('peace', now);
  }

  return {
    push({ faces = [], hands = [] }, now) {
      const face = faces.reduce((a, b) => (b.height > (a?.height ?? 0) ? b : a), null); // the nearest person
      const turned = !!face && (Math.abs(face.yaw) > 35 || face.pitch > 30 || face.pitch < -40);
      presence(face, faces.length, now); posture(face, !turned, now); signs(hands, now);
      if (!face) { soft = null; jaws = []; shutSince = awaySince = null; on.smile(false, now); on.yawn(false, now); return onState({ people: 0, x: 0, y: 0, distance: null, smile: false, eyesClosed: false, talking: false, lookingAway: false }); }
      if (on.smile(face.smile > 0.5, now)) tell('smile', now);
      if (on.yawn(face.jaw > 0.55, now)) tell('yawn', now);
      jaws = [...jaws, { now, v: face.jaw }].filter((j) => now - j.now < 1500);
      const moved = jaws.slice(1).reduce((sum, j, i) => sum + Math.abs(j.v - jaws[i].v), 0) / Math.max(1, jaws.length - 1);
      shutSince = face.blink > 0.5 ? shutSince ?? now : null; awaySince = turned ? awaySince ?? now : null;
      soft = soft ? { x: soft.x + (face.x - soft.x) * 0.6, y: soft.y + (face.y - soft.y) * 0.6, distance: soft.distance + (face.distance - soft.distance) * 0.4 } : { x: face.x, y: face.y, distance: face.distance };
      onState({
        people: faces.length, x: soft.x, y: soft.y, distance: Math.round(soft.distance), smile: face.smile > 0.4,
        eyesClosed: shutSince !== null && now - shutSince >= 400, talking: jaws.length >= 4 && moved > 0.05, lookingAway: awaySince !== null && now - awaySince >= 1000, // a blink is not sleep
      });
    },
  };
}

/** Milliseconds until the next picture: quick for hand signs, slow for an empty chair. */
export const pace = ({ people, hands, still }) => (hands ? 100 : still < 3000 ? 200 : people ? 400 : 1000);

/**
 * Opens the camera. Resolves when it can see. onEnd(reason) runs if it stops by itself, such as an unplugged camera.
 * snapshot() gives one JPEG as base64, without the data: part. Take one only when the person asks to be looked at.
 */
export async function openCamera({ onState, onEvent, onEnd = () => {} }) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 10 } } });
  const video = document.createElement('video'), watcher = createWatcher({ onState, onEvent });
  let worker, timer, waiting, open = true, still = 0, last = 0;
  const close = () => {
    if (!open) return;
    open = false; clearTimeout(timer); stream.getTracks().forEach((t) => t.stop()); video.srcObject = null; worker?.terminate(); waiting?.reject(new Error('Camera closed'));
  };
  const fail = (e) => { if (open) { close(); onEnd(String(e?.message ?? e)); } };
  const ask = (message, move, ms = 10000) => new Promise((resolve, reject) => { // one question at a time
    const late = setTimeout(() => reject(new Error('Camera reader is stuck')), ms), end = (f) => (v) => { clearTimeout(late); waiting = null; f(v); };
    waiting = { resolve: end(resolve), reject: end(reject) }; worker.postMessage(message, move);
  });

  async function look() {
    try {
      const now = performance.now(), picture = await createImageBitmap(video, { resizeWidth: 320, resizeHeight: Math.round(320 * video.videoHeight / video.videoWidth), resizeQuality: 'low' });
      if (!open) return picture.close();
      const seen = await ask({ picture, now }, [picture]);
      if (!open) return;
      still = seen.changed ? 0 : still + now - last; last = now;
      watcher.push(seen, now);
      if (open) timer = setTimeout(look, Math.max(20, pace({ people: seen.faces.length, hands: seen.hands.length, still }) - (performance.now() - now)));
    } catch (e) { fail(e); }
  }

  try {
    video.muted = true; video.srcObject = stream; await video.play();
    worker = new Worker(new URL('camera.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => (data.error ? waiting?.reject(new Error(data.error)) : waiting?.resolve(data));
    worker.onerror = (e) => { e.preventDefault(); waiting?.reject(new Error(e.message || 'Camera reader stopped')); };
    await ask({ start: true }, [], 60000);
  } catch (e) { close(); throw e; }
  stream.getVideoTracks()[0].onended = () => fail('The camera was unplugged or taken by another app.');
  last = performance.now(); look();

  return {
    close,
    async snapshot() {
      if (!open) throw new Error('Camera closed');
      const scale = Math.min(1, 640 / video.videoWidth), canvas = new OffscreenCanvas(Math.round(video.videoWidth * scale), Math.round(video.videoHeight * scale));
      canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
      const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.8 })).arrayBuffer());
      let text = ''; for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
      return btoa(text);
    },
  };
}

// ---- The worker half ----

/** Share of dots that differ clearly between two tiny pictures (RGBA). Camera noise stays under the bar. */
export function difference(a, b) {
  let n = 0; for (let i = 1; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) > 14) n++;
  return n / (a.length / 4);
}

async function startReader() {
  // MediaPipe reports usage numbers to Google and has no switch for it. Here only this app's own files can be fetched.
  const root = new URL('..', import.meta.url).href, { fetch: fetchFile, XMLHttpRequest: Request } = self;
  const own = (what) => { const url = new URL(what?.url ?? what, import.meta.url).href; if (!url.startsWith(root)) throw new TypeError('The camera reader stays offline'); return url; };
  self.fetch = async (what, options) => fetchFile(own(what), options);
  self.XMLHttpRequest = class extends Request { open(method, url, ...rest) { super.open(method, own(url), ...rest); } };
  for (const name of ['WebSocket', 'WebSocketStream', 'EventSource', 'WebTransport']) self[name] = undefined;
  const kit = `${root}node_modules/@mediapipe/tasks-vision/`, wasm = `${kit}wasm/vision_wasm_module_internal`;
  const files = (n) => ({ wasmLoaderPath: `${wasm}.js?${n}`, wasmBinaryPath: `${wasm}.wasm` }); // each reader uses its loader up, so each needs a fresh one
  const { FaceLandmarker, GestureRecognizer } = await import(`${kit}vision_bundle.mjs`);
  const options = (name) => ({ baseOptions: { modelAssetPath: `${root}models/vision/${name}.task`, delegate: 'CPU' }, runningMode: 'VIDEO' }); // the graphics card is busy with the AI
  const face = await FaceLandmarker.createFromOptions(files(1), { ...options('face_landmarker'), numFaces: 2, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true });
  const hand = await GestureRecognizer.createFromOptions(files(2), { ...options('gesture_recognizer'), numHands: 2 });
  const small = new OffscreenCanvas(40, 30).getContext('2d', { willReadFrequently: true });
  let before = null, faces = [], hands = [], readAt = -Infinity, handAt = -Infinity, turn = 0;
  return (picture, now) => {
    small.drawImage(picture, 0, 0, 40, 30);
    const dots = small.getImageData(0, 0, 40, 30).data, changed = !before || difference(before, dots) > 0.01; before = dots;
    if (changed || now - readAt >= (faces.length ? 1000 : 3000)) { // nothing moved: keep the last answer for a moment
      readAt = now;
      const f = face.detectForVideo(picture, now);
      faces = f.faceLandmarks.map((p, i) => readFace(p, f.faceBlendshapes[i].categories, f.facialTransformationMatrixes[i].data));
      if (now - handAt < 1500 || turn++ % 2 === 0) { // finding hands costs the most, so look for them every second time
        const h = hand.recognizeForVideo(picture, now);
        hands = h.landmarks.map((p, i) => readHand(p, h.gestures[i]?.[0], picture.width / picture.height)); if (hands.length) handAt = now;
      }
    }
    return { faces, hands, changed };
  };
}

if (typeof DedicatedWorkerGlobalScope !== 'undefined' && self instanceof DedicatedWorkerGlobalScope) {
  let read;
  self.onmessage = async ({ data }) => {
    try {
      if (data.start) { read = await startReader(); self.postMessage({ ready: true }); } else self.postMessage(read(data.picture, data.now));
    } catch (e) { self.postMessage({ error: String(e?.message ?? e) }); } finally { data.picture?.close(); }
  };
}
