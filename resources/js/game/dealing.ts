import { type Board, type Coordinate, type Swatch } from './board';
import { perceptualDistance } from './color';

/** How many Swatches the Cue Giver chooses between each Round. */
export const CARD_SIZE = 4;

/**
 * How far apart two dealt Swatches must look. Below this the Cue Giver is
 * choosing between colours nobody could describe differently.
 */
const SMALLEST_DIFFERENCE = 0.12;

/** How many Swatches to try for one slot before settling for what we have. */
const MOST_ATTEMPTS = 200;

function drawSwatch(board: Board, random: () => number): Swatch {
    return board.swatches[Math.floor(random() * board.swatches.length)];
}

/** Deal the Swatches a Cue Giver chooses the Target from. */
export function dealCard(
    board: Board,
    random: () => number = Math.random,
): Coordinate[] {
    const dealt: Swatch[] = [];

    while (dealt.length < CARD_SIZE) {
        let accepted: Swatch | null = null;

        for (let attempt = 0; attempt < MOST_ATTEMPTS; attempt += 1) {
            const candidate = drawSwatch(board, random);

            const differsFromAll = dealt.every(
                (swatch) =>
                    perceptualDistance(swatch.color, candidate.color) >=
                    SMALLEST_DIFFERENCE,
            );

            if (differsFromAll) {
                accepted = candidate;
                break;
            }
        }

        dealt.push(accepted ?? drawSwatch(board, random));
    }

    return dealt.map((swatch) => swatch.coordinate);
}
