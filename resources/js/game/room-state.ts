import type { Game } from './game';
import { cueGiver } from './game';

/** Remove the target card until it is safe for this player to see it. */
export function gameForPlayer(game: Game, playerId: string): Game {
    const targetIsPublic =
        game.phase.name === 'reveal' || game.phase.name === 'finished';

    if (targetIsPublic || cueGiver(game).id === playerId) {
        return game;
    }

    return { ...game, card: [], target: null };
}
