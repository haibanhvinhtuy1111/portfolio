precision highp float;

uniform float uTime;
uniform float uXray;
uniform vec3 uBaseColor;
uniform vec3 uTraceColor;
uniform vec3 uCopperColor;

varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vWorldPos;

float traceBand(vec2 p, float freq, float thickness) {
  float d = abs(fract(p.x * freq) - 0.5);
  return 1.0 - smoothstep(thickness, thickness + 0.015, d);
}

void main() {
  // Subtle micro-fiberglass FR-4 weave texture
  float weaveX = sin(vUv.x * 160.0) * 0.5 + 0.5;
  float weaveY = sin(vUv.y * 110.0) * 0.5 + 0.5;
  float fr4 = (weaveX * weaveY) * 0.035;

  // 45-degree routed internal copper bus lines revealed in X-Ray mode
  vec2 rotUv = vec2(vUv.x + vUv.y * 0.65, vUv.y - vUv.x * 0.35);
  float tracesA = traceBand(vUv, 14.0, 0.035) * step(0.18, vUv.y) * step(vUv.y, 0.82);
  float tracesB = traceBand(rotUv, 9.0, 0.025) * step(0.12, vUv.x) * step(vUv.x, 0.88);
  float copperMask = clamp(tracesA * 0.55 + tracesB * 0.65, 0.0, 1.0);

  // Moving inspection scanline in X-Ray mode
  float scanPos = fract(uTime * 0.22);
  float scanLine = exp(-abs(vUv.x - scanPos) * 28.0);

  // Studio directional shading
  vec3 lightDir = normalize(vec3(0.45, 0.9, 0.55));
  float ndl = max(dot(normalize(vNormal), lightDir), 0.25);

  vec3 solidBoard = (uBaseColor + fr4) * (0.72 + ndl * 0.38);
  solidBoard = mix(solidBoard, uTraceColor, copperMask * 0.14);

  vec3 xrayBoard = uBaseColor * 0.48;
  xrayBoard = mix(xrayBoard, uTraceColor, copperMask * 0.62);
  xrayBoard += uCopperColor * scanLine * (0.28 + copperMask * 0.55);

  vec3 finalColor = mix(solidBoard, xrayBoard, uXray);
  float alpha = mix(1.0, 0.78, uXray);

  gl_FragColor = vec4(finalColor, alpha);
}
