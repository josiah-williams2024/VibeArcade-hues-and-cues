<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import BoardGrid, { type PlacedMarker } from './BoardGrid.vue';
import CueDesk from './CueDesk.vue';
import { type Coordinate } from '@/game/board';
import { colorForPlayer, initialOf } from '@/game/players';
import { outerRing, scoreForMarker, scoringFrame } from '@/game/scoring';
import { forgetGame, loadGame, saveGame } from '@/game/storage';
import {
    FEWEST_PLAYERS,
    MOST_PLAYERS,
    type Game,
    chooseTarget,
    commitMarker,
    cueGiver,
    currentGuesser,
    passGate,
    advanceReveal,
    placeMarker,
    playAgain,
    roundScores,
    roundsForPlayers,
    startGame,
    submitCue,
    winner,
} from '@/game/game';

type RoomAction =
    | { kind: 'open-gate' }
    | { kind: 'choose-target'; value: Coordinate }
    | { kind: 'give-cue'; value: string }
    | { kind: 'place-marker'; value: Coordinate }
    | { kind: 'commit-marker' }
    | { kind: 'advance-reveal' }
    | { kind: 'play-again' };

const props = defineProps<{
    room?: { game: Game; playerId: string; host: boolean };
}>();
const emit = defineEmits<{ action: [action: RoomAction] }>();
const names = ref<string[]>(['', '', '']);
const localGame = ref<Game | null>(loadGame());
const game = computed(() => props.room?.game ?? localGame.value);
const cueText = ref('');

const enteredNames = computed(() =>
    names.value.map((name) => name.trim()).filter((name) => name !== ''),
);

const canStart = computed(() => enteredNames.value.length >= FEWEST_PLAYERS);

const phase = computed(() => game.value?.phase ?? null);

const currentCueGiver = computed(() =>
    game.value === null ? null : cueGiver(game.value),
);

const guesser = computed(() =>
    game.value === null ? null : currentGuesser(game.value),
);

const lookOf = computed(() => {
    const look = new Map<string, { initial: string; color: string }>();

    game.value?.players.forEach((player, index) =>
        look.set(player.id, {
            initial: initialOf(player.name),
            color: colorForPlayer(index),
        }),
    );

    return look;
});

const placedMarkers = computed<PlacedMarker[]>(() =>
    (game.value?.markers ?? []).map((marker) => ({
        coordinate: marker.coordinate,
        initial: lookOf.value.get(marker.playerId)?.initial ?? '?',
        color: lookOf.value.get(marker.playerId)?.color ?? '#ffffff',
    })),
);

const occupied = computed(() =>
    (game.value?.markers ?? []).map((marker) => marker.coordinate),
);

const frameSwatches = computed(() =>
    game.value?.target == null ? [] : scoringFrame(game.value.target),
);

const outerRingSwatches = computed(() =>
    game.value?.target == null ? [] : outerRing(game.value.target),
);

/** What each player earned this Round, shown only once the points are up. */
const earnedThisRound = computed(() =>
    game.value === null ? {} : roundScores(game.value),
);

const roundsAhead = computed(() => roundsForPlayers(enteredNames.value.length));

const hovered = ref<Coordinate | null>(null);

const badges = computed<Record<string, number>>(() => {
    const shown: Record<string, number> = {};

    if (game.value?.target != null) {
        game.value.markers.forEach((marker) => {
            shown[marker.coordinate] = scoreForMarker(
                game.value!.target!,
                marker.coordinate,
            );
        });
    }

    return shown;
});

watch(
    localGame,
    (current) => {
        if (current === null) {
            forgetGame();
        } else {
            saveGame(current);
        }
    },
    { deep: true },
);

function abandon(): void {
    localGame.value = null;
    names.value = ['', '', ''];
}

function addPlayer(): void {
    if (names.value.length < MOST_PLAYERS) {
        names.value.push('');
    }
}

function removePlayer(index: number): void {
    names.value.splice(index, 1);
}

function begin(): void {
    localGame.value = startGame(enteredNames.value);
}

function openGate(): void {
    if (props.room) {
        emit('action', { kind: 'open-gate' });
    } else {
        localGame.value = passGate(game.value!);
    }
}

function pickTarget(coordinate: string): void {
    if (props.room) {
        emit('action', { kind: 'choose-target', value: coordinate });
    } else {
        localGame.value = chooseTarget(game.value!, coordinate);
    }
}

function giveCue(): void {
    if (props.room) {
        emit('action', { kind: 'give-cue', value: cueText.value.trim() });
    } else {
        localGame.value = submitCue(game.value!, cueText.value.trim());
    }
    cueText.value = '';
}

function point(coordinate: Coordinate): void {
    if (props.room) {
        emit('action', { kind: 'place-marker', value: coordinate });
    } else {
        localGame.value = placeMarker(game.value!, coordinate);
    }
}

function done(): void {
    if (props.room) {
        emit('action', { kind: 'commit-marker' });
    } else {
        localGame.value = commitMarker(game.value!);
    }
}

function nextRevealStep(): void {
    if (props.room) {
        emit('action', { kind: 'advance-reveal' });
    } else {
        localGame.value = advanceReveal(game.value!);
    }
}

function again(): void {
    if (props.room) {
        emit('action', { kind: 'play-again' });
    } else {
        localGame.value = playAgain(game.value!);
    }
}

const isCueGiver = computed(
    () => !props.room || currentCueGiver.value?.id === props.room.playerId,
);
const isGuesser = computed(
    () => !props.room || guesser.value?.id === props.room.playerId,
);
</script>

<template>
    <div class="min-h-screen bg-neutral-900 p-8 text-neutral-100">
        <aside
            v-if="game !== null && phase?.name !== 'finished'"
            class="mb-6 flex flex-wrap items-start gap-8"
        >
            <p class="text-neutral-400">
                Round {{ game.roundNumber }} of {{ game.totalRounds }}
            </p>
            <p class="text-neutral-400">
                Cue giver: {{ currentCueGiver?.name }}
            </p>
            <ul aria-label="Scoreboard" class="flex gap-4">
                <li
                    v-for="(player, index) in game.players"
                    :key="player.id"
                    class="flex items-center gap-2"
                >
                    <span
                        class="h-3 w-3 rounded-full border border-neutral-500"
                        :style="{ backgroundColor: colorForPlayer(index) }"
                    ></span>
                    {{ player.name }}
                    <strong>{{ game.scores[player.id] }}</strong>
                </li>
            </ul>
            <button
                v-if="!room"
                type="button"
                class="rounded bg-neutral-800 px-3 py-1 text-sm text-neutral-400"
                @click="abandon"
            >
                Abandon game
            </button>
            <details>
                <summary class="cursor-pointer text-neutral-400">
                    Cues used
                </summary>
                <ul
                    aria-label="Cues used"
                    class="mt-2 flex flex-col gap-1 text-sm"
                >
                    <li
                        v-for="(cue, index) in game.cueHistory"
                        :key="`${cue}-${index}`"
                    >
                        {{ cue }}
                    </li>
                </ul>
            </details>
        </aside>

        <section v-if="game === null && !room">
            <h1 class="mb-6 text-2xl font-medium">Hues and Cues</h1>

            <ol class="mb-4 flex flex-col gap-2">
                <li v-for="(_, index) in names" :key="index" class="flex gap-2">
                    <input
                        v-model="names[index]"
                        type="text"
                        :aria-label="`Player ${index + 1}`"
                        :placeholder="`Player ${index + 1}`"
                        class="w-64 rounded bg-neutral-800 px-3 py-2"
                    />
                    <button
                        type="button"
                        class="rounded px-2 text-neutral-400 disabled:opacity-30"
                        :aria-label="`Remove player ${index + 1}`"
                        :disabled="names.length <= FEWEST_PLAYERS"
                        @click="removePlayer(index)"
                    >
                        &times;
                    </button>
                </li>
            </ol>

            <div class="flex gap-3">
                <button
                    type="button"
                    class="rounded bg-neutral-700 px-4 py-2"
                    :disabled="names.length >= MOST_PLAYERS"
                    @click="addPlayer"
                >
                    Add player
                </button>
                <button
                    type="button"
                    class="rounded bg-emerald-600 px-4 py-2 disabled:opacity-40"
                    :disabled="!canStart"
                    @click="begin"
                >
                    Start game
                </button>
            </div>

            <p class="mt-4 text-sm text-neutral-400">
                {{ enteredNames.length }} playing &middot;
                {{ roundsAhead }} rounds
            </p>
        </section>

        <section
            v-else-if="phase?.name === 'gate' && isCueGiver"
            class="flex min-h-[80vh] flex-col items-center justify-center gap-4 text-center"
        >
            <h2 class="text-3xl font-medium">
                Pass to {{ currentCueGiver?.name }}
            </h2>
            <p class="text-neutral-400">Everybody else, look away.</p>
            <button
                type="button"
                class="rounded bg-emerald-600 px-6 py-3 text-lg"
                @click="openGate"
            >
                I'm {{ currentCueGiver?.name }}
            </button>
        </section>

        <CueDesk
            v-else-if="phase?.name === 'cue' && isCueGiver"
            :cue-giver-name="currentCueGiver!.name"
            :cue-number="phase.cueNumber"
            :card="game!.card"
            :target="game!.target"
            :first-cue="game!.cues[0]"
            :cue-text="cueText"
            @choose-target="pickTarget"
            @update-cue="cueText = $event"
            @submit-cue="giveCue"
        />

        <section
            v-if="
                room &&
                !isCueGiver &&
                (phase?.name === 'gate' || phase?.name === 'cue')
            "
            class="flex min-h-[70vh] flex-col items-center justify-center gap-3 text-center"
        >
            <div
                class="grid size-16 animate-pulse place-items-center rounded-full bg-fuchsia-500/20 text-3xl"
            >
                ◉
            </div>
            <h2 class="text-2xl font-medium">
                {{ currentCueGiver?.name }} is choosing a hue
            </h2>
            <p class="text-neutral-400">
                The target stays hidden until reveal.
            </p>
        </section>

        <section
            v-if="game !== null && phase?.name === 'placing'"
            class="flex flex-col gap-4"
        >
            <header class="flex items-baseline gap-6">
                <h2 class="text-xl font-medium">
                    {{ guesser?.name }} to place
                </h2>
                <ul
                    aria-label="Cues this round"
                    class="flex items-baseline gap-2"
                >
                    <li
                        v-for="cue in game.cues"
                        :key="cue"
                        class="rounded bg-neutral-800 px-2 py-1"
                    >
                        {{ cue }}
                    </li>
                </ul>
            </header>

            <BoardGrid
                :markers="placedMarkers"
                :pending="game.pendingMarker"
                :occupied="occupied"
                :interactive="isGuesser"
                @select="point"
                @hover="hovered = $event"
            />

            <div v-if="isGuesser">
                <button
                    type="button"
                    class="rounded bg-emerald-600 px-4 py-2 disabled:opacity-40"
                    :disabled="game.pendingMarker === null"
                    @click="done"
                >
                    Done
                </button>
            </div>
        </section>

        <section
            v-else-if="game !== null && phase?.name === 'reveal'"
            class="flex flex-col gap-4"
        >
            <header class="flex items-baseline gap-6">
                <h2 class="text-xl font-medium">
                    The target was {{ game.target }}
                </h2>
                <p v-if="phase.step >= 2" class="text-neutral-400">
                    Scoring frame
                </p>
            </header>

            <BoardGrid
                :markers="placedMarkers"
                :pending="null"
                :occupied="occupied"
                :interactive="false"
                :target="game.target"
                :scoring-frame="phase.step >= 2 ? frameSwatches : []"
                :outer-ring="phase.step >= 2 ? outerRingSwatches : []"
                :badges="phase.step >= 3 ? badges : {}"
            />

            <ul v-if="phase.step >= 3" class="flex gap-4">
                <li v-for="player in game.players" :key="player.id">
                    {{ player.name }} scored
                    {{ earnedThisRound[player.id] ?? 0 }}
                </li>
            </ul>

            <div v-if="!room || room.host">
                <button
                    type="button"
                    class="rounded bg-emerald-600 px-4 py-2"
                    @click="nextRevealStep"
                >
                    Next
                </button>
            </div>
        </section>

        <section
            v-else-if="game !== null && phase?.name === 'finished'"
            class="flex min-h-[80vh] flex-col items-center justify-center gap-6 text-center"
        >
            <h2 class="text-3xl font-medium">{{ winner(game)?.name }} wins</h2>

            <ul aria-label="Final scores" class="flex flex-col gap-1">
                <li v-for="player in game.players" :key="player.id">
                    {{ player.name }} {{ game.scores[player.id] }}
                </li>
            </ul>

            <div class="flex gap-3">
                <button
                    v-if="!room || room.host"
                    type="button"
                    class="rounded bg-emerald-600 px-4 py-2"
                    @click="again"
                >
                    Play again
                </button>
                <button
                    v-if="!room"
                    type="button"
                    class="rounded bg-neutral-700 px-4 py-2"
                    @click="abandon"
                >
                    New game
                </button>
            </div>
        </section>
    </div>
</template>
