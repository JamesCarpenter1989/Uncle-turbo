// shaders.js — every surface shader. The street's light is baked (lightmaps and per-vertex light); on top of it each surface
// reflects the street from cube probes captured at load, the road adds a real mirror pass, and the tuk-tuk throws its own light.
export const COMMON = /* glsl */`
precision highp float; precision highp int; precision highp sampler2DArray; precision highp samplerCube;
#define PI 3.14159265
`;
// ---- shared by every lit fragment shader
export const VC = COMMON + `in vec3 position; uniform mat4 projectionMatrix, viewMatrix;
`;
export const LIB = /* glsl */`
uniform float uTime, uFogD, uEnvK, uRoadR; uniform vec3 uCam, uFogC, uFogC2; uniform samplerCube uEnvA, uEnvB; uniform vec3 uEnvPA, uEnvPB; uniform float uEnvMix; uniform vec4 uHead; uniform vec4 uHeadD; uniform vec4 uGlow; uniform vec4 uGlowD; uniform vec4 uBlob[8]; uniform vec4 uBlobD[8]; uniform float uExtra;
float sq(float x){ return x*x; }
/** heading of the road (radians, to the left) at a world position */
float roadA(vec3 p){ return atan(-p.z, p.x + uRoadR); }
vec3 fog(vec3 c, vec3 p, vec3 V){ c = clamp(c, 0., 7.); /* small lamps this bright would sparkle as they cross pixels */ float d = length(p - uCam); d = d > 190. ? 190. + (d - 190.)*.12 : d; float f = 1. - exp(-pow(d*uFogD, 1.35)); float up = clamp((p.y + 4.)/46., 0., 1.); return mix(c, mix(uFogC, uFogC2, up), f); }
/** the street in a cube probe, corrected for the canyon it was taken in, so reflections slide past as you move */
vec3 envDir(vec3 p, vec3 R, vec3 c){ float a = roadA(p); vec2 t = vec2(cos(a), -sin(a)); /* the road's right-hand direction in x,z */ vec2 q = p.xz - c.xz; float l = dot(p.xz + vec2(uRoadR, 0.), t) - uRoadR*cos(roadA(p)-a) , rl = dot(R.xz, t); l = length(p.xz + vec2(uRoadR, 0.)) - uRoadR; float d = rl > 0. ? (9.6 - l)/max(rl, .02) : (-9.6 - l)/min(rl, -.02); if (R.y > .02) d = min(d, (13. - p.y)/R.y); if (R.y < -.02) d = min(d, (p.y + .02)/-R.y); d = clamp(d, .5, 60.); return p + R*d - c; }
/** how blurred a reflection must be so that what falls in one pixel is averaged, not picked at random (thin chrome) */
float lodOf(vec3 R){ vec3 a = dFdx(R), b = dFdy(R); return .5*log2(max(max(dot(a, a), dot(b, b)), 1e-9)) + 4.9; }
vec3 env(vec3 p, vec3 R, float rough, float lm_){ if (uEnvK <= 0.) return vec3(0.); float lod = clamp(max(rough*7.2 - .1, lm_), 0., 6.2); vec3 a = textureLod(uEnvA, envDir(p, R, uEnvPA), lod).rgb; if (uEnvMix > .01) a = mix(a, textureLod(uEnvB, envDir(p, R, uEnvPB), lod).rgb, uEnvMix); return a*uEnvK; }
/** split-sum fit (Karis, mobile) */
/** where the surface curves away within a pixel, widen the highlight instead of letting it sparkle */
float aaRough(float r, vec3 G){ vec3 a = dFdx(G), b = dFdy(G); float v = dot(a, a) + dot(b, b); return min(1., sqrt(r*r + min(v*.55, .30))); }
vec3 brdf(vec3 F0, float r, float nv){ vec4 c0 = vec4(-1., -.0275, -.572, .022), c1 = vec4(1., .0425, 1.04, -.04); vec4 q = r*c0 + c1; float a = min(q.x*q.x, exp2(-9.28*nv))*q.x + q.y; vec2 ab = vec2(-1.04, 1.04)*a + q.zw; return F0*ab.x + ab.y; }
/** tangent-space normal without stored tangents; uv runs down the image, normal maps are +y up */
vec3 bump(vec3 N, vec3 p, vec2 uv, vec2 nxy, float k){ vec3 dx = dFdx(p), dy = dFdy(p); vec2 ux = dFdx(uv), uy = dFdy(uv); vec3 a = cross(dy, N), b = cross(N, dx); vec3 T = a*ux.x + b*uy.x, B = a*ux.y + b*uy.y; float m = max(dot(T, T), dot(B, B)); if (m <= 0.) return N; m = inversesqrt(m); return normalize(T*m*nxy.x*k - B*m*nxy.y*k + N); }
/** the tuk-tuk's headlamp (a soft spot) and the coloured light under it */
vec3 tukLight(vec3 p, vec3 N){ vec3 c = vec3(0.); if (uHead.w > 0.) { vec3 L = uHead.xyz - p; float d = length(L); L /= d; float s = dot(-L, uHeadD.xyz); float k = smoothstep(.80, .985, s)*uHead.w/(1. + d*d*.05)*clamp(dot(N, L), 0., 1.)*smoothstep(38., 12., d); c += vec3(1., .88, .68)*k; }
  return c; }
float boxd(vec2 q, vec2 h, float r){ vec2 d = abs(q) - h + r; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - r; }
/** soft contact shadows under the moving things, and the pink underglow */
float blobs(vec3 p){ float s = 1.; for (int i = 0; i < 8; i++) { vec4 b = uBlob[i]; if (b.w <= 0.) continue; vec2 q = p.xz - b.xz; if (dot(q, q) > 25.) continue; q = vec2(q.x*uBlobD[i].x + q.y*uBlobD[i].y, -q.x*uBlobD[i].y + q.y*uBlobD[i].x); float d = boxd(q, uBlobD[i].zw, .25); float w = smoothstep(.55, -.35, d); s *= 1. - b.w*w*smoothstep(.6, .0, p.y - b.y); } return s; }
vec3 under(vec3 p){ if (uGlow.w <= 0.) return vec3(0.); vec2 q = p.xz - uGlow.xz; if (dot(q, q) > 16.) return vec3(0.); q = vec2(q.x*uGlowD.x + q.y*uGlowD.y, -q.x*uGlowD.y + q.y*uGlowD.x); float d = boxd(q, vec2(.50, 1.05), .1); return vec3(1., .13, .52)*uGlow.w*exp(-max(d, 0.)*max(d, 0.)*7.)*smoothstep(.4, 0., p.y); }
`;
export const VERT_DEC = /* glsl */`
in vec4 aN; in vec4 aU; in vec4 aT; uniform float uUvs; uniform float uRange;
out vec3 vP, vN; out vec2 vUv; out vec3 vT; out vec4 vM; /* rough, metal, glow, page */ flat out float vL;
vec3 dec2(vec3 c){ return c*c; }
`;
// ---- the static street (walls with lightmaps; props, people and small things with per-vertex light)
export const STATIC_VS = VC + /* glsl */`
#ifdef LM
in vec2 aLm; out vec2 vLm;
#else
in vec4 aI; out vec3 vI;
#endif
#ifdef SWAY
uniform float uTime;
#endif
in float aL;` + VERT_DEC + /* glsl */`
void main(){ vec3 p = position; vP = p; vN = aN.xyz; vUv = aU.xy*uUvs; vT = dec2(aT.rgb)*2.; vM = vec4(aT.a, aU.z, dec2(aN.www).x*32., aU.w); vL = aL;
#ifdef LM
  vLm = aLm;
#else
  vI = dec2(aI.rgb)*uRange;
#endif
#ifdef SWAY
  // people breathe and shift their weight a little
  float h = aI.a; float ph = floor(p.x*.7)*1.7 + floor(p.z*.7)*2.3; p.x += sin(uTime*.9 + ph)*.012*h*h; p.z += cos(uTime*.7 + ph*1.3)*.010*h*h;
#endif
  gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.); }`;
export const STATIC_FS = COMMON + /* glsl */`
in vec3 vP, vN; in vec2 vUv; in vec3 vT; in vec4 vM; flat in float vL;
#ifdef LM
in vec2 vLm; uniform sampler2DArray uLm, uDir; uniform sampler2D uNoise;
#else
in vec3 vI;
#endif
uniform sampler2DArray tA, tN; uniform float uRange; layout(location=0) out vec4 o;
` + LIB + /* glsl */`
void main(){
  vec4 a = texture(tA, vec3(vUv, vL));
#ifdef CUT
  float al = a.a; a.a = clamp((al - .42)/max(fwidth(al), .04) + .5, 0., 1.); if (a.a < .08) discard;
#endif
  vec3 V = normalize(uCam - vP), N = normalize(vN);
#ifdef CUT
  if (!gl_FrontFacing) N = -N;
#endif
  vec3 alb = a.rgb*max(vT, 0.); float rough = clamp(vM.x, 0., 1.), metal = clamp(vM.y, 0., 1.); vec3 irr;
#ifdef LM
  vec3 lm = texture(uLm, vec3(vLm, vM.w)).rgb; irr = lm*lm*uRange;
#else
  irr = max(vI, 0.);
#endif
#ifdef DETAIL
  vec3 nt = texture(tN, vec3(vUv, vL)).xyz; vec2 nx = nt.xy*2. - 1.;
  #ifndef CUT
  rough = clamp(nt.z*rough*2., .03, 1.);
  #endif
  #ifdef LM
  vec2 dr = (texture(uDir, vec3(vLm, vM.w)).rg*2. - 1.)*1.6; irr *= clamp(1. + dot(dr, nx)*1.35, .15, 2.4);
  #else
  irr *= clamp(1. + dot(nx, vec2(.25, .85))*.8, .3, 1.9);
  #endif
  N = bump(N, vP, vUv, nx, 1.);
#else
  rough = clamp(rough, .03, 1.);
#endif
  float glow = vM.z;
#ifndef CUT
  if (vL == 27. || vL == 35.) { /* gold on velvet (the chain walls and the trays): polished metal where the picture is gold, deep cloth where it is not */
    float gd = smoothstep(.03, .16, a.g - a.b*1.1)*smoothstep(.34, .50, a.g/max(a.r, .01)); float pale = smoothstep(.45, .8, a.b); alb = mix(a.rgb*vec3(.60, .42, .42), a.rgb*vec3(1.55, 1.22, .62), gd); alb = mix(alb, a.rgb, pale); metal = gd*.45; rough = mix(.85, .20, gd); glow *= mix(.55, 2.1, gd); }
#endif
  rough = aaRough(rough, vN);
  float ao = 1.;
#ifdef LM
  if (vN.y > .7 && vP.y < .4) { // the pavement: trodden dirt, darker damp patches that shine a little
    float g1 = texture(uNoise, vP.xz*.045).g, g2 = texture(uNoise, vP.xz*.21).r, g3 = texture(uNoise, vP.xz*1.1).b; float dirt = smoothstep(.35, .75, g1*.55 + g2*.45); alb *= mix(vec3(1.), vec3(.52, .50, .49), dirt*.75)*(.86 + .28*g3); float wet = smoothstep(.56, .68, g1*.4 + g2*.6); alb *= 1. - .42*wet; rough = mix(rough, .16, wet*.8); N = normalize(mix(N, vN, wet*.8)); }
  if (N.y > .5) ao = blobs(vP); 
#endif
  irr = irr*ao + tukLight(vP, N) + under(vP)*max(N.y, 0.);
  vec3 c = alb*(1. - metal)*irr + alb*glow*uExtra;
#ifndef NOSPEC
  float nv = max(dot(N, V), .02); vec3 F0 = mix(vec3(.04), alb, metal); vec3 R = reflect(-V, N); float occ = clamp(dot(irr, vec3(.4))*3. + .22, 0., 1.); vec3 E = env(vP, R, rough, lodOf(R))*occ; E = mix(E, irr*.8, metal*smoothstep(.10, .55, rough)*.6); /* rough metal shows the light that falls on it */
  c += E*brdf(F0, rough, nv);
#endif
  o = vec4(fog(c, vP, V), 
#ifdef CUT
  a.a
#else
  1.
#endif
  ); }`;
// ---- the wet road (and the wet pavement): same light, plus the mirror pass, puddles and damp patches
export const ROAD_FS = COMMON + /* glsl */`
in vec3 vP, vN; in vec2 vUv; in vec3 vT; in vec4 vM; flat in float vL; in vec2 vLm; uniform sampler2DArray uLm, uDir, tA, tN; uniform float uRange; uniform sampler2D uMir, uNoise; uniform mat4 uMVP; uniform float uMirOn; layout(location=0) out vec4 o;
` + LIB + /* glsl */`
void main(){
  vec3 V = normalize(uCam - vP); float dist = length(uCam - vP);
  vec2 w = vP.xz; vec4 n1 = texture(uNoise, w*.021), n2 = texture(uNoise, w*.083 + .37), n3 = texture(uNoise, w*.31);
  float lat = length(vP.xz + vec2(uRoadR, 0.)) - uRoadR, inroad = smoothstep(6.62, 6.55, abs(lat));
  // water gathers along the kerbs and in the shallow dips; wheel tracks dry first
  float gutter = smoothstep(4.6, 6.5, abs(lat))*inroad; float track = exp(-sq((abs(abs(lat) - 1.65) - .75)*2.6)) + exp(-sq((abs(abs(lat) - 4.95) - .75)*2.6));
  float h = n1.r*.62 + n2.r*.28 + n3.r*.10; h += gutter*.16 - track*.045; float pud = smoothstep(.615, .675, h); float damp = clamp(smoothstep(.30, .56, h)*.72 + .28, 0., 1.);
  vec4 a = texture(tA, vec3(vUv, 0.)); vec3 nt = texture(tN, vec3(vUv, 0.)).xyz; vec2 nx = nt.xy*2. - 1.;
  // old repairs: rectangles of newer, darker tar
  float patch_ = smoothstep(.60, .62, texture(uNoise, floor(vec2(lat*.42, atan(-vP.z, vP.x + uRoadR)*uRoadR*.11))/64. + .13).b);
  vec3 alb = a.rgb*(.80 + .5*n2.g)*mix(1., .66, patch_*inroad); alb *= mix(1., .46, damp); alb = mix(alb, alb*.62, pud);
  vec2 dr = (texture(uDir, vec3(vLm, vM.w)).rg*2. - 1.)*1.6; vec3 lm = texture(uLm, vec3(vLm, vM.w)).rgb; vec3 irr = lm*lm*uRange; irr *= mix(clamp(1. + dot(dr, nx)*1.5, .2, 2.2), 1., pud); 
  float sh = blobs(vP); vec3 N = normalize(mix(bump(vec3(0., 1., 0.), vP, vUv, nx, 1.), vec3(0., 1., 0.), pud*.96));
  irr = irr*sh + tukLight(vP, N) + under(vP);
  vec3 c = alb*irr; float nv = max(V.y, .02);
  // what it mirrors. Standing water gives a true reflection, shivering a little; damp tar only smears colour towards you
  vec4 mp = uMVP*vec4(vP.x, 0., vP.z, 1.); vec2 suv = mp.xy/mp.w*.5 + .5; float fr = .02 + .98*pow(max(1. - nv, 0.), 5.); vec3 rf; float near_ = clamp(9./dist, .12, 1.5);
  if (uMirOn > .5) {
    vec2 rip = (texture(uNoise, w*.9 + uTime*.006).rg - .5) + (texture(uNoise, w*2.3 - uTime*.008).gb - .5)*.6;
    if (pud > .02) rf = textureLod(uMir, suv + rip*vec2(.010, .030)*near_, 1.1 + 1.2*(1. - pud)).rgb;
    if (pud < .98) { // long vertical streaks, broken up by the grain of the road
      vec2 j = nx*vec2(.030, .050)*near_ + (n3.gb - .5)*vec2(.012, .05); float L = .085*near_; vec3 s0 = vec3(0.); float W = 0.; for (int i = 0; i < 6; i++) { float t = (float(i) - 1.6)*.55, q = exp(-t*t*.35); s0 += textureLod(uMir, suv + j*(1. + .5*t) + vec2(0., -t*L), 4.3 - damp*.5).rgb*q; W += q; } s0 /= W; s0 *= .55 + .9*n3.r*n2.b*1.6; rf = mix(s0, rf, pud); }
  } else { vec3 R = reflect(-V, normalize(mix(N, vec3(0., 1., 0.), .7))); rf = env(vP, R, mix(.45, .12, pud), 0.); }
  float k = mix((.08 + .58*damp)*(.45 + .55*sqrt(fr)), .07 + .82*fr, pud); c += rf*k*mix(.55, 1., sh);
  // the headlamp glances off the wet surface
  o = vec4(fog(c, vP, V), 1.); }`;
// ---- signs
export const SIGN_VS = VC + `in vec4 aN; in vec4 aU; in float aL; uniform float uUvs; out vec2 vUv; out vec3 vP, vN; out float vE; flat out float vL; void main(){ vP = position; vN = aN.xyz; vUv = aU.xy*uUvs; float e = aN.w; vE = e*e*32.; vL = aL; gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.); }`;
export const SIGN_FS = COMMON + `in vec2 vUv; in vec3 vP, vN; in float vE; flat in float vL; uniform sampler2DArray tA; layout(location=0) out vec4 o;` + LIB + `void main(){ vec3 V = normalize(uCam - vP), N = normalize(vN); vec3 a = texture(tA, vec3(vUv, vL)).rgb; vec3 c = a*vE*1.12 + a*.05; float nv = max(dot(N, V), .02); vec3 R = reflect(-V, N); c += env(vP, R, .12, lodOf(R))*(.03 + .5*pow(max(1. - nv, 0.), 5.)); o = vec4(fog(c, vP, V), 1.); }`;
export const GLASS_VS = VC + `in vec4 aN; in vec4 aT; out vec3 vP, vN; out float vTint; 
#ifdef DYN
uniform mat4 uM;
#endif
void main(){ vec3 p = position, n = aN.xyz;
#ifdef DYN
 p = (uM*vec4(p, 1.)).xyz; n = mat3(uM)*n;
#endif
 vTint = max(aT.a - .55, 0.)*2.; vP = p; vN = n; gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.); }`;
export const GLASS_FS = COMMON + `in vec3 vP, vN; in float vTint; layout(location=0) out vec4 o;` + LIB + `void main(){ vec3 V = normalize(uCam - vP), N = normalize(vN); if (dot(N, V) < 0.) N = -N; float nv = max(dot(N, V), .02); float f = .05 + .95*pow(max(1. - nv, 0.), 5.); vec3 R = reflect(-V, N); vec3 c = env(vP, R, .03, lodOf(R))*f*1.25; o = vec4(c, clamp(f + .06 + vTint, 0., 1.)); }`;
// ---- cables: ribbons that never get thinner than a pixel; they fade instead, so they do not crawl
export const CABLE_VS = VC + `in vec4 aX; uniform vec2 uRes; uniform vec3 uCam; out float vA; out vec3 vP; void main(){ vec3 V = normalize(uCam - position); vec3 s = normalize(cross(aX.xyz, V)); vec4 c = projectionMatrix*viewMatrix*vec4(position, 1.); float r = aX.w*.05; float px = abs(r)*projectionMatrix[1][1]*uRes.y*.5/max(c.w, .01); float k = max(1., .72/max(px, 1e-4)); vA = 1./k; vP = position + s*r*k; gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.); }`;
export const CABLE_FS = COMMON + `in float vA; in vec3 vP; layout(location=0) out vec4 o;` + LIB + `void main(){ vec3 V = normalize(uCam - vP); o = vec4(fog(vec3(.012, .011, .013), vP, V), vA*.96); }`;
export const MARK_FS = COMMON + /* glsl */`
in vec3 vP, vN; in vec2 vUv; in vec3 vT; in vec4 vM; flat in float vL; in vec3 vI; uniform sampler2DArray tA, tN; uniform float uRange; uniform sampler2D uNoise; layout(location=0) out vec4 o;` + LIB + `
void main(){ vec3 V = normalize(uCam - vP); float w = texture(uNoise, vP.xz*.55).r*.6 + texture(uNoise, vP.xz*2.1).g*.4; float a = smoothstep(.30, .50, w)*.85; vec3 c = vT*.62*(vI*blobs(vP) + tukLight(vP, vec3(0., 1., 0.)) + under(vP)); o = vec4(fog(c, vP, V), a); }`;
export const PROBE = /* glsl */`const float LATS[11] = float[11](-13., -11., -9., -6.2, -3.2, 0., 3.2, 6.2, 9., 11., 13.);
/** the light arriving from direction n at world point p (six-sided probe, trilinear) */
vec3 probe(vec3 p, vec3 n){ float a = atan(-p.z, p.x + uRoadR), s = a*uRoadR, l = length(p.xz + vec2(uRoadR, 0.)) - uRoadR; float fs = clamp((s - uPg.y)/uPg.z, 0., uPg.x - 1.001); float fl = 0.; for (int i = 0; i < 10; i++) if (l >= LATS[i]) fl = float(i) + clamp((l - LATS[i])/(LATS[i+1] - LATS[i]), 0., 1.); fl = min(fl, 9.999); float fz = clamp((p.y - .55)/1.35, 0., 1.);
  vec3 nb = vec3(n.x, -n.z, n.y); vec3 w = n*n; w = nb*nb; vec3 r = vec3(0.);
  for (int k = 0; k < 3; k++) { float d = float(k)*2. + (nb[k] < 0. ? 1. : 0.); float i0 = floor(fs), t = fs - i0; float l0 = floor(fl), u = fl - l0; vec3 q = vec3(0.);
    for (int z = 0; z < 2; z++) { float kz = z == 0 ? 1. - fz : fz; if (kz < .01) continue; float row = float(z)*11. + l0; vec3 A = texelFetch(uPr, ivec2(int(i0*6. + d), int(row)), 0).rgb, B = texelFetch(uPr, ivec2(int((i0 + 1.)*6. + d), int(row)), 0).rgb, C = texelFetch(uPr, ivec2(int(i0*6. + d), int(row + 1.)), 0).rgb, D = texelFetch(uPr, ivec2(int((i0 + 1.)*6. + d), int(row + 1.)), 0).rgb; q += kz*mix(mix(A*A, B*B, t), mix(C*C, D*D, t), u); }
    r += w[k]*q; }
  return r*uRange; }
`;
// ---- moving things: light from a grid of six-sided probes, their own lamps baked in, occlusion per vertex
export const DYN_VS = VC + /* glsl */`
in vec4 aS; in float aL; uniform mat4 uM; uniform sampler2D uPr; uniform vec4 uPg; /* ns, s0, ds, nl */ uniform float uRoadR;` + VERT_DEC + /* glsl */`
out vec3 vI, vS; out float vAO;
#ifdef STEER
in vec4 aPL, aPR; uniform float uSteer;
#endif
` + PROBE + /* glsl */`
void main(){ vec3 p = position, n = aN.xyz;
#ifdef STEER
  p += (uSteer > 0. ? aPL.xyz : aPR.xyz)*(32767./65535.)*abs(uSteer);
#endif
  p = (uM*vec4(p, 1.)).xyz; n = normalize(mat3(uM)*n); vP = p; vN = n; vUv = aU.xy*uUvs; vT = dec2(aT.rgb)*2.; vM = vec4(aT.a, aU.z, dec2(aN.www).x*32., 0.); vL = aL; vS = dec2(aS.rgb)*2.; vAO = aS.a; vI = probe(p + n*.15, n); gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.); }`;
export const DYN_FS = COMMON + /* glsl */`
in vec3 vP, vN, vI, vS; in vec2 vUv; in vec3 vT; in vec4 vM; in float vAO; flat in float vL; uniform sampler2DArray tA, tN; uniform float uLamp, uSelf, uGain, uShine; uniform vec3 uTint, uKey, uKeyD; layout(location=0) out vec4 o;
` + LIB + /* glsl */`
void main(){ vec4 a = texture(tA, vec3(vUv, vL));
#ifdef CUT
  float al = a.a; a.a = clamp((al - .42)/max(fwidth(al), .04) + .5, 0., 1.); if (a.a < .08) discard;
#endif
  vec3 V = normalize(uCam - vP), N = normalize(vN); if (dot(N, V) < -.25 
#ifndef CUT
  && false
#endif
  ) N = -N;
  vec3 nt = texture(tN, vec3(vUv, vL)).xyz; vec2 nx = nt.xy*2. - 1.; float rough = clamp(vM.x, 0., 1.), metal = clamp(vM.y, 0., 1.);
#ifdef CUT
  bool skin = metal < .5; rough = clamp(rough, .18, 1.);
#else
  rough = clamp(nt.z*rough*2., .03, 1.);
#endif
  rough = aaRough(rough, vN); vec3 G = N; N = bump(N, vP, vUv, nx, 1.); vec3 alb = a.rgb*max(vT, 0.)*uTint; float nv = max(dot(N, V), .02);
  float up = dot(N, vec3(0., 1., 0.)) - dot(G, vec3(0., 1., 0.)); float sky = clamp(vAO, 0., 1.), ao = pow(sky, .62)*1.08; vec3 li = max(vI, 0.), sl = max(vS, 0.); sl = mix(sl, vec3(dot(sl, vec3(.33))), .4); /* (at a multisampled edge these can be read from just outside the triangle) */ vec3 irr = li*ao*uGain*clamp(1. + up*1.1 + dot(N - G, V)*.7, .25, 2.) + sl*uSelf + uKey*sq(clamp(dot(N, uKeyD)*.5 + .5, 0., 1.))*(.35 + .65*ao);
  float glow = vM.z; if (glow > 0.) glow = glow > 1.5 ? glow*uLamp : glow;
  vec3 c = alb*(1. - metal)*irr + alb*glow; vec3 F0 = mix(vec3(.04), alb, metal), R = reflect(-V, N); float so = clamp(.30 + sky*1.9, 0., 1.);
#ifdef CUT
  // skin: light wraps round and comes back a little redder at the edges
  if (skin) { float k = pow(max(1. - nv, 0.), 3.); c += alb*vec3(.9, .35, .22)*irr*.10 + irr*alb*k*.35; }
#endif
  vec3 E = env(vP, R, rough, lodOf(R)); E = mix(E, li*uGain, metal*smoothstep(.16, .6, rough)*.55) + metal*li*
#ifdef CUT
   .5; // (chain links are too small to mirror anything)
#else
   .07;
#endif
   c += (E*so*uShine + sl*uSelf*.35 + uKey*metal*.25*sky)*brdf(F0, rough, nv);
#ifdef PAINT
  vec3 R2 = reflect(-V, G); float l2 = lodOf(R2);
  // clear lacquer over the paint
  if (metal > .05 && metal < .6) { float f = .04 + .96*pow(clamp(1. - dot(G, V), 0., 1.), 5.); c = c*(1. - f*so) + env(vP, R2, .035, l2)*f*so*1.1*uShine; }
#endif
  o = vec4(fog(c, vP, V), 
#ifdef CUT
  a.a
#else
  1.
#endif
  ); }`;
export const DSIGN_VS = VC + `in vec4 aN; in vec4 aU; in float aL; uniform float uUvs; uniform mat4 uM; out vec2 vUv; out vec3 vP, vN; out float vE; flat out float vL; void main(){ vP = (uM*vec4(position, 1.)).xyz; vN = mat3(uM)*aN.xyz; vUv = aU.xy*uUvs; float e = aN.w; vE = e*e*32.; vL = aL; gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.); }`;
// ---- the night: city glow on low cloud
export const SKY_VS = VC + `out vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix*mat4(mat3(viewMatrix))*vec4(position*100., 1.); gl_Position = p.xyww; }`;
export const SKY_FS = COMMON + `in vec3 vD; uniform sampler2D uNoise; uniform float uTime; uniform vec3 uFogC, uFogC2; layout(location=0) out vec4 o; void main(){ vec3 d = normalize(vD); float h = max(d.y, 0.); vec2 q = d.xz/(h + .22); float c = texture(uNoise, q*.045 + uTime*.0004).r*.6 + texture(uNoise, q*.13 - uTime*.0003).g*.3 + texture(uNoise, q*.41).b*.1; c = smoothstep(.36, .74, c); vec3 lo = uFogC, hi = vec3(.0095, .0045, .030); float az = .5 + .5*dot(normalize(d.xz + 1e-4), normalize(vec2(-.25, -1.))); vec3 s = mix(vec3(.062, .012, .088), hi, pow(clamp(h*1.55, 0., 1.), .62)); s += vec3(.20, .030, .125)*exp(-h*9.)*(.35 + .65*az*az); s = mix(lo, s, smoothstep(-.05, .10, d.y)); s += c*mix(vec3(.105, .026, .088), vec3(.020, .009, .040), clamp(h*1.5, 0., 1.))*smoothstep(-.02, .2, d.y); s = mix(vec3(.016, .011, .010), s, smoothstep(-.012, .0, d.y)); o = vec4(s, 1.); }`;
export const STEAM_VS = VC + `in vec4 aI0; uniform float uTime; out vec2 vUv; out float vA; out vec3 vP; out float vS; void main(){ float t = fract(uTime*aI0.w + aI0.y*0.0 + float(gl_InstanceID)*.173); vec3 c = vec3(aI0.x, aI0.y + t*1.5, aI0.z) + vec3(sin(t*5. + float(gl_InstanceID))*.14, 0., cos(t*4. + float(gl_InstanceID)*1.7)*.12); float r = mix(.16, .62, t); vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), U = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); vP = c + (R*position.x + U*position.y)*r; vUv = position.xy; vA = smoothstep(0., .15, t)*(1. - t)*.34; vS = float(gl_InstanceID); gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.); }`;
export const STEAM_FS = COMMON + `in vec2 vUv; in float vA; in vec3 vP; in float vS; uniform sampler2D uNoise; uniform float uTime; layout(location=0) out vec4 o; void main(){ float d = length(vUv); float n = texture(uNoise, vUv*.12 + vec2(vS*.31, vS*.17 - uTime*.03)).r; float a = smoothstep(1., .1, d)*smoothstep(.25, .75, n)*vA; o = vec4(vec3(.52, .43, .34), a); }`;

// ---- things that were part of the baked street until somebody drove into them: they carry their baked light with them, and take on the light of wherever they end up
export const ITEM_VS = VC + /* glsl */`
in vec4 aI; in float aL; uniform mat4 uM, uM0; uniform float uMoved; uniform vec3 uItint; uniform sampler2D uPr; uniform vec4 uPg; uniform float uRoadR;` + VERT_DEC + /* glsl */`
out vec3 vI;
` + PROBE + /* glsl */`
void main(){ vec3 n0 = normalize(mat3(uM0)*aN.xyz), n = normalize(mat3(uM)*aN.xyz), p0 = (uM0*vec4(position, 1.)).xyz; vec3 p = (uM*vec4(position, 1.)).xyz; vP = p; vN = n; vUv = aU.xy*uUvs; vT = dec2(aT.rgb)*2.*uItint; vM = vec4(aT.a, aU.z, dec2(aN.www).x*32., 0.); vL = aL;
  vec3 I = dec2(aI.rgb)*uRange; if (uMoved > 0.) { vec3 r = probe(p0 + n0*.15, n0); float ao = clamp(dot(I, vec3(.33))/max(dot(r, vec3(.33)), .03), .25, 1.15); I = mix(I, probe(p + n*.15, n)*ao*1.1, uMoved); } vI = I; gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.); }`;
// ---- soft shadows on the ground under anything loose, and under people's feet
export const SHADOW_VS = VC + `in vec4 aS0, aS1; out vec2 vQ; flat out vec2 vH; flat out float vK; void main(){ vec2 h = aS1.xy + .30; vec2 q = position.xy*h; vQ = q; vH = aS1.xy; vK = aS0.w; vec3 p = aS0.xyz + vec3(q.x*aS1.z + q.y*aS1.w, 0., -q.x*aS1.w + q.y*aS1.z); gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.); }`;
export const SHADOW_FS = COMMON + `in vec2 vQ; flat in vec2 vH; flat in float vK; layout(location=0) out vec4 o; void main(){ vec2 d = abs(vQ) - vH + .06; float x = length(max(d, 0.)) + min(max(d.x, d.y), 0.) - .06; o = vec4(0., 0., 0., vK*smoothstep(.26, -.16, x)); }`;
// ---- people with bones: every person on the street is one row of a texture (three texels a bone), so a kind of person costs one draw call
export const PEOPLE_VS = VC + /* glsl */`
in vec4 aB, aW; in float aRow; uniform sampler2D uBones; uniform sampler2D uPr; uniform vec4 uPg; uniform float uRoadR, uLayer;` + VERT_DEC + /* glsl */`
out vec3 vI, vS; out float vAO;
` + PROBE + /* glsl */`
void main(){ int r = int(aRow + .5); vec4 a = vec4(0.), b = vec4(0.), c = vec4(0.); for (int k = 0; k < 4; k++) { float w = aW[k]; if (w <= 0.) continue; int i = int(aB[k] + .5)*3; a += w*texelFetch(uBones, ivec2(i, r), 0); b += w*texelFetch(uBones, ivec2(i + 1, r), 0); c += w*texelFetch(uBones, ivec2(i + 2, r), 0); }
  vec4 q = vec4(position, 1.); vec3 p = vec3(dot(a, q), dot(b, q), dot(c, q)), n = normalize(vec3(dot(a.xyz, aN.xyz), dot(b.xyz, aN.xyz), dot(c.xyz, aN.xyz)));
  vP = p; vN = n; vUv = aU.xy*uUvs; vT = vec3(1.); vM = vec4(aT.a, aU.z, 0., 0.); vL = uLayer; vS = vec3(0.); vAO = aT.r; vI = probe(p + n*.15, n); gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.); }`;
// ---- water in the air. Every particle is thrown once and flies by itself: place = start + throw, slowed by the air, pulled down. Lit by the street behind and around it and by the tuk-tuk's own lamps
export const SPRAY_VS = VC + /* glsl */`
in vec4 aA, aB, aC; /* start + birth, throw + life, size kind seed gain */ uniform float uTime, uRange; uniform vec3 uCam; uniform sampler2D uPr; uniform vec4 uPg; uniform float uRoadR; uniform vec4 uGlow, uGlowD, uHead, uHeadD; uniform float uTail;
out vec2 vUv; flat out vec4 vK; out vec3 vP, vC; out float vA;
` + PROBE + /* glsl */`
void main(){ float t = uTime - aA.w, life = aB.w; vUv = position.xy; vK = vec4(aC.yz, 0., 0.); vA = 0.; vP = vec3(0.); vC = vec3(0.); if (t < 0. || t > life) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float u = t/life, kind = aC.y, drag = kind < .5 ? 1.1 : kind < 1.5 ? 3.0 : .5, g = kind < .5 ? 9.8 : kind < 1.5 ? .35 : 9.8; float e = (1. - exp(-drag*t))/drag; vec3 v = aB.xyz*exp(-drag*t); vec3 p = aA.xyz + aB.xyz*e; p.y -= g*(t - e)/drag; v.y -= g*e;
  float size = aC.x*(kind < .5 ? 1. + 1.6*u : kind < 1.5 ? 1. + 3.0*sqrt(u) : 1.); vec3 R = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), U = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); vec2 ax = vec2(dot(v, R), dot(v, U)); float sp = length(ax); ax = sp > .05 ? ax/sp : vec2(0., 1.);
  float len = kind < .5 ? size*(1. + min(sp*.24, 2.2)) : kind < 1.5 ? size : size + sp*.022; float wid = kind < 1.5 ? size : size; float c = cos(aC.z*40.), s = sin(aC.z*40.); vec3 X = R*ax.y - U*ax.x, Y = R*ax.x + U*ax.y; if (kind > .5 && kind < 1.5) { X = R*c + U*s; Y = -R*s + U*c; }
  p += X*position.x*wid + Y*position.y*len; vP = p; float d = distance(p, uCam); vA = aC.w*smoothstep(0., kind < 1.5 ? .10 : .01, u)*(kind < 1.5 ? pow(1. - u, 1.3) : 1. - u*u)*smoothstep(.9, 2.6, d);
  if (kind < 1.5) { // light from all round, more of it from beyond (drops pass light on), and what hangs on the tuk-tuk
    vec3 L = (probe(p, vec3(0., 1., 0.)) + probe(p, normalize(vec3(p.x - uCam.x, .2, p.z - uCam.z)))*1.5 + probe(p, normalize(vec3(uCam.x - p.x, .2, uCam.z - p.z)))*.7)*.36; vec2 fw = vec2(uGlowD.y, -uGlowD.x); 
    vec3 tail = vec3(uGlow.x - fw.x*1.55, .62, uGlow.z - fw.y*1.55) - p; float td = dot(tail, tail); L += vec3(1., .10, .05)*uTail*.62/(.22 + td); vec3 un = vec3(uGlow.x, .16, uGlow.z) - p; float ud = max(length(un.xz) - .7, 0.); L += vec3(1., .16, .60)*uGlow.w*.85*exp(-ud*ud*1.6)*exp(-p.y*1.7); L += vec3(.10, .55, .65)*.16/(.4 + dot(vec3(uGlow.x, 1.8, uGlow.z) - p, vec3(uGlow.x, 1.8, uGlow.z) - p)*.5);
    vec3 h = p - uHead.xyz; float hd = length(h); L += vec3(1., .9, .72)*uHead.w*.16*smoothstep(.75, .97, dot(h/max(hd, .01), uHeadD.xyz))/(1. + hd*hd*.12); vC = mix(L, vec3(dot(L, vec3(.3, .5, .2))), .30); } else vC = mix(vec3(14., 5.5, 1.2), vec3(5., 1.0, .12), u);
  gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.); }`;
export const SPRAY_FS = COMMON + /* glsl */`
in vec2 vUv; flat in vec4 vK; in vec3 vP, vC; in float vA; uniform sampler2D uNoise, uDrops; uniform samplerCube uEnvA; uniform vec3 uCam; uniform float uEnvK; layout(location=0) out vec4 o;
void main(){ if (vA <= .002) discard; float r = dot(vUv, vUv); if (r > 1.) discard; float a; vec3 V = normalize(vP - uCam);
  if (vK.x < .5) { /* a handful of drops in one sprite; far off they melt into a haze by themselves */ float q = floor(vK.y*16.); vec2 c = vec2(mod(q, 4.), floor(q/4.)); vec2 uv = (c + clamp(vUv*vec2(mod(q*7., 2.) < 1. ? .5 : -.5, .5) + .5, .02, .98))*.25; a = texture(uDrops, uv).r*smoothstep(1., .35, r)*1.5; }
  else if (vK.x < 1.5) { float n = texture(uNoise, vUv*.055 + vK.y*vec2(3.7, 5.9)).r; a = (1. - r)*(1. - r)*smoothstep(.12, .85, n + .18*(1. - r))*.20; }
  else { a = 1. - r; o = vec4(vC*a*vA, 0.); return; }
  a *= vA*smoothstep(-.01, .07, vP.y); vec3 back = uEnvK > 0. ? textureLod(uEnvA, normalize(V + vec3(0., .06, 0.)), 3.2).rgb : vec3(0.); vec3 c = (vC*.70 + back*.75)*(vK.x < .5 ? 1.25 : .62); c = min(c, vec3(2.4)); o = vec4(c*a, a*(vK.x < .5 ? .35 : .55)); }`;
// ---- the tracks tyres leave: water pushed aside, so the tar there is dull for a while; a bead of water stands at each edge
export const TRACK_VS = VC + `in vec4 aK; /* across, along (m), birth, strength */ out vec4 vK; out vec3 vP; void main(){ vK = aK; vP = position; gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.); }`;
export const TRACK_FS = COMMON + `in vec4 vK; in vec3 vP; uniform sampler2D uNoise; layout(location=0) out vec4 o;` + LIB + /* glsl */`
void main(){ float age = uTime - vK.z; float k = vK.w*smoothstep(9., 1.5, age); if (k < .01) discard; float x = abs(vK.x); float n = texture(uNoise, vP.xz*.9).r*.6 + texture(uNoise, vP.xz*3.7).g*.4; float close = smoothstep(.0, 1., age/9.); float body = smoothstep(1., .72, x + close*.35*n); float tread = .72 + .28*smoothstep(-.2, .3, sin(vK.y*95. + x*3.)*step(x, .8)); float a = body*k*(.42 + .26*n)*tread;
  vec3 V = normalize(uCam - vP); vec3 R = reflect(-V, normalize(vec3((n - .5)*.5, 1., (n - .5)*.4))); float bead = smoothstep(.70, .86, x)*smoothstep(1., .90, x)*k*(1. - close); vec3 c = env(vP, R, .22, 0.)*bead*.55 + vec3(.010, .0095, .011)*a; o = vec4(c, a*.92); }`;
