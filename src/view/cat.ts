import { Color, Vector2 } from 'three';
import type { MeshStandardMaterial } from 'three';
import { grain } from './grain.ts';
import { after, before, dress, IRIS } from './people.ts';

/** What Marley's eyes do right now. The shaders read these. */
export const EYES = {
  /** 0 is relaxed, 1 is shut, and a little below 0 is wide open with surprise. */
  lids: { value: 0 },
  /** How shut lids curve: at 0 they hang down as in sleep, at 1 they arch up in a smile. */
  smile: { value: 0 },
  /** Where he looks: right and up, as an angle. */
  look: { value: new Vector2() },
  /** How round his pupils are: 1 is a big circle, small values are a slit. */
  pupil: { value: 0.94 },
};

const SHEEN = `
  float glint(vec3 along, vec3 normal, vec3 light, vec3 toEye, float shift, float tight) {
    float a = dot(normalize(along + normal * shift), normalize(light + toEye));
    return pow(max(0.0, 1.0 - a * a), tight * 0.5) * smoothstep(-0.35, 0.45, dot(normal, light));
  }`;

/** Glassy eyeballs with an iris deep inside, and lids of fur that slide over them. */
export function likeCatEye(look: MeshStandardMaterial): void {
  look.defines = { ...look.defines, USE_UV: '' };
  look.roughness = 0.05;
  look.envMapIntensity = 1.9;
  dress(look, 'cat eye', (shader) => {
    Object.assign(shader.uniforms, { grain: { value: grain() }, lids: EYES.lids, smile: EYES.smile, look: EYES.look, slit: EYES.pupil });
    shader.vertexShader = after(shader.vertexShader.replace('void main() {', 'varying vec3 eyeX; varying vec3 eyeY; varying float vOutward;\nvoid main() {'), '#include <skinnormal_vertex>', `
      mat3 turn = mat3(modelViewMatrix);
      #ifdef USE_SKINNING
        turn = turn * mat3(skinMatrix);
      #endif
      // The model stores the way each eye looks as a color.
      vec3 ahead = normalize(color.rgb * 2.0 - 1.0), right = normalize(cross(vec3(0.0, 1.0, 0.0), ahead));
      vOutward = ahead.x > 0.0 ? 1.0 : -1.0;
      eyeX = normalize(turn * right);
      eyeY = normalize(turn * cross(ahead, right));`);
    let f = shader.fragmentShader.replace('void main() {', `varying vec3 eyeX; varying vec3 eyeY; varying float vOutward; uniform float lids; uniform float smile; uniform vec2 look; uniform float slit;\n${IRIS}\nvoid main() {`);
    f = after(f, '#include <color_fragment>', `
      vec3 toEye = normalize(vViewPosition);
      vec2 at = vec2(vUv.x - 0.5, 0.5 - vUv.y) * 4.0;
      vec3 local = vec3(dot(toEye, eyeX), dot(toEye, eyeY), dot(toEye, cross(eyeX, eyeY)));
      // An almond, a little higher at the outer corner. q.x runs from the nose outward.
      vec2 q = vec2(at.x * vOutward, at.y) / 0.70;
      q = mat2(0.978, -0.208, 0.208, 0.978) * q;
      float round_ = max(0.0, 1.0 - q.x * q.x);
      float arch = pow(round_, 0.66);
      float shape = mix(arch, max(0.0, 1.0 - q.x * q.x), lids);
      float upper = mix(0.64 + 0.07 * q.x, mix(-0.56, 0.24, smile), lids) * shape, lower = mix(-0.90 * arch, mix(-0.52, 0.28, smile) * round_, lids);
      float soft = fwidth(q.y) + 0.004;
      float open = smoothstep(-soft, soft, upper - q.y) * smoothstep(-soft, soft, q.y - lower) * step(abs(q.x), 1.0);
      vec3 eye = iris(at - look, local, 0.74, 0.60, slit, vec3(0.52, 0.50, 0.075), vec3(0.150, 0.215, 0.026), vec3(0.006, 0.007, 0.004));
      // The lids throw a shadow, and the eye is darkest where it meets them.
      eye *= mix(0.10, 1.0, smoothstep(0.0, 0.52, upper - q.y)) * mix(0.25, 1.0, smoothstep(0.0, 0.16, q.y - lower)) * mix(0.3, 1.0, smoothstep(1.0, 0.86, abs(q.x)));
      // Fine hairs that fan out from the nose, like those around the eye.
      vec2 fan = vec2(at.x * vOutward + 1.9, at.y - 0.5); float turnBy = atan(fan.y, fan.x), out_ = length(fan);
      float hairs = 0.5 * texture(grain, vec3(turnBy * 2.6, out_ * 0.30, 0.3)).r + 0.5 * texture(grain, vec3(turnBy * 5.2, out_ * 0.45, 0.7)).r;
      float hem = min(abs(q.y - upper), abs(q.y - lower));
      vec3 lid = mix(vec3(0.0045, 0.0042, 0.0042), vec3(0.045, 0.0425, 0.0435) * (0.35 + 1.3 * hairs), smoothstep(0.012, 0.075, hem));
      diffuseColor.rgb = mix(lid, eye, open);`);
    f = after(f, '#include <roughnessmap_fragment>', 'roughnessFactor = mix(0.95, 0.05, open);');
    f = before(f, '#include <opaque_fragment>', `
      // Fur on the lids does not mirror the room.
      outgoingLight = mix(outgoingLight - totalSpecular * 0.85, outgoingLight, open);
      outgoingLight += diffuseColor.rgb * mix(0.9, 0.62, open);
      #if NUM_DIR_LIGHTS > 0
        outgoingLight += vec3(1.0, 0.97, 0.92) * 1.7 * open * sparkle(normal, toEye, directionalLights[0].direction, 0.0095);
        outgoingLight += vec3(0.60, 0.74, 1.0) * 0.5 * open * sparkle(normal, toEye, normalize(vec3(0.70, -0.30, 0.60)), 0.0024);
      #endif`);
    shader.fragmentShader = f;
  });
}

/** Damp leather with fine bumps. */
export function likeNose(look: MeshStandardMaterial): void {
  look.roughness = 0.36;
  look.envMapIntensity = 1.4;
  dress(look, 'nose', (shader) => {
    shader.uniforms.grain = { value: grain() };
    shader.vertexShader = after(shader.vertexShader.replace('void main() {', 'varying vec3 vRest;\nvoid main() {'), '#include <begin_vertex>', 'vRest = position;');
    let f = shader.fragmentShader.replace('void main() {', 'varying vec3 vRest; uniform highp sampler3D grain;\nfloat bumps(vec3 p) { return texture(grain, p * 6.5).r; }\nvoid main() {');
    f = after(f, '#include <normal_fragment_maps>', `
      float s = 0.0016, p0 = bumps(vRest), fine = 1.0 - smoothstep(0.0006, 0.0022, length(fwidth(vRest)));
      normal = normalize(normal - (vec3(bumps(vRest + vec3(s, 0, 0)), bumps(vRest + vec3(0, s, 0)), bumps(vRest + vec3(0, 0, s))) - p0) * 0.55 * fine);`);
    f = before(f, '#include <opaque_fragment>', 'float edge = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);\noutgoingLight += diffuseColor.rgb * 0.5 + vec3(0.05, 0.055, 0.075) * edge;');
    shader.fragmentShader = f;
  });
}

/** The skin under the fur. The picture of the face melts into plain black where the head turns away. */
export function likeSkinUnderFur(look: MeshStandardMaterial, face: boolean): void {
  // Bare skin must not shine through the fur.
  look.roughness = 1;
  look.envMapIntensity = 0.2;
  const c = new Color('#8fa2ea').multiplyScalar(face ? 0.15 : 0.5);
  dress(look, `under fur ${face}`, (shader) => {
    if (face) shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb = mix(vec3(0.0150, 0.0143, 0.0136), diffuseColor.rgb, vColor.r);');
    shader.fragmentShader = before(shader.fragmentShader, '#include <opaque_fragment>', `
      float side = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);
      outgoingLight += diffuseColor.rgb * (0.6 + vec3(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)}) * side * 2.0);`);
  });
}

/** Tufts of black hair: glossy across the strands, with a cool edge of moonlight. */
export function likeTufts(look: MeshStandardMaterial): void {
  // Drawn in two passes, the backs of the ribbons would get their normals turned around before the line below can undo it.
  look.forceSinglePass = true;
  dress(look, 'tufts', (shader) => {
    shader.vertexShader = after(
      after(shader.vertexShader.replace('void main() {', 'attribute vec3 along; attribute vec3 root; attribute vec2 cover; attribute float tone; varying vec3 vAlong; varying float vTone;\nvoid main() {'), '#include <skinnormal_vertex>', `
        vec3 strand = along;
        #ifdef USE_SKINNING
          strand = (skinMatrix * vec4(strand, 0.0)).xyz;
        #endif
        vAlong = normalMatrix * strand;
        vTone = tone;`),
      '#include <begin_vertex>', 'transformed = mix(transformed, root, min(1.0, cover.x * 1.4)) - normal * 0.036 * cover.y;');
    let f = shader.fragmentShader.replace('void main() {', `varying vec3 vAlong; varying float vTone;\n${SHEEN}\nvoid main() {`);
    // Far away the hairs in the picture blur together; without this they would break into flakes.
    f = after(f, '#include <map_fragment>', 'vec2 texel = fwidth(vMapUv) * vec2(textureSize(map, 0));\ndiffuseColor.a *= 1.0 + 0.55 * max(0.0, log2(max(texel.x, texel.y)));');
    // A tuft is lit like the skin it grows from, no matter which side of the ribbon shows. Otherwise the lantern shines through his body.
    f = after(f, '#include <normal_fragment_begin>', 'normal *= faceDirection;');
    f = before(f, '#include <opaque_fragment>', `
      vec3 toEye = normalize(vViewPosition);
      vec3 run = normalize(vAlong - normal * dot(vAlong, normal) + vec3(1e-5));
      float hair = sampledDiffuseColor.r, odd = (hair - 0.4) * 0.5 + (vTone - 1.0) * 0.25;
      vec3 gloss = vec3(0.0);
      #if NUM_DIR_LIGHTS > 0
        gloss += vec3(1.0, 0.88, 0.76) * (glint(run, normal, directionalLights[0].direction, toEye, 0.10 + odd, 34.0) * 0.050 + glint(run, normal, directionalLights[0].direction, toEye, -0.06 + odd, 120.0) * 0.060);
      #endif
      #if NUM_DIR_LIGHTS > 1
        gloss += vec3(0.42, 0.56, 1.0) * glint(run, normal, directionalLights[1].direction, toEye, odd, 26.0) * 0.060;
      #endif
      float rim = pow(1.0 - clamp(abs(dot(toEye, normal)), 0.0, 1.0), 2.6);
      outgoingLight = outgoingLight * mix(0.55, 1.0, smoothstep(0.45, 1.0, vTone)) + diffuseColor.rgb * 0.5 + (gloss * 0.45 + vec3(0.050, 0.058, 0.088) * rim) * hair * vTone;`);
    shader.fragmentShader = f;
  });
}
