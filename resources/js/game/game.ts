import { type Board, type Coordinate, generateBoard } from './board';
import { dealCard } from './dealing';
import { type Marker, scoreRound } from './scoring';

export const FEWEST_PLAYERS = 3;
export const MOST_PLAYERS = 10;

/** Above this many players, everybody is Cue Giver once instead of twice. */
const MOST_PLAYERS_FOR_TWO_TURNS = 6;

/** How many Rounds a game of this size takes. */
export function roundsForPlayers(playerCount: number): number {
    return playerCount <= MOST_PLAYERS_FOR_TWO_TURNS
        ? playerCount * 2
        : playerCount;
}

export interface Player {
    readonly id: string;
    readonly name: string;
}

/** Where a Round has got to. */
export type Phase =
    | { readonly name: 'gate'; readonly cueNumber: 1 | 2 }
    | { readonly name: 'cue'; readonly cueNumber: 1 | 2 }
    | { readonly name: 'placing'; readonly cueNumber: 1 | 2 }
    | { readonly name: 'reveal'; readonly step: 1 | 2 | 3 }
    | { readonly name: 'finished' };

/** What a Game needs from the outside world: the Board, and chance. */
export interface GameDependencies {
    readonly board: Board;
    readonly random: () => number;
}

let sharedBoard: Board | null = null;

/** The one Board every game is played on. */
export function gameBoard(): Board {
    sharedBoard ??= generateBoard();

    return sharedBoard;
}

function defaultDependencies(): GameDependencies {
    return { board: gameBoard(), random: Math.random };
}

export interface Game {
    readonly players: readonly Player[];
    readonly totalRounds: number;
    readonly scores: Readonly<Record<string, number>>;
    readonly roundNumber: number;
    readonly phase: Phase;
    /** The Swatches this Round's Cue Giver chooses between. */
    readonly card: readonly Coordinate[];
    readonly target: Coordinate | null;
    /** The Cues given this Round, first then second. */
    readonly cues: readonly string[];
    /** How many Guessers have finished placing during this Cue. */
    readonly placingIndex: number;
    /** Where the Guesser placing right now is pointing, before they commit. */
    readonly pendingMarker: Coordinate | null;
    /** The Markers committed so far this Round. */
    readonly markers: readonly Marker[];
    /** Every Cue used so far this game, so the table can spot a repeat. */
    readonly cueHistory: readonly string[];
}

/** Whoever knows the Target this Round. */
export function cueGiver(game: Game): Player {
    return game.players[cueGiverIndex(game)];
}

function cueGiverIndex(game: Game): number {
    return (game.roundNumber - 1) % game.players.length;
}

/**
 * The order the Guessers place in: round the table from the Cue Giver after the
 * first Cue, and back the other way after the second, so that going last is not
 * a permanent disadvantage.
 */
export function placingOrder(game: Game, cueNumber: 1 | 2): Player[] {
    const first = cueGiverIndex(game);

    const order = game.players
        .map(
            (_, offset) =>
                game.players[(first + offset + 1) % game.players.length],
        )
        .slice(0, game.players.length - 1);

    return cueNumber === 2 ? order.reverse() : order;
}

/** Whoever should be placing a Marker right now, if anybody. */
export function currentGuesser(game: Game): Player | null {
    if (game.phase.name !== 'placing') {
        return null;
    }

    return placingOrder(game, game.phase.cueNumber)[game.placingIndex] ?? null;
}

/** Begin a game with these players, in this seating order. */
export function startGame(names: readonly string[]): Game {
    if (names.length < FEWEST_PLAYERS || names.length > MOST_PLAYERS) {
        throw new Error(
            `A game needs ${FEWEST_PLAYERS} to ${MOST_PLAYERS} players, not ${names.length}.`,
        );
    }

    const players = names.map((name, index) => ({ id: `p${index}`, name }));
    const turnsEach = players.length <= MOST_PLAYERS_FOR_TWO_TURNS ? 2 : 1;

    return {
        players,
        totalRounds: players.length * turnsEach,
        scores: Object.fromEntries(players.map((player) => [player.id, 0])),
        roundNumber: 1,
        phase: { name: 'gate', cueNumber: 1 },
        card: [],
        target: null,
        cues: [],
        placingIndex: 0,
        pendingMarker: null,
        markers: [],
        cueHistory: [],
    };
}

/**
 * Let the Cue Giver past the gate. Before the first Cue this deals the Swatches
 * they choose between; before the second it just shows them the Target again.
 */
export function passGate(
    game: Game,
    dependencies = defaultDependencies(),
): Game {
    if (game.phase.name !== 'gate') {
        return game;
    }

    const { cueNumber } = game.phase;

    return {
        ...game,
        phase: { name: 'cue', cueNumber },
        card:
            cueNumber === 1
                ? dealCard(dependencies.board, dependencies.random)
                : game.card,
    };
}

/** The Cue Giver picks one of the dealt Swatches as the Target. */
export function chooseTarget(game: Game, target: Coordinate): Game {
    if (!game.card.includes(target)) {
        throw new Error(`${target} is not one of the Swatches on offer.`);
    }

    return { ...game, target };
}

/** The Cue Giver offers their Cue, and the Guessers start placing. */
export function submitCue(game: Game, cue: string): Game {
    if (game.phase.name !== 'cue') {
        return game;
    }

    if (game.target === null) {
        throw new Error('The Cue Giver must choose a Target before cueing.');
    }

    return {
        ...game,
        phase: { name: 'placing', cueNumber: game.phase.cueNumber },
        cues: [...game.cues, cue],
        cueHistory: [...game.cueHistory, cue],
        placingIndex: 0,
    };
}

/** Whether a Swatch already holds a Marker, and so cannot be chosen again. */
export function isOccupied(game: Game, coordinate: Coordinate): boolean {
    return game.markers.some((marker) => marker.coordinate === coordinate);
}

/** Point at a Swatch. Nothing is committed until the Guesser says they are done. */
export function placeMarker(game: Game, coordinate: Coordinate): Game {
    if (game.phase.name !== 'placing') {
        return game;
    }

    if (isOccupied(game, coordinate)) {
        throw new Error(`${coordinate} already holds a Marker.`);
    }

    return { ...game, pendingMarker: coordinate };
}

/** The Guesser is done: their Marker sticks, and play passes on. */
export function commitMarker(game: Game): Game {
    const guesser = currentGuesser(game);

    if (guesser === null || game.pendingMarker === null) {
        return game;
    }

    const placed: Game = {
        ...game,
        markers: [
            ...game.markers,
            { playerId: guesser.id, coordinate: game.pendingMarker },
        ],
        pendingMarker: null,
        placingIndex: game.placingIndex + 1,
    };

    return currentGuesser(placed) === null ? endPlacing(placed) : placed;
}

/**
 * Everybody has placed for this Cue. After the first Cue the Cue Giver is sent
 * back behind the gate for the second; after the second, the Round is revealed.
 */
function endPlacing(game: Game): Game {
    if (game.phase.name !== 'placing') {
        return game;
    }

    return {
        ...game,
        phase:
            game.phase.cueNumber === 1
                ? { name: 'gate', cueNumber: 2 }
                : { name: 'reveal', step: 1 },
        placingIndex: 0,
    };
}

/** What each player earned this Round, before it is added to their Score. */
export function roundScores(game: Game): Record<string, number> {
    if (game.target === null) {
        return {};
    }

    return scoreRound({
        target: game.target,
        cueGiverId: cueGiver(game).id,
        markers: game.markers,
    });
}

function applyRoundScores(game: Game): Game {
    const earned = roundScores(game);

    return {
        ...game,
        scores: Object.fromEntries(
            Object.entries(game.scores).map(([playerId, score]) => [
                playerId,
                score + (earned[playerId] ?? 0),
            ]),
        ),
    };
}

/** Whether more than one player is level at the top of the Scores. */
function leadIsTied(game: Game): boolean {
    const scores = Object.values(game.scores);
    const best = Math.max(...scores);

    return scores.filter((score) => score === best).length > 1;
}

function startNextRound(game: Game): Game {
    const played = game.roundNumber >= game.totalRounds;

    if (played && !leadIsTied(game)) {
        return { ...game, phase: { name: 'finished' } };
    }

    return {
        ...game,
        // A tied lead sends everybody round the table one more time.
        totalRounds: played
            ? game.totalRounds + game.players.length
            : game.totalRounds,
        roundNumber: game.roundNumber + 1,
        phase: { name: 'gate', cueNumber: 1 },
        card: [],
        target: null,
        cues: [],
        markers: [],
        pendingMarker: null,
        placingIndex: 0,
    };
}

/**
 * Move the reveal on a beat: the Target, then the Scoring Frame over it, then
 * the points. After the points, the next Round or the end of the game.
 */
export function advanceReveal(game: Game): Game {
    if (game.phase.name !== 'reveal') {
        return game;
    }

    if (game.phase.step === 3) {
        return startNextRound(game);
    }

    const step = (game.phase.step + 1) as 2 | 3;
    const shown: Game = { ...game, phase: { name: 'reveal', step } };

    return step === 3 ? applyRoundScores(shown) : shown;
}

/** Whoever won, once the game is finished. */
export function winner(game: Game): Player | null {
    if (game.phase.name !== 'finished') {
        return null;
    }

    const best = Math.max(...Object.values(game.scores));

    return (
        game.players.find((player) => game.scores[player.id] === best) ?? null
    );
}

/** Another game with the same people, in the same seats. */
export function playAgain(game: Game): Game {
    return startGame(game.players.map((player) => player.name));
}
