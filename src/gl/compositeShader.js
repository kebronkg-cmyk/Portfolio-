const CAMERA_GLSL = /* glsl */ `
  uniform vec3 uCamPos;
  uniform mat3 uCamMat;   // columns: right, up, forward
  uniform float uTanFov;
  uniform float uAspect;
  vec3 rayDir(vec2 ndc) {
    return normalize(uCamMat[2] + ndc.x * uAspect * uTanFov * uCamMat[0] + ndc.y * uTanFov * uCamMat[1]);
  }
`;

/* Full-resolution picture: the wall (a quadtree of nested rectangles that also
   spells the big words), the filmed cut-out of him standing in front of it, and
   whatever is on the card in his hands. Writes real depth so the glyph swarm can
   pass in front of and behind him. */
export const COMPOSITE_FRAG = /* glsl */ `
  precision highp float;
  ${CAMERA_GLSL}
  uniform sampler2D tFrameA;
  uniform sampler2D tFrameB;
  uniform float uMix;
  uniform vec4 uFigRect;      // x, y (lower left), w, h of the film in the world (z = 0)
  uniform mat3 uCard;         // frame uv (y down) -> card uv
  uniform float uCardOn;
  uniform sampler2D tSheet;
  uniform float uSheetAspect;
  uniform float uCardAspect;
  uniform float uHover;
  uniform sampler2D tWords;
  uniform vec2 uRes;
  uniform float uGlow;        // 0…1: how alive the wall's grid is (rises in the work section)
  uniform float uFigDim;
  uniform vec4 uWordsRect;    // x, y (lower left), w, h on the wall
  uniform float uWordsOn;
  uniform float uWallZ;
  uniform float uNear;
  uniform float uFar;
  uniform float uIntro;
  uniform float uTime;

  const vec3 INK = vec3(.016, .024, .031);
  const vec3 GREEN = vec3(.553, .941, .761);
  const vec3 BLUE = vec3(.42, .6, 1.);
  const vec3 NAVY = vec3(.05, .105, .24);
  const vec3 PALE = vec3(.9, .965, .94);

  float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }

  // ---- quadtree wall: cells split here and there at random
  vec3 wall(vec2 p) {
    float size = 2.4;
    vec2 cell;
    for (int i = 0; i < 6; i++) {
      cell = floor(p / size);
      float h = hash(cell + float(i) * 17.3);
      bool split = h < .2 - float(i) * .02;
      if (!split || i == 5) break;
      size *= .5;
    }
    vec2 f = fract(p / size);
    float d = min(min(f.x, 1. - f.x), min(f.y, 1. - f.y)) * size;
    float lw = .012 + fwidth(p.x) * 1.2;
    float edge = 1. - smoothstep(lw * .5, lw, d);
    float id = hash(cell * 1.37 + size);
    float scan = smoothstep(.9, 0., abs(fract(p.y * .05 - uTime * .05) - .5) * 9.);
    // the quiet wall: thin blue lines, a few dim cells
    vec3 col = INK + NAVY * step(.94, id) * .16;
    col += BLUE * .2 * edge * (.5 + uGlow * .9 + scan * 1.2);
    col += GREEN * scan * step(.82, id) * .04;

    // the words: drawn from the type itself, so every letter has a crisp outline
    vec2 muv = (p - uWordsRect.xy) / uWordsRect.zw;
    if (uWordsOn > .001 && muv.x > 0. && muv.x < 1. && muv.y > 0. && muv.y < 1.) {
      float c = texture2D(tWords, muv).r;
      float aa = max(fwidth(c), 1e-3);
      float letter = smoothstep(.5 - aa, .5 + aa, c);
      float outline = 1. - smoothstep(aa * .6, aa * 1.8, abs(c - .5));
      // calm, flat fill with a fine raster, one clean outline: readable, not busy
      float rows = .75 + .25 * step(.5, fract(p.y * 9.));
      vec3 lc = NAVY * 1.05 * rows;
      col = mix(col, lc, letter * uWordsOn);
      col += mix(BLUE, GREEN, .35) * .55 * outline * uWordsOn;
    }
    return col;
  }

  float toDepth(float t, vec3 rd) {
    float zv = max(t * dot(rd, uCamMat[2]), uNear);
    float ndc = (uFar + uNear) / (uFar - uNear) - (2. * uFar * uNear) / ((uFar - uNear) * zv);
    return clamp(ndc * .5 + .5, 0., 1.);
  }

  void main() {
    vec2 px = gl_FragCoord.xy;
    vec2 suv = px / uRes;
    vec3 rd = rayDir(suv * 2. - 1.);

    // ---- the wall
    float tW = (uWallZ - uCamPos.z) / rd.z;
    vec2 wp = uCamPos.xy + rd.xy * tW;
    vec3 col = wall(wp);
    float tBest = 1e9;

    // ---- him: the film on a plane at z = 0
    float tF = -uCamPos.z / rd.z;
    vec2 fp = uCamPos.xy + rd.xy * tF;
    vec2 fuv = (fp - uFigRect.xy) / uFigRect.zw;     // y up
    if (tF > 0. && fuv.x > 0. && fuv.x < 1. && fuv.y > 0. && fuv.y < 1.) {
      vec2 tuv = vec2(fuv.x, 1. - fuv.y);             // y down, as the frames are stored
      vec4 fa = texture2D(tFrameA, tuv);
      vec4 fb = texture2D(tFrameB, tuv);
      vec4 fr = mix(fa, fb, uMix);
      // the legs are cut by the frame: let them sink into the dark instead
      float alpha = fr.a * smoothstep(.0, .2, fuv.y);
      alpha *= step(1. - uIntro * 1.15, 1. - suv.y + hash(vec2(floor(px.x / 5.), 3.)) * .06); // prints in from the top
      if (alpha > .003) {
        float lum = fr.r;
        // grade: black → deep blue → pale with a breath of green
        float l = pow(clamp((lum - .06) / .94, 0., 1.), .82);
        vec3 fc = mix(INK, NAVY * 2.2, smoothstep(0., .22, l));
        fc = mix(fc, mix(BLUE, PALE, .35) * .8, smoothstep(.18, .5, l));
        fc = mix(fc, PALE, smoothstep(.45, .92, l));
        // a fine raster, like a monitor showing the picture
        float sl = .5 + .5 * sin(px.y * 2.094);
        fc *= .9 + .1 * sl;
        fc *= uFigDim;

        // the card: pure black in the film means "card" – put the project there
        float isCard = (1. - smoothstep(.012, .045, lum)) * uCardOn;
        if (isCard > .001) {
          vec3 cq = uCard * vec3(tuv, 1.);
          vec2 cu = cq.xy / cq.z;
          float inside = step(0., cu.x) * step(cu.x, 1.) * step(0., cu.y) * step(cu.y, 1.);
          // the screenshot covers the card: cropped to its shape, kept to the top (the page's hero)
          vec2 su = cu;
          float k = uCardAspect / uSheetAspect;
          if (k < 1.) su.x = (cu.x - .5) * k + .5;
          else su.y = cu.y / k;
          vec3 sc = texture2D(tSheet, vec2(su.x, 1. - su.y)).rgb;
          sc = mix(sc, vec3(1.), uHover * .06);
          // a thin green edge, like a lit screen
          vec2 e = min(cu, 1. - cu);
          float rim = 1. - smoothstep(.0, .012, min(e.x, e.y));
          sc = mix(sc, GREEN, rim * .8);
          fc = mix(fc, sc * mix(.5, 1., uFigDim), isCard * inside);
        }
        col = mix(col, fc, alpha);
        if (alpha > .5) tBest = tF;
      }
    }

    gl_FragColor = vec4(col, 1.);
    gl_FragDepth = tBest > 1e8 ? 1. : toDepth(tBest, rd);
  }
`;
