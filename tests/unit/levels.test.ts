import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
    evaluateStars,
    goalMet,
    isAchievableWithPerfectBot,
    validateLevel,
    type SkyLevel,
} from '../../src/core/levels';
import { TowerGame } from '../../src/core/tower';

const catalogPath = path.resolve(__dirname, '../../public/levels/catalog.json');

describe('sky level catalog', () => {
    const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8')) as { levels: SkyLevel[] };

    it('has 60 valid levels', () => {
        expect(catalog.levels).toHaveLength(60);
        for (const level of catalog.levels) {
            expect(validateLevel(level), `level ${level.id}`).toEqual([]);
        }
    });

    it('every goal is achievable with a perfect-drop bot', () => {
        for (const level of catalog.levels) {
            expect(isAchievableWithPerfectBot(level), `level ${level.id}`).toBe(true);
            const game = new TowerGame({
                originalSize: level.modifiers?.startSize,
                modifiers: { ...level.modifiers, wind: 0, movingBase: false, timeLimit: undefined },
            });
            let guard = 0;
            while (!goalMet(level, {
                height: game.state.height,
                perfects: game.state.perfects,
                score: game.state.score,
                combo: game.state.combo,
                alive: game.state.alive,
            }) && guard < 120) {
                game.state.sliderPos = 0;
                const event = game.drop();
                expect(event.outcome.kind).toBe('placed');
                guard += 1;
            }
            expect(goalMet(level, {
                height: game.state.height,
                perfects: game.state.perfects,
                score: game.state.score,
                combo: game.state.combo,
                alive: game.state.alive,
            }), `unreachable ${level.id}`).toBe(true);
            expect(evaluateStars(level, {
                height: game.state.height,
                perfects: game.state.perfects,
                score: game.state.score,
                combo: game.state.combo,
                alive: game.state.alive,
            })).toBeGreaterThanOrEqual(1);
        }
    });
});
