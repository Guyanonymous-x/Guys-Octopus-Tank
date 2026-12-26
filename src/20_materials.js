// Cel-shaded materials: flat bands of light, dark outlines, moving water light.
const SHARED = {
  time: { value: 0 },
  lightDirection: { value: new THREE.Vector3(0.32, 0.86, 0.4).normalize() },
  waterColor: { value: new THREE.Color('#1d6c86') },
  waterHaze: { value: 0 },                         // above 0, the water greys less with distance (a bigger tank)
  shadows: { value: Array.from({ length: 48 }, () => new THREE.Vector4(0, -100, 0, 0)) },
  ambient: { value: new THREE.Color(1, 1, 1) },   // the light by time of day
  ripple: { value: 1 },                           // how strong the moving water light is
};

const GLSL_COMMON = `
  uniform float time;
  uniform vec3 lightDirection;
  uniform vec3 waterColor;
  uniform float waterHaze;
  uniform vec3 ambient;

  float toonBand(float lambert) {
    float band = mix(0.60, 0.82, smoothstep(-0.03, 0.01, lambert));
    return mix(band, 1.05, smoothstep(0.52, 0.56, lambert));
  }
  vec3 waterTint(vec3 colour, vec3 point) {
    float distant = smoothstep(24.0, 75.0, length(point - cameraPosition) / (1.0 + waterHaze));
    return mix(colour, waterColor, distant * 0.6) * ambient;
  }
  float hash3(vec3 point) {
    point = fract(point * 0.3183099 + 0.1);
    point *= 17.0;
    return fract(point.x * point.y * point.z * (point.x + point.y + point.z));
  }
  float valueNoise(vec3 point) {
    vec3 cell = floor(point);
    vec3 part = fract(point);
    part = part * part * (3.0 - 2.0 * part);
    return mix(mix(mix(hash3(cell + vec3(0,0,0)), hash3(cell + vec3(1,0,0)), part.x),
                   mix(hash3(cell + vec3(0,1,0)), hash3(cell + vec3(1,1,0)), part.x), part.y),
               mix(mix(hash3(cell + vec3(0,0,1)), hash3(cell + vec3(1,0,1)), part.x),
                   mix(hash3(cell + vec3(0,1,1)), hash3(cell + vec3(1,1,1)), part.x), part.y), part.z);
  }
`;

const SKIN_VERTEX = `
  attribute vec3 skin;
  attribute float oral;
  varying vec3 vNormalWorld;
  varying vec3 vWorld;
  varying vec3 vSkin;
  varying float vOral;
  void main() {
    vec4 local = vec4(position, 1.0);
    vec3 facing = normal;
    #ifdef USE_INSTANCING
      local = instanceMatrix * local;
      facing = mat3(instanceMatrix) * facing;
    #endif
    vec4 world = modelMatrix * local;
    vWorld = world.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * facing);
    vSkin = skin;
    vOral = oral;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const SKIN_FRAGMENT = `
  ${GLSL_COMMON}
  uniform vec3 skinColor;
  uniform vec3 darkColor;
  uniform vec3 lightColor;
  uniform vec3 bellyColor;
  uniform float patternType;
  uniform float patternScale;
  uniform float patternStrength;
  uniform float paleBack;
  uniform float cloud;
  varying vec3 vNormalWorld;
  varying vec3 vWorld;
  varying vec3 vSkin;
  varying float vOral;
  void main() {
    vec3 facing = normalize(vNormalWorld);
    float underside = vOral;
    if (!gl_FrontFacing) {
      facing = -facing;
      if (paleBack > 0.5) underside = 1.0;
    }
    vec3 coord = vSkin * patternScale;
    float blotch = (valueNoise(coord) + 0.5 * valueNoise(coord * 2.4 + 7.0)) / 1.5;
    float speck = valueNoise(coord * 5.2 + 3.0);
    vec3 base = skinColor;
    if (patternType < 0.5) {
      base = mix(base, darkColor, smoothstep(0.53, 0.57, blotch) * patternStrength);
      base = mix(base, lightColor, (1.0 - smoothstep(0.30, 0.34, blotch)) * patternStrength * 0.5);
      base = mix(base, lightColor, smoothstep(0.73, 0.76, speck) * patternStrength * 0.85);
    } else if (patternType < 1.5) {
      float stripe = sin(vSkin.x * patternScale * 3.2 + valueNoise(coord) * 1.8);
      base = mix(lightColor, darkColor, smoothstep(-0.08, 0.08, stripe) * patternStrength);
    }
    base = mix(base, bellyColor, smoothstep(0.70, 0.78, underside));
    // Dark bands travelling across the skin (the "passing cloud").
    if (cloud > 0.0) {
      float band = smoothstep(0.35, 0.8, sin((vWorld.x * 0.8 + vWorld.z * 0.6 + vWorld.y) * 2.4 - time * 8.0));
      base = mix(base, darkColor * 0.55, band * cloud);
    }

    vec3 view = normalize(cameraPosition - vWorld);
    vec3 colour = base * toonBand(dot(facing, lightDirection));
    float edge = 1.0 - max(dot(facing, view), 0.0);
    colour += vec3(0.07, 0.13, 0.16) * smoothstep(0.68, 0.73, edge);
    colour += vec3(0.14) * step(0.978, dot(reflect(-lightDirection, facing), view));
    gl_FragColor = vec4(waterTint(colour, vWorld), 1.0);
  }
`;

const PATTERN_TYPES = { mottled: 0, striped: 1, plain: 2 };

// Skin colours are uniforms so behaviour can change them while the app runs.
function makeSkinMaterial(look, options = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: SKIN_VERTEX,
    fragmentShader: SKIN_FRAGMENT,
    side: options.side ?? THREE.FrontSide,
    uniforms: {
      time: SHARED.time,
      lightDirection: SHARED.lightDirection,
      waterColor: SHARED.waterColor, waterHaze: SHARED.waterHaze,
      ambient: SHARED.ambient,
      cloud: { value: 0 },
      skinColor: { value: new THREE.Color(look.skin) },
      darkColor: { value: new THREE.Color(look.dark) },
      lightColor: { value: new THREE.Color(look.light) },
      bellyColor: { value: new THREE.Color(look.belly) },
      patternType: { value: PATTERN_TYPES[look.pattern] ?? 0 },
      patternScale: { value: look.patternScale },
      patternStrength: { value: look.patternStrength },
      paleBack: { value: options.paleBack ? 1 : 0 },
    },
  });
}

const FLAT_VERTEX = `
  varying vec3 vNormalWorld;
  varying vec3 vWorld;
  uniform float sway;
  uniform float time;
  void main() {
    vec4 local = vec4(position, 1.0);
    vec3 facing = normal;
    #ifdef USE_INSTANCING
      local = instanceMatrix * local;
      facing = mat3(instanceMatrix) * facing;
    #endif
    vec4 world = modelMatrix * local;
    if (sway > 0.0) {
      float height = max(world.y, 0.0);
      world.x += sin(time * 1.1 + world.y * 0.55 + world.z) * sway * height * 0.16;
      world.z += cos(time * 0.8 + world.y * 0.4 + world.x) * sway * height * 0.09;
    }
    vWorld = world.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * facing);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const FLAT_FRAGMENT = `
  ${GLSL_COMMON}
  uniform vec3 color;
  uniform vec3 accent;
  uniform float speckle;
  uniform float causticAmount;
  uniform float ripple;
  uniform float alpha;
  uniform vec4 shadows[48];
  varying vec3 vNormalWorld;
  varying vec3 vWorld;

  float caustic(vec2 point) {
    vec2 warp = point * 0.75;
    float total = 0.0;
    for (int octave = 0; octave < 3; octave++) {
      float phase = time * (0.32 + 0.11 * float(octave));
      warp += vec2(sin(warp.y * 1.23 + phase), cos(warp.x * 1.07 - phase));
      total += abs(sin(warp.x * 0.93) * cos(warp.y * 0.87));
    }
    return pow(clamp(1.0 - total / 2.2, 0.0, 1.0), 3.0);
  }
  float blobShadow(vec3 point) {
    float dark = 0.0;
    for (int index = 0; index < 48; index++) {
      vec4 blob = shadows[index];
      float above = blob.y - point.y;
      if (above > -0.15 && blob.w > 0.0) {
        float across = length(point.xz - blob.xz);
        float size = blob.w * (1.0 + above * 0.22);
        // From high up the edges go soft, so the separate blobs run into one shadow.
        float soft = max(above - 1.8, 0.0) * 0.32;
        float amount = (1.0 - smoothstep(max(size * 0.75 - soft, 0.0), size * 1.45 + soft, across)) * clamp(1.0 - above * 0.11, 0.0, 1.0);
        dark = max(dark, amount);
      }
    }
    return dark;
  }
  void main() {
    vec3 facing = normalize(vNormalWorld);
    if (!gl_FrontFacing) facing = -facing;
    vec3 base = color;
    if (speckle > 0.0) {
      float grain = valueNoise(vWorld * speckle);
      base = mix(base, accent, smoothstep(0.62, 0.66, grain));
    }
    vec3 colour = base * toonBand(dot(facing, lightDirection));
    float shade = blobShadow(vWorld);
    colour *= 1.0 - 0.36 * smoothstep(0.1, 0.55, shade);
    float light = smoothstep(0.20, 0.34, caustic(vWorld.xz + vWorld.y * 0.35));
    colour += vec3(0.16, 0.22, 0.20) * light * causticAmount * ripple * max(facing.y, 0.0) * (1.0 - shade * 0.8);
    gl_FragColor = vec4(waterTint(colour, vWorld), alpha);
  }
`;

function makeFlatMaterial(color, options = {}) {
  const alpha = options.alpha ?? 1;               // below 1 it can be seen through
  return new THREE.ShaderMaterial({
    vertexShader: FLAT_VERTEX,
    fragmentShader: FLAT_FRAGMENT,
    side: options.side ?? THREE.FrontSide,
    transparent: alpha < 1,
    depthWrite: alpha >= 1,
    uniforms: {
      time: SHARED.time,
      lightDirection: SHARED.lightDirection,
      waterColor: SHARED.waterColor, waterHaze: SHARED.waterHaze,
      ambient: SHARED.ambient,
      ripple: SHARED.ripple,
      alpha: { value: alpha },
      shadows: SHARED.shadows,
      color: { value: new THREE.Color(color) },
      accent: { value: new THREE.Color(options.accent ?? color) },
      speckle: { value: options.speckle ?? 0 },
      causticAmount: { value: options.caustics ?? 1 },
      sway: { value: options.sway ?? 0 },
    },
  });
}

// Dark outline: the back faces of a slightly fatter copy of the shape.
// `thick` (per vertex) says how wide the line is at that point.
function makeOutlineMaterial(color, width) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      time: SHARED.time,
      waterColor: SHARED.waterColor, waterHaze: SHARED.waterHaze,
      lightDirection: SHARED.lightDirection,
      ambient: SHARED.ambient,
      color: { value: new THREE.Color(color) },
      width: { value: width },
    },
    vertexShader: `
      attribute float thick;
      uniform float width;
      varying vec3 vWorld;
      void main() {
        vec3 pushed = position + normalize(normal) * width * thick;
        vec4 world = modelMatrix * vec4(pushed, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      ${GLSL_COMMON}
      uniform vec3 color;
      varying vec3 vWorld;
      void main() { gl_FragColor = vec4(waterTint(color, vWorld), 1.0); }
    `,
  });
}

function fillAttribute(geometry, name, size, valueFor) {
  const count = geometry.attributes.position.count;
  const data = new Float32Array(count * size);
  const point = new THREE.Vector3();
  for (let index = 0; index < count; index++) {
    point.fromBufferAttribute(geometry.attributes.position, index);
    const value = valueFor(point, index);
    if (size === 1) data[index] = value;
    else data.set(value, index * size);
  }
  geometry.setAttribute(name, new THREE.BufferAttribute(data, size));
}
