<script setup lang="ts">
import { computed } from 'vue';
import { COLUMN_COUNT, ROW_LETTERS, type Coordinate } from '@/game/board';
import { gameBoard } from '@/game/game';
import { readableOn } from '@/game/players';

export interface PlacedMarker {
    readonly coordinate: Coordinate;
    readonly initial: string;
    readonly color: string;
}

const props = defineProps<{
    markers: readonly PlacedMarker[];
    pending: Coordinate | null;
    occupied: readonly Coordinate[];
    interactive: boolean;
    scoringFrame?: readonly Coordinate[];
    outerRing?: readonly Coordinate[];
    target?: Coordinate | null;
    badges?: Readonly<Record<string, number>>;
    compact?: boolean;
}>();

const emit = defineEmits<{ select: [Coordinate]; hover: [Coordinate] }>();

const board = gameBoard();

const columnTemplate = computed(() => ({
    gridTemplateColumns: `repeat(${COLUMN_COUNT}, ${props.compact ? '1.75rem' : '2.25rem'})`,
}));

const rowLetters = ROW_LETTERS.split('');
const columnNumbers = Array.from(
    { length: COLUMN_COUNT },
    (_, index) => index + 1,
);

const markerAt = computed(() => {
    const found = new Map<Coordinate, PlacedMarker>();
    props.markers.forEach((marker) => found.set(marker.coordinate, marker));

    return found;
});

const occupiedSet = computed(() => new Set(props.occupied));
const scoringFrameSet = computed(() => new Set(props.scoringFrame ?? []));
const outerRingSet = computed(() => new Set(props.outerRing ?? []));

/** A ring that stays visible whatever colour the Swatch underneath is. */
function ringOn(coordinate: Coordinate): string {
    const swatch = board.byCoordinate.get(coordinate);

    return (swatch?.color.lightness ?? 1) > 0.6 ? '#111111' : '#ffffff';
}
</script>

<template>
    <div class="inline-block">
        <div class="flex">
            <div class="w-6"></div>
            <div
                class="grid"
                :class="compact ? 'gap-px px-px' : 'gap-1 px-1'"
                :style="columnTemplate"
            >
                <div
                    v-for="number in columnNumbers"
                    :key="number"
                    class="text-center text-[10px] font-semibold text-neutral-300"
                >
                    {{ number }}
                </div>
            </div>
        </div>

        <div class="flex">
            <div
                class="grid w-6"
                :class="compact ? 'gap-px py-px' : 'gap-1 py-1'"
            >
                <div
                    v-for="letter in rowLetters"
                    :key="letter"
                    class="flex items-center justify-center text-[10px] font-semibold text-neutral-300"
                    :class="compact ? 'h-7' : 'h-9'"
                >
                    {{ letter }}
                </div>
            </div>

            <div
                class="grid bg-black"
                :class="compact ? 'gap-px p-px' : 'gap-1 p-1'"
                :style="columnTemplate"
            >
                <button
                    v-for="swatch in board.swatches"
                    :key="swatch.coordinate"
                    type="button"
                    class="relative"
                    :class="[
                        compact ? 'h-7 w-7' : 'h-9 w-9',
                        interactive && !occupiedSet.has(swatch.coordinate)
                            ? 'cursor-pointer'
                            : 'cursor-default',
                        scoringFrameSet.has(swatch.coordinate)
                            ? 'outline outline-2 outline-black'
                            : '',
                        outerRingSet.has(swatch.coordinate)
                            ? 'outline outline-1 outline-black/40'
                            : '',
                    ]"
                    :style="{ backgroundColor: swatch.hex }"
                    :aria-label="swatch.coordinate"
                    :title="swatch.coordinate"
                    :aria-pressed="pending === swatch.coordinate"
                    @mouseenter="emit('hover', swatch.coordinate)"
                    :disabled="
                        !interactive || occupiedSet.has(swatch.coordinate)
                    "
                    @click="emit('select', swatch.coordinate)"
                >
                    <span
                        v-if="target === swatch.coordinate"
                        class="absolute inset-0 border-4"
                        :style="{ borderColor: ringOn(swatch.coordinate) }"
                    ></span>

                    <span
                        v-if="markerAt.get(swatch.coordinate)"
                        class="absolute inset-1 flex items-center justify-center rounded-full border-2 text-[10px] font-bold"
                        :style="{
                            backgroundColor: markerAt.get(swatch.coordinate)!
                                .color,
                            borderColor: ringOn(swatch.coordinate),
                            color: readableOn(
                                markerAt.get(swatch.coordinate)!.color,
                            ),
                        }"
                    >
                        {{ markerAt.get(swatch.coordinate)!.initial }}
                    </span>

                    <span
                        v-else-if="pending === swatch.coordinate"
                        class="absolute inset-1 rounded-full border-2 border-dashed"
                        :style="{ borderColor: ringOn(swatch.coordinate) }"
                    ></span>

                    <span
                        v-if="badges?.[swatch.coordinate] !== undefined"
                        class="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-black text-[9px] font-bold text-white"
                    >
                        {{ badges[swatch.coordinate] }}
                    </span>
                </button>
            </div>
        </div>
    </div>
</template>
