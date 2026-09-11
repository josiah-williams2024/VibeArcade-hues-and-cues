import { describe, expect, it } from 'vite-plus/test';
import {
    type Marker,
    scoreForMarker,
    outerRing,
    scoreRound,
    scoringFrame,
} from './scoring';

describe('what a Marker is worth', () => {
    it('scores three for a Marker on the Target', () => {
        expect(scoreForMarker('H15', 'H15')).toBe(3);
    });

    it('scores two for a Marker touching the Target', () => {
        expect(scoreForMarker('H15', 'H16')).toBe(2);
        expect(scoreForMarker('H15', 'G15')).toBe(2);
    });

    it('scores two for a Marker on the corner of the Scoring Frame', () => {
        expect(scoreForMarker('H15', 'G14')).toBe(2);
        expect(scoreForMarker('H15', 'I16')).toBe(2);
    });

    it('scores one for a Marker in the ring outside the Scoring Frame', () => {
        expect(scoreForMarker('H15', 'H17')).toBe(1);
        expect(scoreForMarker('H15', 'F13')).toBe(1);
    });

    it('scores nothing for a Marker further out than that', () => {
        expect(scoreForMarker('H15', 'H18')).toBe(0);
        expect(scoreForMarker('H15', 'A1')).toBe(0);
    });
});

describe('scoring a whole Round', () => {
    const markers = (...placed: [string, string][]): Marker[] =>
        placed.map(([playerId, coordinate]) => ({ playerId, coordinate }));

    it('gives each Guesser the total of their own Markers', () => {
        const scores = scoreRound({
            target: 'H15',
            cueGiverId: 'ann',
            markers: markers(['bob', 'H15'], ['bob', 'H16'], ['cal', 'H17']),
        });

        expect(scores.bob).toBe(5);
        expect(scores.cal).toBe(1);
    });

    it('gives the Cue Giver one point for each Marker inside the Scoring Frame', () => {
        const scores = scoreRound({
            target: 'H15',
            cueGiverId: 'ann',
            markers: markers(['bob', 'H15'], ['bob', 'G14'], ['cal', 'I16']),
        });

        expect(scores.ann).toBe(3);
    });

    it('gives the Cue Giver nothing for a Marker outside the Scoring Frame', () => {
        const scores = scoreRound({
            target: 'H15',
            cueGiverId: 'ann',
            markers: markers(['bob', 'H17'], ['cal', 'A1']),
        });

        expect(scores.ann).toBe(0);
    });
});

describe('the Scoring Frame', () => {
    it('covers the Target and the eight Swatches around it', () => {
        expect(scoringFrame('H15')).toHaveLength(9);
        expect(scoringFrame('H15')).toContain('H15');
        expect(scoringFrame('H15')).toContain('G14');
        expect(scoringFrame('H15')).toContain('I16');
    });

    it('is clipped by the edge of the Board', () => {
        expect(scoringFrame('A1')).toEqual(['A1', 'A2', 'B1', 'B2']);
    });
});

describe('the Outer Ring', () => {
    it('covers the sixteen Swatches just outside the Scoring Frame', () => {
        expect(outerRing('H15')).toHaveLength(16);
        expect(outerRing('H15')).toContain('F13');
        expect(outerRing('H15')).toContain('J17');
    });

    it('leaves out everything the Scoring Frame already covers', () => {
        scoringFrame('H15').forEach((coordinate) => {
            expect(outerRing('H15')).not.toContain(coordinate);
        });
    });

    it('is clipped by the edge of the Board', () => {
        expect(outerRing('A1')).toEqual(['A3', 'B3', 'C1', 'C2', 'C3']);
    });
});
