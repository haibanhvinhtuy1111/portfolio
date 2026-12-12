uniform vec3 uColor;
uniform float uTime;
uniform float uOpacity;
uniform float uHitFlash;

varying vec3 vNormal;
varying vec3 vViewDir;
varying vec2 vUv;

float hexGrid(vec2 p) {
  p *= vec2(12.0, 12.0);
  vec2 r = vec2(1.0, 1.73205);
  vec2 h = r * 0.5;
  vec2 a = mod(p, r) - h;
  vec2 b = mod(p - h, r) - h;
  vec2 gv = dot(a, a) < dot(b, b) ? a : b;
  float edge = max(abs(gv.x), dot(abs(gv), normalize(r)));
  return smoothstep(0.42, 0.49, edge);
}

void main() {
  float fresnel = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewDir)), 0.0), 2.4);
  float hex = hexGrid(vUv + vec2(0.0, uTime * 0.08));
  float scan = 0.5 + 0.5 * sin(vUv.y * 42.0 - uTime * 4.5);
  float intensity = clamp(fresnel * 1.15 + hex * 0.45 + scan * 0.14 + uHitFlash * 0.75, 0.0, 1.0);
  vec3 finalCol = mix(uColor, vec3(1.0, 0.96, 0.9), uHitFlash * 0.6 + fresnel * 0.25);
  gl_FragColor = vec4(finalCol, intensity * uOpacity);
}
