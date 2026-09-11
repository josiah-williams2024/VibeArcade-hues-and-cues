import { describe, expect, it } from 'vite-plus/test';
import { generateBoard, swatchAt } from './board';
import { perceptualDistance } from './color';
import { dealCard } from './dealing';

const board = generateBoard();

describe('dealing the Swatches a Cue Giver chooses from', () => {
    it('deals four Swatches from the Board', () => {
        const card = dealCard(board);

        expect(card).toHaveLength(4);
        card.forEach((coordinate) => {
            expect(swatchAt(board, coordinate)).not.toBeNull();
        });
    });

    it('never deals two Swatches that look too alike', () => {
        for (let deal = 0; deal < 200; deal += 1) {
            const colors = dealCard(board).map(
                (coordinate) => swatchAt(board, coordinate)!.color,
            );

            for (let first = 0; first < colors.length; first += 1) {
                for (
                    let second = first + 1;
                    second < colors.length;
                    second += 1
                ) {
                    expect(
                        perceptualDistance(colors[first], colors[second]),
                    ).toBeGreaterThan(0.1);
                }
            }
        }
    });

    it('deals four different Swatches', () => {
        for (let deal = 0; deal < 50; deal += 1) {
            expect(new Set(dealCard(board)).size).toBe(4);
        }
    });

    it('gives up rather than dealing forever when nothing is different enough', () => {
        expect(dealCard(board, () => 0)).toHaveLength(4);
    });
});
