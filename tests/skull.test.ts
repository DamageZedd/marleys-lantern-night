import { BufferAttribute, BufferGeometry, Quaternion, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { attach, rehang, shareTurn, skullness } from '../src/view/skull.ts';

const sum = (parts: Map<string, number>): number => [...parts.values()].reduce((a, b) => a + b, 0);

test('the whole jaw belongs to the skull', () => {
  for (const [y, z] of [[-0.86, 0.98], [-0.8, 0.97], [-0.72, 0.97], [-0.9, 1.05]]) expect(skullness(new Vector3(0, z, -y))).toBeGreaterThan(0.97);
  expect(skullness(new Vector3(0.2, 1.05, 0.72))).toBeGreaterThan(0.97);
});

test('the throat and the nape belong to the neck', () => {
  expect(skullness(new Vector3(0, 0.88, 0.56))).toBe(0);
  expect(skullness(new Vector3(0, 1.05, 0.34))).toBe(0);
});

test('the chin lets go of the neck and the arms', () => {
  const parts = attach(new Vector3(0, 0.98, 0.84), new Map([['neck', 0.48], ['head', 0.4], ['armL', 0.06], ['armR', 0.06]]));
  expect(parts.get('head')).toBeCloseTo(1);
  expect(sum(parts)).toBeCloseTo(1);
});

test('the throat follows the neck and not the arms', () => {
  const parts = attach(new Vector3(0, 0.93, 0.6), new Map([['neck', 0.4], ['head', 0.3], ['armL', 0.15], ['armR', 0.15]]));
  expect((parts.get('armL') ?? 0) + (parts.get('armR') ?? 0)).toBeLessThan(0.02);
  expect(sum(parts)).toBeCloseTo(1);
});

test('ears and paws keep their own bones', () => {
  expect(attach(new Vector3(0.24, 1.55, 0.71), new Map([['earL', 1]])).get('earL')).toBeCloseTo(1);
  expect(attach(new Vector3(0.12, 0.05, 0.5), new Map([['pawL', 1]])).get('pawL')).toBeCloseTo(1);
});

test('the neck takes part of a turn, and the head still looks the same way', () => {
  const neck = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.4);
  const rest = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -0.6);
  const head = rest.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.8));
  const before = neck.clone().multiply(head);
  const straight = neck.clone();
  shareTurn(neck, head, rest);
  expect(neck.angleTo(straight)).toBeCloseTo(0.8 * 0.45, 2);
  expect(neck.clone().multiply(head).angleTo(before)).toBeLessThan(1e-3);
});

test('a charm on a collar stays in one stiff piece', () => {
  const geometry = new BufferGeometry();
  const at = Array.from({ length: 60 }, (_, i) => [0, 0.95 - i * 0.004, 0.7]);
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(at.flat()), 3));
  geometry.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(at.flatMap(() => [0, 1, 0, 0])), 4));
  geometry.setAttribute('skinWeight', new BufferAttribute(new Float32Array(at.flatMap(() => [0.6, 0.4, 0, 0])), 4));
  rehang(geometry, ['neck', 'head'], { charms: true });
  const { skinWeight } = geometry.attributes;
  for (let i = 1; i < 60; i++) expect(skinWeight.getX(i)).toBeCloseTo(skinWeight.getX(0), 5);
});

test('a sleeve stays on its leg', () => {
  const geometry = new BufferGeometry();
  const at = Array.from({ length: 60 }, (_, i) => [0.12, 0.86 - i * 0.006, 0.4]);
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(at.flat()), 3));
  geometry.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(at.flatMap(() => [2, 0, 0, 0])), 4));
  geometry.setAttribute('skinWeight', new BufferAttribute(new Float32Array(at.flatMap(() => [1, 0, 0, 0])), 4));
  const names = ['neck', 'head', 'armL', 'chest'];
  rehang(geometry, names);
  const { skinIndex, skinWeight } = geometry.attributes;
  const share = (i: number, name: string): number => [0, 1, 2, 3].reduce((sum, k) => sum + (names[skinIndex.getComponent(i, k)] === name ? skinWeight.getComponent(i, k) : 0), 0);
  for (let i = 0; i < 60; i++) expect(share(i, 'neck') + share(i, 'head')).toBeLessThan(0.01);
  expect(share(59, 'armL')).toBeCloseTo(1);
});

test('the shoulders turn with the chest and not with the neck', () => {
  const parts = attach(new Vector3(0.2, 0.95, 0.3), new Map([['armL', 0.7], ['neck', 0.1], ['chest', 0.2]]));
  expect(parts.get('neck') ?? 0).toBeLessThan(0.15);
});

test('the lining and the cloth over it move together', () => {
  const body = new BufferGeometry();
  body.setAttribute('position', new BufferAttribute(new Float32Array(Array.from({ length: 40 }, (_, i) => [0, 0.8 + i * 0.01, 0.6]).flat()), 3));
  const cloth = new BufferGeometry();
  cloth.setAttribute('position', new BufferAttribute(new Float32Array([0, 0.95, 0.62, 0, 0.95, 0.68]), 3));
  cloth.setAttribute('skinIndex', new BufferAttribute(new Uint16Array([0, 1, 0, 0, 0, 1, 0, 0]), 4));
  cloth.setAttribute('skinWeight', new BufferAttribute(new Float32Array([0.7, 0.3, 0, 0, 0.7, 0.3, 0, 0]), 4));
  rehang(cloth, ['neck', 'head'], { over: body });
  const { skinWeight } = cloth.attributes;
  for (let k = 0; k < 4; k++) expect(skinWeight.getComponent(0, k)).toBeCloseTo(skinWeight.getComponent(1, k), 5);
});
