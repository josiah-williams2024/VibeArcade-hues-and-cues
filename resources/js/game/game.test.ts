import { describe, expect, it } from 'vite-plus/test';
import {
    advanceReveal,
    chooseTarget,
    cueGiver,
    commitMarker,
    currentGuesser,
    isOccupied,
    passGate,
    placeMarker,
    startGame,
    playAgain,
    submitCue,
    winner,
} from './game';

describe('starting a game', () => {
    it('plays the players in the order they were entered', () => {
        const game = startGame(['Ann', 'Bob', 'Cal']);

        expect(game.players.map((player) => player.name)).toEqual([
            'Ann',
            'Bob',
            'Cal',
        ]);
    });

    it('makes everybody the Cue Giver twice with three to six players', () => {
        expect(startGame(['Ann', 'Bob', 'Cal']).totalRounds).toBe(6);
        expect(
            startGame(['Ann', 'Bob', 'Cal', 'Dee', 'Eve', 'Fay']).totalRounds,
        ).toBe(12);
    });

    it('makes everybody the Cue Giver once with seven or more players', () => {
        const seven = ['Ann', 'Bob', 'Cal', 'Dee', 'Eve', 'Fay', 'Gus'];

        expect(startGame(seven).totalRounds).toBe(7);
    });

    it('starts everybody on no Score', () => {
        const game = startGame(['Ann', 'Bob', 'Cal']);

        expect(game.scores).toEqual({ p0: 0, p1: 0, p2: 0 });
    });

    it('refuses to start with fewer than three players', () => {
        expect(() => startGame(['Ann', 'Bob'])).toThrow();
    });

    it('refuses to start with more than ten players', () => {
        const eleven = Array.from({ length: 11 }, (_, index) => `P${index}`);

        expect(() => startGame(eleven)).toThrow();
    });

    it('opens at the gate before the first Cue', () => {
        const game = startGame(['Ann', 'Bob', 'Cal']);

        expect(game.phase).toEqual({ name: 'gate', cueNumber: 1 });
        expect(game.roundNumber).toBe(1);
    });

    it('makes the first player the Cue Giver of the first Round', () => {
        const game = startGame(['Ann', 'Bob', 'Cal']);

        expect(cueGiver(game).name).toBe('Ann');
    });
});

describe('giving the first Cue', () => {
    it('deals four Swatches to choose between once the gate is passed', () => {
        const game = passGate(startGame(['Ann', 'Bob', 'Cal']));

        expect(game.phase).toEqual({ name: 'cue', cueNumber: 1 });
        expect(game.card).toHaveLength(4);
    });

    it('keeps the Target secret until a Swatch is chosen', () => {
        const game = passGate(startGame(['Ann', 'Bob', 'Cal']));

        expect(game.target).toBeNull();
    });

    it('takes the Swatch the Cue Giver picks as the Target', () => {
        const game = passGate(startGame(['Ann', 'Bob', 'Cal']));
        const chosen = chooseTarget(game, game.card[2]);

        expect(chosen.target).toBe(game.card[2]);
    });

    it('refuses a Target that was not on the card', () => {
        const game = passGate(startGame(['Ann', 'Bob', 'Cal']));

        const unavailable = ['A1', 'A2', 'A3', 'A4', 'A5'].find(
            (coordinate) => !game.card.includes(coordinate),
        )!;

        expect(() => chooseTarget(game, unavailable)).toThrow();
    });
});

describe('submitting a Cue', () => {
    const readyToCue = () => {
        const game = passGate(startGame(['Ann', 'Bob', 'Cal']));
        return chooseTarget(game, game.card[0]);
    };

    it('moves to placing once the Cue is given', () => {
        const game = submitCue(readyToCue(), 'frog');

        expect(game.phase).toEqual({ name: 'placing', cueNumber: 1 });
    });

    it('shows the Cue that was given', () => {
        expect(submitCue(readyToCue(), 'frog').cues).toEqual(['frog']);
    });

    it('refuses a Cue before a Target has been chosen', () => {
        const game = passGate(startGame(['Ann', 'Bob', 'Cal']));

        expect(() => submitCue(game, 'frog')).toThrow();
    });

    it('asks the player after the Cue Giver to place first', () => {
        const game = submitCue(readyToCue(), 'frog');

        expect(currentGuesser(game)?.name).toBe('Bob');
    });
});

describe('placing a Marker', () => {
    const placing = () => {
        const game = passGate(startGame(['Ann', 'Bob', 'Cal']));
        return submitCue(chooseTarget(game, game.card[0]), 'frog');
    };

    it('shows where the Guesser is pointing before they commit', () => {
        const game = placeMarker(placing(), 'D10');

        expect(game.pendingMarker).toBe('D10');
        expect(game.markers).toEqual([]);
    });

    it('lets a Guesser move their Marker before they commit', () => {
        const game = placeMarker(placeMarker(placing(), 'D10'), 'E11');

        expect(game.pendingMarker).toBe('E11');
    });

    it('commits the Marker to the Guesser who placed it', () => {
        const game = commitMarker(placeMarker(placing(), 'D10'));

        expect(game.markers).toEqual([{ playerId: 'p1', coordinate: 'D10' }]);
        expect(game.pendingMarker).toBeNull();
    });

    it('passes play to the next Guesser once a Marker is committed', () => {
        const game = commitMarker(placeMarker(placing(), 'D10'));

        expect(currentGuesser(game)?.name).toBe('Cal');
    });

    it('treats a Swatch holding a Marker as occupied', () => {
        const game = commitMarker(placeMarker(placing(), 'D10'));

        expect(isOccupied(game, 'D10')).toBe(true);
        expect(isOccupied(game, 'D11')).toBe(false);
    });

    it('refuses a Marker on a Swatch that already holds one', () => {
        const game = commitMarker(placeMarker(placing(), 'D10'));

        expect(() => placeMarker(game, 'D10')).toThrow();
    });
});

describe('moving through a Round', () => {
    const everybodyPlaces = (
        game: ReturnType<typeof startGame>,
        from: number,
    ) => {
        let playing = game;
        let column = from;

        while (currentGuesser(playing) !== null) {
            playing = commitMarker(placeMarker(playing, `D${column}`));
            column += 1;
        }

        return playing;
    };

    const afterFirstPlacement = () => {
        const opened = passGate(startGame(['Ann', 'Bob', 'Cal']));
        const cued = submitCue(chooseTarget(opened, opened.card[0]), 'frog');

        return everybodyPlaces(cued, 10);
    };

    it('returns to the gate for the second Cue once everybody has placed', () => {
        expect(afterFirstPlacement().phase).toEqual({
            name: 'gate',
            cueNumber: 2,
        });
    });

    it('keeps the Target and the card through the second gate', () => {
        const game = afterFirstPlacement();
        const second = passGate(game);

        expect(second.phase).toEqual({ name: 'cue', cueNumber: 2 });
        expect(second.target).toBe(game.target);
        expect(second.card).toEqual(game.card);
    });

    it('keeps the Markers from the first Cue on the Board', () => {
        expect(afterFirstPlacement().markers).toHaveLength(2);
    });

    it('places in the opposite order after the second Cue', () => {
        const game = submitCue(passGate(afterFirstPlacement()), 'green thing');

        expect(currentGuesser(game)?.name).toBe('Cal');
    });

    it('moves to the reveal once everybody has placed twice', () => {
        const second = submitCue(
            passGate(afterFirstPlacement()),
            'green thing',
        );
        const game = everybodyPlaces(second, 20);

        expect(game.phase).toEqual({ name: 'reveal', step: 1 });
        expect(game.markers).toHaveLength(4);
    });
});

describe('the reveal', () => {
    const atReveal = () => {
        const opened = passGate(startGame(['Ann', 'Bob', 'Cal']));
        const target = opened.card[0];
        let game = submitCue(chooseTarget(opened, target), 'frog');

        game = commitMarker(placeMarker(game, target));
        game = commitMarker(placeMarker(game, 'A1'));
        game = submitCue(passGate(game), 'green thing');
        game = commitMarker(placeMarker(game, 'A2'));
        game = commitMarker(placeMarker(game, 'A3'));

        return game;
    };

    it('shows the Target, then the Scoring Frame, then the points', () => {
        let game = atReveal();

        expect(game.phase).toEqual({ name: 'reveal', step: 1 });
        game = advanceReveal(game);
        expect(game.phase).toEqual({ name: 'reveal', step: 2 });
        game = advanceReveal(game);
        expect(game.phase).toEqual({ name: 'reveal', step: 3 });
    });

    it('leaves the Scores alone until the points are shown', () => {
        const game = advanceReveal(atReveal());

        expect(game.scores).toEqual({ p0: 0, p1: 0, p2: 0 });
    });

    it('adds the Round to the Scores when the points are shown', () => {
        const game = advanceReveal(advanceReveal(atReveal()));

        expect(game.scores.p1).toBe(3);
        expect(game.scores.p0).toBe(1);
    });

    it('starts the next Round with a clean Board', () => {
        const game = advanceReveal(advanceReveal(advanceReveal(atReveal())));

        expect(game.roundNumber).toBe(2);
        expect(game.phase).toEqual({ name: 'gate', cueNumber: 1 });
        expect(game.markers).toEqual([]);
        expect(game.cues).toEqual([]);
        expect(game.target).toBeNull();
        expect(cueGiver(game).name).toBe('Bob');
    });

    it('remembers every Cue used in the game', () => {
        const game = advanceReveal(advanceReveal(advanceReveal(atReveal())));

        expect(game.cueHistory).toEqual(['frog', 'green thing']);
    });
});

describe('ending the game', () => {
    const lastRound = (scores: Record<string, number>) => ({
        ...startGame(['Ann', 'Bob', 'Cal']),
        roundNumber: 6,
        phase: { name: 'reveal', step: 3 } as const,
        scores,
    });

    it('finishes after the last Round when somebody leads', () => {
        const game = advanceReveal(lastRound({ p0: 9, p1: 4, p2: 2 }));

        expect(game.phase).toEqual({ name: 'finished' });
    });

    it('plays another round robin when the lead is tied', () => {
        const game = advanceReveal(lastRound({ p0: 9, p1: 9, p2: 2 }));

        expect(game.phase).toEqual({ name: 'gate', cueNumber: 1 });
        expect(game.roundNumber).toBe(7);
        expect(game.totalRounds).toBe(9);
    });
});

describe('after the game', () => {
    const finished = (scores: Record<string, number>) => ({
        ...startGame(['Ann', 'Bob', 'Cal']),
        roundNumber: 6,
        phase: { name: 'finished' } as const,
        scores,
        cueHistory: ['frog'],
    });

    it('names the player with the highest Score as the winner', () => {
        expect(winner(finished({ p0: 4, p1: 9, p2: 2 }))?.name).toBe('Bob');
    });

    it('starts a fresh game with the same players in the same order', () => {
        const again = playAgain(finished({ p0: 4, p1: 9, p2: 2 }));

        expect(again.players.map((player) => player.name)).toEqual([
            'Ann',
            'Bob',
            'Cal',
        ]);
        expect(again.scores).toEqual({ p0: 0, p1: 0, p2: 0 });
        expect(again.roundNumber).toBe(1);
        expect(again.phase).toEqual({ name: 'gate', cueNumber: 1 });
        expect(again.cueHistory).toEqual([]);
    });
});
