import {
    COLUMN_COUNT,
    ROW_COUNT,
    type Coordinate,
    coordinateOf,
    parseCoordinate,
} from './board';

/**
 * How many Swatches apart two Coordinates are, counting a diagonal step as one
 * step. This is the shape of the Scoring Frame: a ring at each distance.
 */
function stepsApart(first: Coordinate, second: Coordinate): number | null {
    const from = parseCoordinate(first);
    const to = parseCoordinate(second);

    if (!from || !to) {
        return null;
    }

    return Math.max(
        Math.abs(from.rowIndex - to.rowIndex),
        Math.abs(from.columnIndex - to.columnIndex),
    );
}

/** Every Coordinate exactly this many steps from the Target, clipped by the Board. */
function ringAround(target: Coordinate, steps: number): Coordinate[] {
    const centre = parseCoordinate(target);

    if (!centre) {
        return [];
    }

    const covered: Coordinate[] = [];

    for (
        let row = centre.rowIndex - steps;
        row <= centre.rowIndex + steps;
        row += 1
    ) {
        for (
            let column = centre.columnIndex - steps;
            column <= centre.columnIndex + steps;
            column += 1
        ) {
            const onBoard =
                row >= 0 &&
                row < ROW_COUNT &&
                column >= 0 &&
                column < COLUMN_COUNT;

            const onThisRing =
                Math.max(
                    Math.abs(row - centre.rowIndex),
                    Math.abs(column - centre.columnIndex),
                ) === steps;

            if (onBoard && (steps === 0 || onThisRing)) {
                covered.push(coordinateOf(row, column));
            }
        }
    }

    return covered;
}

/**
 * The Swatches the Scoring Frame covers: the Target and the eight Swatches
 * touching it, clipped by the edge of the Board.
 */
export function scoringFrame(target: Coordinate): Coordinate[] {
    return [...ringAround(target, 0), ...ringAround(target, 1)].sort();
}

/** The Swatches just outside the Scoring Frame, where a Marker is worth one. */
export function outerRing(target: Coordinate): Coordinate[] {
    return ringAround(target, 2);
}

/** What a single Marker is worth, given where the Target was. */
export function scoreForMarker(target: Coordinate, marker: Coordinate): number {
    const steps = stepsApart(target, marker);

    if (steps === null) {
        return 0;
    }

    return [3, 2, 1][steps] ?? 0;
}

/**
 * Whether a Marker landed in the 3x3 Frame around the Target, which is what the
 * Cue Giver is paid for.
 */
function isInsideScoringFrame(target: Coordinate, marker: Coordinate): boolean {
    const steps = stepsApart(target, marker);

    return steps !== null && steps <= 1;
}

/** One Guesser's claim that a particular Swatch is the Target. */
export interface Marker {
    readonly playerId: string;
    readonly coordinate: Coordinate;
}

export interface RoundToScore {
    readonly target: Coordinate;
    readonly cueGiverId: string;
    readonly markers: readonly Marker[];
}

/** What every player earned this Round, keyed by player. */
export function scoreRound(round: RoundToScore): Record<string, number> {
    const scores: Record<string, number> = { [round.cueGiverId]: 0 };

    for (const marker of round.markers) {
        scores[marker.playerId] =
            (scores[marker.playerId] ?? 0) +
            scoreForMarker(round.target, marker.coordinate);

        if (isInsideScoringFrame(round.target, marker.coordinate)) {
            scores[round.cueGiverId] += 1;
        }
    }

    return scores;
}
