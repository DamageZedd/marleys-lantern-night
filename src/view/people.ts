import { BufferAttribute, Vector2, Vector3 } from 'three';
import type { BufferGeometry, MeshStandardMaterial } from 'three';
import { grain } from './grain.ts';

type Shader = Parameters<MeshStandardMaterial['onBeforeCompile']>[0];

/** Changes a material's shader. Every `name` is compiled once. */
export function dress(look: MeshStandardMaterial, name: string, edit: (shader: Shader) => void): void {
  look.onBeforeCompile = edit;
  look.customProgramCacheKey = () => name;
}

/** Puts code around one step of three's own shader. */
export function after(code: string, step: string, extra: string): string {
  if (!code.includes(step)) throw new Error(`The shader has no step ${step}`);
  return code.replace(step, `${step}\n${extra}`);
}
export function before(code: string, step: string, extra: string): string {
  if (!code.includes(step)) throw new Error(`The shader has no step ${step}`);
  return code.replace(step, `${extra}\n${step}`);
}

/**
 * A living iris, painted by the shader, so it is sharp at any distance.
 * `at` is the place on the eyeball as an angle from its middle, `toEye` the way to the camera in the eye's own axes.
 */
export const IRIS = `
  uniform highp sampler3D grain;
  vec3 iris(vec2 at, vec3 toEye, float wide, float pupil, float slit, vec3 inner, vec3 outer, vec3 white) {
    // The iris lies behind the clear front of the eye, so it shifts as the view turns.
    float front = max(0.0, 1.0 - dot(at, at) / (wide * wide * 1.3));
    vec2 p = at - toEye.xy / max(0.35, toEye.z) * 0.16 * wide * front;
    float far = length(p) / wide;
    vec2 way = p / max(1e-4, length(p));
    // Fine threads run from the pupil outward.
    float threads = texture(grain, vec3(way * 0.62, far * 0.07)).r * 0.6 + texture(grain, vec3(way * 1.35 + 0.4, far * 0.16)).r * 0.4;
    float cells = texture(grain, vec3(way * 0.22, far * 0.45)).r;
    float hole = length(p * vec2(mix(1.0, 1.0 / max(0.12, slit), step(0.001, slit)), mix(1.0, 0.86, step(0.001, slit)))) / wide;
    vec3 color = mix(inner, outer, smoothstep(pupil, 0.95, far + (cells - 0.5) * 0.30));
    color *= 0.62 + 0.76 * threads;
    // Light falls in from above and gathers at the bottom.
    color *= 0.66 + 0.85 * smoothstep(0.45, -0.75, p.y / wide) * smoothstep(1.05, 0.55, far);
    color *= 1.0 - 0.82 * smoothstep(0.80, 1.0, far);
    float soft = 0.035 + fwidth(hole);
    color = mix(vec3(0.004, 0.003, 0.004), color, smoothstep(pupil - soft, pupil + soft, hole));
    float edge = 0.05 + fwidth(far);
    return mix(color, white, smoothstep(1.0 - edge, 1.0 + edge, far));
  }
  /** Round reflections of the lamp and the window. */
  float sparkle(vec3 normal, vec3 toEye, vec3 light, float size) {
    float d = dot(normal, normalize(light + toEye)), soft = fwidth(d) + 0.0008;
    return smoothstep(1.0 - size - soft, 1.0 - size + soft, d);
  }
`;

/** Kaitlyn's eyes: hazel, wet and deep. The model stores the angle from the middle of the eye in its texture place. */
export function likeEye(look: MeshStandardMaterial): void {
  look.defines = { ...look.defines, USE_UV: '' };
  look.roughness = 0.06;
  look.envMapIntensity = 1.5;
  dress(look, 'eye', (shader) => {
    shader.uniforms.grain = { value: grain() };
    shader.vertexShader = after(shader.vertexShader.replace('void main() {', 'varying vec3 eyeX; varying vec3 eyeY;\nvoid main() {'), '#include <skinnormal_vertex>', `
      mat3 turn = mat3(modelViewMatrix);
      #ifdef USE_SKINNING
        turn = turn * mat3(skinMatrix);
      #endif
      eyeX = normalize(turn * vec3(1.0, 0.0, 0.0));
      eyeY = normalize(turn * vec3(0.0, 1.0, 0.0));`);
    let f = shader.fragmentShader.replace('void main() {', `varying vec3 eyeX; varying vec3 eyeY;\n${IRIS}\nvoid main() {`);
    f = after(f, '#include <color_fragment>', `
      vec3 toEye = normalize(vViewPosition);
      vec2 at = vec2(vUv.x - 0.5, 0.5 - vUv.y) * 4.0;
      vec3 local = vec3(dot(toEye, eyeX), dot(toEye, eyeY), dot(toEye, cross(eyeX, eyeY)));
      float round_ = length(at);
      vec3 white = mix(vec3(0.86, 0.83, 0.80), vec3(0.74, 0.52, 0.47), smoothstep(0.62, 1.25, abs(at.x)) * 0.75);
      diffuseColor.rgb = iris(at, local, 0.455, 0.44, 0.0, vec3(0.270, 0.118, 0.034), vec3(0.082, 0.032, 0.012), white);
      // The upper lid and its lashes throw a soft shadow on the eyeball.
      diffuseColor.rgb *= mix(0.34, 1.0, smoothstep(0.66, 0.16, at.y + 0.18 * at.x * at.x)) * mix(1.0, 0.72, smoothstep(0.55, 1.2, round_));`);
    f = before(f, '#include <opaque_fragment>', `
      outgoingLight += diffuseColor.rgb * 0.42;
      #if NUM_DIR_LIGHTS > 0
        outgoingLight += vec3(1.0, 0.96, 0.90) * 1.5 * sparkle(normal, toEye, directionalLights[0].direction, 0.0065);
        outgoingLight += vec3(0.62, 0.74, 1.0) * 0.45 * sparkle(normal, toEye, normalize(vec3(0.75, -0.35, 0.55)), 0.0022);
      #endif`);
    shader.fragmentShader = f;
  });
}

/** Light sinks into skin and comes out red: shadows get a warm, soft edge and never turn gray. Up close it has pores and a natural, uneven tone. */
export function likeSkin(look: MeshStandardMaterial): void {
  dress(look, 'skin', (shader) => {
    shader.uniforms.grain = { value: grain() };
    shader.vertexShader = after(shader.vertexShader.replace('void main() {', 'varying vec3 vRest;\nvoid main() {'), '#include <begin_vertex>', 'vRest = position;');
    let f = shader.fragmentShader.replace('void main() {', `
      varying vec3 vRest;
      uniform highp sampler3D grain;
      float pores(vec3 p) { return texture(grain, p * 23.0).r * 0.65 + texture(grain, p * 9.0 + 0.3).r * 0.35; }
      void main() {`);
    f = after(f, '#include <color_fragment>', `
      float blotch = texture(grain, vRest * 0.55).r * 0.55 + texture(grain, vRest * 1.7 + 0.2).r * 0.45 - 0.5;
      // Lips are redder than the rest: less green next to the red.
      float lip = smoothstep(0.42, 0.33, diffuseColor.g / max(0.01, diffuseColor.r)) * (1.0 - smoothstep(0.034, 0.042, abs(vRest.x))) * step(1.355, vRest.y) * step(vRest.y, 1.402) * step(0.10, vRest.z);
      diffuseColor.rgb *= vec3(1.0) + blotch * vec3(0.05, -0.10, -0.12) * (1.0 - lip);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * (0.86 + 0.28 * texture(grain, vec3(vRest.x * 9.0, vRest.y * 0.9, 0.5)).r), lip);`);
    f = after(f, '#include <roughnessmap_fragment>', `
      float oily = exp(-dot((vRest - vec3(0.0, 1.43, 0.15)) * vec3(22.0, 9.0, 12.0), (vRest - vec3(0.0, 1.43, 0.15)) * vec3(22.0, 9.0, 12.0)));
      roughnessFactor = mix(roughnessFactor + blotch * 0.12 - oily * 0.10, 0.30, lip);`);
    f = after(f, '#include <normal_fragment_maps>', `
      // Pores, only where they are big enough to see.
      float fine = 1.0 - smoothstep(0.00012, 0.00045, length(fwidth(vRest)));
      if (fine > 0.0) {
        float p0 = pores(vRest), s = 0.00045;
        vec3 slope = vec3(pores(vRest + vec3(s, 0, 0)), pores(vRest + vec3(0, s, 0)), pores(vRest + vec3(0, 0, s))) - p0;
        normal = normalize(normal - slope * 0.30 * fine * (1.0 - 0.5 * lip));
      }`);
    f = before(f, '#include <opaque_fragment>', `
      vec3 toEye = normalize(vViewPosition);
      float edge = pow(1.0 - clamp(dot(toEye, normal), 0.0, 1.0), 3.0);
      // The room light is even, so nose, cheeks and chin need a little extra shape from above.
      float above = dot(normal, normalize(vec3(-0.35, 0.80, 0.50)));
      outgoingLight *= mix(vec3(0.70, 0.60, 0.585), vec3(1.10, 1.08, 1.06), smoothstep(-0.35, 0.75, above));
      vec3 half_ = normalize(normalize(vec3(-0.45, 0.75, 0.55)) + toEye);
      outgoingLight += vec3(1.0, 0.88, 0.78) * (pow(max(0.0, dot(normal, half_)), 24.0) * 0.060 + pow(max(0.0, dot(normal, half_)), 90.0) * 0.060 * (0.5 + oily) + pow(max(0.0, dot(normal, half_)), 60.0) * 0.16 * lip);
      outgoingLight += diffuseColor.rgb * (vec3(0.09, 0.08, 0.085) + vec3(0.50, 0.30, 0.24) * edge);
      #if NUM_DIR_LIGHTS > 0
        float facing = dot(normal, directionalLights[0].direction);
        outgoingLight += diffuseColor.rgb * vec3(0.44, 0.11, 0.07) * exp(-pow(facing * 2.6 - 0.15, 2.0)) * 0.34;
      #endif`);
    shader.fragmentShader = f;
  });
}

/** Teeth and tongue are wet; the hoops are real gold. Gold is told apart by its color: almost no blue. */
export function likeGloss(look: MeshStandardMaterial): void {
  look.envMapIntensity = 1.2;
  dress(look, 'gloss', (shader) => {
    let f = after(shader.fragmentShader, '#include <metalnessmap_fragment>', `
      float gold = step(diffuseColor.b, diffuseColor.r * 0.2);
      metalnessFactor = gold;
      roughnessFactor = mix(0.22, 0.24, gold);`);
    f = before(f, '#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * mix(0.35, 0.22, gold);');
    shader.fragmentShader = f;
  });
}

/** Which way the hairs run at every point, read from how the picture lies on the model. */
export function strandDirections(geometry: BufferGeometry): BufferAttribute {
  const position = geometry.getAttribute('position') as BufferAttribute;
  const uv = geometry.getAttribute('uv') as BufferAttribute;
  const index = geometry.index!;
  const sum = new Float32Array(position.count * 3);
  const [a, b, c, ab, ac, way] = Array.from({ length: 6 }, () => new Vector3());
  const [ua, ub, uc] = Array.from({ length: 3 }, () => new Vector2());
  for (let i = 0; i < index.count; i += 3) {
    const [i0, i1, i2] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    ab.subVectors(b.fromBufferAttribute(position, i1), a.fromBufferAttribute(position, i0));
    ac.subVectors(c.fromBufferAttribute(position, i2), a);
    ub.fromBufferAttribute(uv, i1).sub(ua.fromBufferAttribute(uv, i0));
    uc.fromBufferAttribute(uv, i2).sub(ua);
    const area = ub.x * uc.y - uc.x * ub.y;
    if (Math.abs(area) < 1e-12) continue;
    way.copy(ac).multiplyScalar(ub.x).addScaledVector(ab, -uc.x).multiplyScalar(Math.sign(area)).normalize();
    for (const k of [i0, i1, i2]) for (let d = 0; d < 3; d++) sum[k * 3 + d] += way.getComponent(d);
  }
  return new BufferAttribute(sum, 3);
}

/** Real hair shines twice: a pale glint from its surface, and a warm one that passed through. Both run across the strands. */
export function likeHair(look: MeshStandardMaterial, geometry: BufferGeometry): void {
  geometry.setAttribute('along', strandDirections(geometry));
  // The see-through edges of the locks melt into the picture without sorting.
  look.alphaTest = 0.42;
  look.alphaToCoverage = true;
  look.normalScale.set(0.8, 0.8);
  dress(look, 'hair', (shader) => {
    shader.vertexShader = after(shader.vertexShader.replace('void main() {', 'attribute vec3 along; varying vec3 vAlong; varying vec2 vOut; varying vec3 vRound;\nvoid main() {'), '#include <skinnormal_vertex>', `
      vec3 strand = along;
      #ifdef USE_SKINNING
        strand = (skinMatrix * vec4(strand, 0.0)).xyz;
      #endif
      vAlong = normalMatrix * strand;
      // The way the whole head of hair faces here. All locks are lit by it, so they keep one color.
      vec3 round_ = normalize(vec3(position.x, (position.y - 1.47) * step(1.47, position.y), position.z + 0.01));
      #ifdef USE_SKINNING
        round_ = (skinMatrix * vec4(round_, 0.0)).xyz;
      #endif
      vRound = normalMatrix * round_;
      // Which side looks away from the head: below 0 it is the inside of the hair.
      vOut = vec2(dot(normal, normalize(vec3(position.x, (position.y - 1.47) * step(1.47, position.y), position.z + 0.01))), smoothstep(1.37, 1.43, position.y));`);
    let f = shader.fragmentShader.replace('void main() {', `
      varying vec3 vAlong; varying vec2 vOut; varying vec3 vRound;
      float glint(vec3 along, vec3 normal, vec3 light, vec3 toEye, float shift, float tight) {
        float a = dot(normalize(along + normal * shift), normalize(light + toEye));
        return pow(max(0.0, 1.0 - a * a), tight * 0.5) * smoothstep(-0.45, 0.35, dot(normal, light));
      }
      void main() {`);
    f = after(f, '#include <normal_fragment_maps>', 'normal = normalize(mix(normal, normalize(vRound), 0.72));');
    f = before(f, '#include <opaque_fragment>', `
      vec3 toEye = normalize(vViewPosition);
      float edge = pow(1.0 - clamp(abs(dot(toEye, normal)), 0.0, 1.0), 3.0);
      vec3 run = normalize(vAlong - normal * dot(vAlong, normal) + vec3(1e-5));
      float light = dot(sampledDiffuseColor.rgb, vec3(0.3333)), odd = (light - 0.45) * 0.42;
      vec3 gloss = vec3(0.0);
      #if NUM_DIR_LIGHTS > 0
        vec3 lamp = directionalLights[0].direction;
        gloss += vec3(1.0, 0.84, 0.70) * glint(run, normal, lamp, toEye, -0.10 + odd, 160.0) * 0.075 * light;
        gloss += diffuseColor.rgb * vec3(1.2, 1.0, 0.82) * glint(run, normal, lamp, toEye, 0.16 + odd, 26.0) * 0.38;
      #endif
      #if NUM_DIR_LIGHTS > 1
        gloss += vec3(0.42, 0.55, 1.0) * glint(run, normal, directionalLights[1].direction, toEye, odd, 60.0) * 0.045 * light;
      #endif
      float shade = clamp(dot(vColor.rgb, vec3(0.6, 0.3, 0.1)) * 14.0, 0.15, 1.0);
      // One brown everywhere: the yellow lamp and the blue window only shift it a little.
      float body = dot(totalDiffuse, vec3(0.3333)) / max(1e-4, dot(diffuseColor.rgb, vec3(0.3333)));
      float held = body > 0.55 ? 0.55 + (body - 0.55) * 0.22 : body;
      outgoingLight = mix(diffuseColor.rgb * held, totalDiffuse * (held / max(body, 1e-3)), 0.35) + totalSpecular * 0.08;
      outgoingLight += diffuseColor.rgb * (0.62 + 0.45 * edge) + gloss * shade * 0.8;
      outgoingLight *= mix(1.0, mix(0.70, 1.0, smoothstep(-0.75, -0.1, gl_FrontFacing ? vOut.x : -vOut.x)), vOut.y);
      // The lamp stands close by and would bleach the hair.
      float most = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));
      outgoingLight *= most > 0.32 ? (0.32 + (most - 0.32) * 0.35) / most : 1.0;`);
    shader.fragmentShader = f;
  });
}
