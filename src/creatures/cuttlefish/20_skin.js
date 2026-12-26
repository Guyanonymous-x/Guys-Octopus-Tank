// The skin: one shader for body, arms and fins, lit and tinted like the rest of
// the tank, with the patterns a cuttlefish can put on. All parts of one animal
// share the same pattern values, so it changes all over at once.
//
// Per vertex: `skin` is the place on a textbook body (x across, z from tail to
// arm tips), `oral` is 1 on the underside, `tone` says what part it is:
// 0 body, 1 the first (back) pair of arms, 2 the other arms, 3 a fin, where
// skin.y runs from 0 at the body to 1 at the edge.
const CUTTLE_VERTEX = `
  attribute vec3 skin;
  attribute float oral;
  attribute float tone;
  varying vec3 vNormalWorld;
  varying vec3 vWorld;
  varying vec3 vSkin;
  varying float vOral;
  varying float vTone;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    vSkin = skin;
    vOral = oral;
    vTone = tone;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const CUTTLE_FRAGMENT = `
  ${GLSL_COMMON}
  uniform vec3 skinColor;
  uniform vec3 darkColor;
  uniform vec3 lightColor;
  uniform vec3 bellyColor;
  uniform float grain;
  uniform float mottle;
  uniform float disrupt;
  uniform float zebra;
  uniform float cloud;
  uniform float eyespot;
  uniform float armDark;
  uniform float flick;
  varying vec3 vNormalWorld;
  varying vec3 vWorld;
  varying vec3 vSkin;
  varying float vOral;
  varying float vTone;
  float inside(float edge, float soft, float value) { return 1.0 - smoothstep(edge - soft, edge + soft, value); }
  void main() {
    vec3 facing = normalize(vNormalWorld);
    if (!gl_FrontFacing) facing = -facing;
    vec3 spot = vSkin;
    vec3 base = skinColor;
    bool arm = vTone > 0.5 && vTone < 2.5;
    bool fin = vTone > 2.5;

    // Fine stipple: what is left when it wears an even coat.
    float fine = valueNoise(spot * 17.0 + 3.0);
    base = mix(base, darkColor, smoothstep(0.66, 0.72, fine) * grain);
    base = mix(base, lightColor, (1.0 - smoothstep(0.28, 0.34, fine)) * grain);

    // Mottled: small light and dark patches.
    float blotch = (valueNoise(spot * 5.5) + 0.55 * valueNoise(spot * 11.0 + 7.0)) / 1.55;
    base = mix(base, darkColor, smoothstep(0.53, 0.59, blotch) * mottle);
    base = mix(base, lightColor, (1.0 - smoothstep(0.36, 0.42, blotch)) * mottle);

    // Disruptive: big blocks that break up the outline (the white square, the
    // white head bar, dark saddles).
    if (disrupt > 0.0 && !fin) {
      float ragged = (valueNoise(spot * 8.0) - 0.5) * 0.12;
      float along = spot.z + ragged;
      float across = abs(spot.x) + ragged * 0.6;
      float square = inside(0.19, 0.02, across) * inside(0.2, 0.02, abs(along + 0.2));
      float headBar = inside(0.36, 0.02, across) * inside(0.08, 0.02, abs(along - 0.92));
      float armBar = arm ? inside(0.14, 0.02, abs(along - 2.0)) : 0.0;
      float behind = inside(0.11, 0.02, abs(along + 0.6));
      float saddle = inside(0.1, 0.02, abs(along - 0.22));
      float tail = inside(0.16, 0.03, abs(along + 1.22)) * (1.0 - inside(0.12, 0.02, across));
      float patches = inside(0.15, 0.02, length(vec2(across - 0.45, (along + 0.12) * 0.7)));
      float dark = max(max(behind, saddle), max(tail, patches));
      base = mix(base, darkColor * 0.75, dark * disrupt);
      base = mix(base, lightColor, max(max(square, headBar), armBar) * disrupt);
    }

    // Intense zebra: bold bands across the body, along the arms.
    if (zebra > 0.0) {
      float stripe = arm ? sin(spot.x * 52.0 + spot.z * 2.0)
        : sin(spot.z * 17.0 + sin(spot.x * 8.0) * 1.2 + valueNoise(spot * 6.0) * 2.2);
      vec3 banded = mix(vec3(0.93, 0.91, 0.85), vec3(0.12, 0.08, 0.07), smoothstep(-0.14, 0.14, stripe));
      base = mix(base, banded, zebra * (fin ? 0.45 : 1.0));
    }

    // Startle: two dark spots like a big animal's eyes, on a pale body.
    if (eyespot > 0.0 && !arm) {
      float reach = length(vec2(abs(spot.x) - 0.27, (spot.z + 0.42) * 0.9));
      base = mix(base, lightColor, inside(0.22, 0.015, reach) * eyespot);
      base = mix(base, vec3(0.09, 0.05, 0.04), inside(0.14, 0.01, reach) * eyespot);
    }

    if (vTone > 0.5 && vTone < 1.5) base = mix(base, darkColor * 0.55, armDark);
    if (fin) {
      base = mix(base, lightColor, 0.25 + 0.55 * smoothstep(0.55, 0.62, spot.y));
      base = mix(base, darkColor * 0.45, smoothstep(0.82, 0.9, spot.y) * eyespot);
    }
    base = mix(base, bellyColor, smoothstep(0.62, 0.78, vOral));

    // The passing cloud: dark bands rolling from the tail toward the arms.
    if (cloud > 0.0) {
      float band = smoothstep(0.1, 0.85, sin(spot.z * 6.5 - time * 9.0 + spot.x * 1.5));
      base = mix(base, darkColor * 0.42, band * cloud * (1.0 - vOral * 0.7));
    }
    base = mix(base, darkColor * 0.6, flick * (1.0 - vOral));

    vec3 view = normalize(cameraPosition - vWorld);
    vec3 colour = base * toonBand(dot(facing, lightDirection));
    float edge = 1.0 - max(dot(facing, view), 0.0);
    colour += vec3(0.07, 0.12, 0.15) * smoothstep(0.7, 0.76, edge);
    colour += vec3(0.11) * step(0.985, dot(reflect(-lightDirection, facing), view));
    gl_FragColor = vec4(waterTint(colour, vWorld), 1.0);
  }
`;

const CUTTLE_PATTERNS = ['grain', 'mottle', 'disrupt', 'zebra', 'cloud', 'eyespot', 'armDark', 'flick'];
const CUTTLE_COLOURS = ['skinColor', 'darkColor', 'lightColor', 'bellyColor'];

// The pattern values of one animal, and materials that all read them.
function cuttleSkinUniforms(palette) {
  const uniforms = {
    time: SHARED.time, lightDirection: SHARED.lightDirection, waterColor: SHARED.waterColor, waterHaze: SHARED.waterHaze, ambient: SHARED.ambient,
    skinColor: { value: new THREE.Color(palette.skin) },
    darkColor: { value: new THREE.Color(palette.dark) },
    lightColor: { value: new THREE.Color(palette.light) },
    bellyColor: { value: new THREE.Color(palette.belly) },
  };
  for (const name of CUTTLE_PATTERNS) uniforms[name] = { value: 0 };
  return uniforms;
}

function cuttleSkinMaterial(uniforms, side = THREE.FrontSide) {
  return new THREE.ShaderMaterial({ vertexShader: CUTTLE_VERTEX, fragmentShader: CUTTLE_FRAGMENT, uniforms: { ...uniforms }, side });
}

// The attributes every skinned geometry needs, filled from its own positions.
function cuttleSkinAttributes(geometry, { skin, oral = () => 0, tone = 0, thick = 1 }) {
  fillAttribute(geometry, 'skin', 3, skin);
  fillAttribute(geometry, 'oral', 1, oral);
  fillAttribute(geometry, 'tone', 1, () => tone);
  fillAttribute(geometry, 'thick', 1, () => thick);
}
