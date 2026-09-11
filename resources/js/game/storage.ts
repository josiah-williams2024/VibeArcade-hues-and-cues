import { type Game } from './game';

const KEY = 'hues-and-cues/game';

/** Keep the game so that a reload does not end the evening. */
export function saveGame(game: Game): void {
    try {
        localStorage.setItem(KEY, JSON.stringify(game));
    } catch {
        // A browser that refuses to store is not a reason to stop playing.
    }
}

export function loadGame(): Game | null {
    try {
        const stored = localStorage.getItem(KEY);

        return stored === null ? null : (JSON.parse(stored) as Game);
    } catch {
        return null;
    }
}

export function forgetGame(): void {
    try {
        localStorage.removeItem(KEY);
    } catch {
        // Nothing to do: the game simply will not be resumable.
    }
}
