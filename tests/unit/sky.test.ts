import { describe, expect, it } from 'vitest';
import { skyAt } from '../../src/game/sky';

describe('sky progression', () => {
    it('starts at island and reaches space at high altitude', () => {
        expect(skyAt(0).stage).toBe('island');
        expect(skyAt(15).stage).toBe('sunset');
        expect(skyAt(35).stage).toBe('dusk');
        expect(skyAt(50).stage).toBe('night');
        expect(skyAt(80).stage).toBe('space');
    });

    it('increases star density with height', () => {
        expect(skyAt(80).star).toBeGreaterThan(skyAt(0).star);
    });
});
