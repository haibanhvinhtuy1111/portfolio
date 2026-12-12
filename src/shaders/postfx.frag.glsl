uniform sampler2D tDiffuse;
uniform float uTime;
uniform float uDamage;
uniform float uSlowMo;
uniform float uEmp;
uniform float uVignette;

varying vec2 vUv;

float rand(vec2 co) {
  return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
}

void main() {
  vec2 uv = vUv;
  vec2 centered = uv - 0.5;
  float dist = length(centered);

  // EMP horizontal tear distortion
  if (uEmp > 0.01) {
    float band = sin(uv.y * 65.0 + uTime * 35.0);
    uv.x += band * 0.008 * uEmp;
  }

  // Chromatic aberration driven by damage or slow-motion burst
  float ca = (uDamage * 0.009 + uSlowMo * 0.004 + uEmp * 0.006) * dist;
  float r = texture2D(tDiffuse, uv + vec2(ca, 0.0)).r;
  float g = texture2D(tDiffuse, uv).g;
  float b = texture2D(tDiffuse, uv - vec2(ca, 0.0)).b;
  vec3 color = vec3(r, g, b);

  // Slow-motion cinematic cyan desaturation & contrast punch
  if (uSlowMo > 0.01) {
    float luma = dot(color, vec3(0.299, 0.587, 0.114));
    vec3 coolTint = mix(vec3(luma), color, 0.55) * vec3(0.92, 1.04, 1.12);
    color = mix(color, coolTint, uSlowMo * 0.75);
  }

  // Damage crimson edge flash
  if (uDamage > 0.01) {
    float edge = smoothstep(0.28, 0.78, dist);
    color = mix(color, color * vec3(1.25, 0.45, 0.4) + vec3(0.25, 0.02, 0.02), edge * uDamage * 0.75);
  }

  // Subtle EMP static snow
  if (uEmp > 0.01) {
    float grain = (rand(uv + fract(uTime)) - 0.5) * 0.22 * uEmp;
    color += vec3(grain * 0.6, grain * 0.9, grain * 1.1);
  }

  // Tactical visor edge vignette
  float vig = smoothstep(0.88, 0.25, dist * (0.95 + uVignette * 0.35));
  color *= mix(1.0, vig, 0.38 * uVignette);

  gl_FragColor = vec4(color, 1.0);
}
