import { expect, test } from 'vitest';
import { DoubleSide, MeshStandardMaterial, ShaderLib } from 'three';
import type { WebGLProgramParametersWithUniforms, WebGLRenderer } from 'three';
import { likeTufts } from '../src/view/cat.ts';

test('no lamp shines through his body onto the tufts on the other side', () => {
  const look = new MeshStandardMaterial({ side: DoubleSide, transparent: true });
  likeTufts(look);
  // In two passes, three.js turns the normals around in the vertex shader, out of reach of the line below.
  expect(look.forceSinglePass).toBe(true);
  const { vertexShader, fragmentShader } = ShaderLib.standard;
  const shader = { vertexShader, fragmentShader, uniforms: {} } as unknown as WebGLProgramParametersWithUniforms;
  look.onBeforeCompile(shader, null as unknown as WebGLRenderer);
  expect(shader.fragmentShader).toMatch(/#include <normal_fragment_begin>\s*normal \*= faceDirection;/);
});
