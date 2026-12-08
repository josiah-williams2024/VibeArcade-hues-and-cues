<script setup lang="ts">
import BoardGrid from './BoardGrid.vue';
import { type Coordinate, swatchAt } from '@/game/board';
import { gameBoard } from '@/game/game';

defineProps<{
    cueGiverName: string;
    cueNumber: 1 | 2;
    card: readonly Coordinate[];
    target: Coordinate | null;
    firstCue?: string;
    cueText: string;
}>();

const emit = defineEmits<{
    chooseTarget: [Coordinate];
    updateCue: [string];
    submitCue: [];
}>();

const board = gameBoard();

function hexOf(coordinate: Coordinate): string {
    return swatchAt(board, coordinate)?.hex ?? '#000000';
}

function updateCue(event: Event): void {
    emit('updateCue', (event.target as HTMLInputElement).value);
}
</script>

<template>
    <section class="flex flex-col gap-6 xl:flex-row">
        <div class="min-w-0 flex-1 overflow-x-auto rounded-2xl bg-black/40 p-3">
            <BoardGrid
                :markers="[]"
                :pending="null"
                :occupied="[]"
                :interactive="false"
                :target="target"
                compact
            />
        </div>

        <aside
            class="flex flex-col gap-6 rounded-2xl border border-amber-300/30 bg-neutral-800 p-6 xl:sticky xl:top-8 xl:w-88 xl:shrink-0 xl:self-start"
        >
            <div>
                <p
                    class="text-xs font-semibold tracking-widest text-amber-300 uppercase"
                >
                    Cue desk
                </p>
                <h2 class="text-2xl font-medium">
                    {{ cueGiverName }}’s private view
                </h2>
                <p class="text-sm text-neutral-400">
                    The Board stays beside every decision.
                </p>
            </div>

            <div v-if="cueNumber === 1" class="grid grid-cols-2 gap-3">
                <button
                    v-for="coordinate in card"
                    :key="coordinate"
                    type="button"
                    class="flex flex-col gap-2 rounded-xl border-2 p-2 text-left"
                    :class="
                        target === coordinate
                            ? 'border-amber-300 bg-amber-300/10'
                            : 'border-neutral-600'
                    "
                    :aria-label="`Choose ${coordinate}`"
                    @click="emit('chooseTarget', coordinate)"
                >
                    <span
                        class="h-16 w-full rounded-lg"
                        :style="{ backgroundColor: hexOf(coordinate) }"
                    ></span>
                    <strong>{{ coordinate }}</strong>
                </button>
            </div>

            <div
                v-else
                class="flex items-center gap-4 rounded-xl bg-neutral-900 p-3"
            >
                <span
                    class="h-16 w-16 shrink-0 rounded-lg border-2 border-white"
                    :style="{ backgroundColor: hexOf(target!) }"
                ></span>
                <div>
                    <p class="text-sm text-neutral-400">Your swatch</p>
                    <strong>{{ target }}</strong>
                    <p class="text-sm text-neutral-400">
                        First cue: {{ firstCue }}
                    </p>
                </div>
            </div>

            <form
                class="flex flex-col gap-3"
                @submit.prevent="emit('submitCue')"
            >
                <label class="text-sm font-medium" for="cue-text">
                    Your {{ cueNumber === 1 ? 'one-word' : 'second' }} Cue
                </label>
                <input
                    id="cue-text"
                    :value="cueText"
                    type="text"
                    aria-label="Your cue"
                    class="rounded-lg bg-neutral-950 px-4 py-3 outline-none focus:ring-2 focus:ring-amber-300"
                    @input="updateCue"
                />
                <button
                    type="submit"
                    class="rounded-lg bg-amber-300 px-5 py-3 font-semibold text-neutral-950 disabled:opacity-40"
                    :disabled="target === null || cueText.trim() === ''"
                >
                    Give cue and hide this view
                </button>
            </form>
        </aside>
    </section>
</template>
