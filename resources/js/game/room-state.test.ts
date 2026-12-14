import { describe, expect, it } from 'vite-plus/test';
import { passGate, startGame } from './game';
import { gameForPlayer } from './room-state';

describe('gameForPlayer', () => {
    it('keeps the cue giver card private', () => {
        const game = passGate(startGame(['Ada', 'Grace', 'Linus']));

        expect(gameForPlayer(game, 'p0').card).toHaveLength(4);
        expect(gameForPlayer(game, 'p1').card).toEqual([]);
        expect(gameForPlayer(game, 'p1').target).toBeNull();
    });
});
