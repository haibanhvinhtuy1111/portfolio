uniform vec3 uTopColor;
uniform vec3 uHorizonColor;
uniform vec3 uAccentColor;
uniform float uTime;
uniform float uStarIntensity;
uniform float uPulse;

varying vec3 vWorldDir;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    v += amp * noise(p);
    p *= 2.04;
    amp *= 0.5;
  }
  return v;
}

void main() {
  vec3 dir = normalize(vWorldDir);
  float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
  float horizonMask = pow(1.0 - abs(dir.y), 3.2);

  vec3 col = mix(uHorizonColor, uTopColor, smoothstep(0.45, 0.95, h));

  // Procedural drifting atmospheric cloud bands / radiation haze
  vec2 skyUv = dir.xz / (abs(dir.y) + 0.35);
  float cloud = fbm(skyUv * 1.4 + vec2(uTime * 0.015, -uTime * 0.008));
  float band = smoothstep(0.42, 0.78, cloud) * smoothstep(0.02, 0.35, dir.y);
  col = mix(col, uAccentColor * 0.65 + uHorizonColor * 0.35, band * 0.45);

  // Horizon volumetric energy glow
  float pulseWave = 0.85 + 0.15 * sin(uTime * 1.4 + dir.x * 4.0);
  col += uAccentColor * horizonMask * 0.32 * pulseWave * (0.6 + uPulse * 0.4);

  // Orbital stars for night / lunar / space biomes
  if (uStarIntensity > 0.01 && dir.y > 0.05) {
    vec2 starCell = floor(skyUv * 95.0);
    float starRand = hash(starCell);
    float twinkle = 0.65 + 0.35 * sin(uTime * 3.0 + starRand * 40.0);
    float star = step(0.992, starRand) * smoothstep(0.05, 0.35, dir.y) * twinkle;
    col += vec3(0.88, 0.95, 1.0) * star * uStarIntensity;
  }

  gl_FragColor = vec4(col, 1.0);
}
