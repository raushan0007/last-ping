import { describe, expect, it } from 'vitest';
import { centroid, distance } from '../src/core/geometry';
import { findPath, isWalkable, validateMap } from '../src/core/map';
import { MAPS } from '../src/core/maps';
import { createRng } from '../src/core/rng';
import { createWaves, HARD_WAVE_PLAN, MIN_SEPARATION, WAVE_PLAN } from '../src/core/waves';
import { brokenMap } from './helpers';

describe.each(MAPS.map((map) => [map.name, map] as const))('map %s', (_name, map) => {
  it('passes the map check', () => {
    expect(validateMap(map)).toEqual([]);
  });

  it('has a route between every pair of zones', () => {
    for (const a of map.zones) {
      for (const b of map.zones) {
        if (a !== b) expect(findPath(map, centroid(a.polygon), centroid(b.polygon))).not.toBeNull();
      }
    }
  });

  it('gives fair waves for 300 seeds', () => {
    for (let seed = 0; seed < 300; seed++) {
      const waves = createWaves(map, createRng(seed));
      expect(waves).toHaveLength(WAVE_PLAN.length);
      const visited = new Set<string>();
      for (const { spec, blips } of waves) {
        expect(blips).toHaveLength(spec.enemies + spec.friends);
        for (const [i, blip] of blips.entries()) {
          expect(isWalkable(map, blip.last)).toBe(true);
          expect(blip.path.at(-1)).toEqual(blip.last);
          if (spec.moving) expect(blip.path.length).toBeGreaterThan(1);
          if (blip.side === 'enemy') visited.add(blip.zoneId);
          for (const other of blips.slice(i + 1)) {
            expect(distance(blip.last, other.last)).toBeGreaterThanOrEqual(MIN_SEPARATION);
          }
        }
      }
      expect(visited.size).toBe(map.zones.length);
    }
  });

  it('gives valid hard waves for 150 seeds', () => {
    expect(HARD_WAVE_PLAN).toHaveLength(12);
    expect(HARD_WAVE_PLAN.every((spec) => spec.enemies <= 5 && spec.flashMs >= 400)).toBe(true);
    expect(HARD_WAVE_PLAN.reduce((sum, spec) => sum + spec.enemies, 0)).toBeGreaterThan(
      WAVE_PLAN.reduce((sum, spec) => sum + spec.enemies, 0),
    );
    expect(HARD_WAVE_PLAN.reduce((sum, spec) => sum + spec.friends, 0)).toBeGreaterThan(
      WAVE_PLAN.reduce((sum, spec) => sum + spec.friends, 0),
    );
    expect(HARD_WAVE_PLAN.every((spec, i) => spec.flashMs < WAVE_PLAN[i]!.flashMs)).toBe(true);
    expect(HARD_WAVE_PLAN.filter((spec) => spec.moving).length).toBeGreaterThan(
      WAVE_PLAN.filter((spec) => spec.moving).length,
    );
    expect(HARD_WAVE_PLAN.filter((spec) => spec.swap).length).toBeGreaterThan(
      WAVE_PLAN.filter((spec) => spec.swap).length,
    );
  });

  it.each([0, 50, 100])('gives valid hard waves for 50 seeds starting at %i', (firstSeed) => {
    for (let seed = firstSeed; seed < firstSeed + 50; seed++) {
      const waves = createWaves(map, createRng(seed), HARD_WAVE_PLAN);
      expect(waves).toHaveLength(HARD_WAVE_PLAN.length);
      const visited = new Set<string>();
      for (const { spec, blips } of waves) {
        expect(blips).toHaveLength(spec.enemies + spec.friends);
        expect(spec.enemies).toBeLessThanOrEqual(5);
        expect(spec.flashMs).toBeGreaterThanOrEqual(400);
        for (const [i, blip] of blips.entries()) {
          expect(isWalkable(map, blip.last)).toBe(true);
          expect(blip.path.at(-1)).toEqual(blip.last);
          if (spec.moving) expect(blip.path.length).toBeGreaterThan(1);
          if (blip.side === 'enemy') visited.add(blip.zoneId);
          for (const other of blips.slice(i + 1)) {
            expect(distance(blip.last, other.last)).toBeGreaterThanOrEqual(MIN_SEPARATION);
          }
        }
      }
      expect(visited.size).toBe(map.zones.length);
    }
  });
});

describe('map check', () => {
  it('reports things that float in the sky', () => {
    expect(validateMap(brokenMap)).toContain('a tree at 50, 45 floats in the sky');
  });

  it('reports zones nobody can reach', () => {
    const noLandmarks = { ...brokenMap, landmarks: [] };
    expect(validateMap(noLandmarks)).toContain('B: no way in');
  });

  it('keeps map ids unique', () => {
    expect(new Set(MAPS.map((map) => map.id)).size).toBe(MAPS.length);
  });
});
