<script setup lang="ts">
import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { computed, onUnmounted, ref } from 'vue';

import TheGame from '../resources/js/components/TheGame.vue';
import type { Coordinate } from '@/game/board';
import {
    FEWEST_PLAYERS,
    MOST_PLAYERS,
    advanceReveal,
    chooseTarget,
    commitMarker,
    cueGiver,
    currentGuesser,
    passGate,
    placeMarker,
    playAgain,
    startGame,
    submitCue,
    type Game,
} from '@/game/game';
import { gameForPlayer } from '@/game/room-state';

type Member = { user_id: string; name: string; position: number };
type RoomAction = {
    kind: string;
    value?: string;
    version?: number;
};
type Snapshot = { game: Game | null; members: Member[]; version: number };

const props = defineProps<{
    client: SupabaseClient<any, any, any, any, any>;
    playerId: string;
    invite: string;
}>();
const emit = defineEmits<{ local: [] }>();

const playerName = ref('');
const inviteToken = ref(props.invite);
const inviteLink = ref('');
const inviteInput = ref<HTMLInputElement>();
const copyStatus = ref('');
const busy = ref(false);
const notice = ref('');
const snapshot = ref<Snapshot>();
const actionReady = ref(false);
const joined = ref(false);
const host = ref(false);
const members = computed(() => snapshot.value?.members ?? []);
const readyToStart = computed(() => members.value.length >= FEWEST_PLAYERS);

const subscriptions: RealtimeChannel[] = [];
const listened = new Set<string>();
const stateChannels = new Map<string, RealtimeChannel>();
let roomId = '';
let game: Game | null = null;
let version = 0;
let actionChannel: RealtimeChannel | undefined;
let timer: number | undefined;
let refreshing = false;

function channel(suffix: string): RealtimeChannel {
    const connection = props.client.channel(`hues:${roomId}:${suffix}`, {
        config: { private: true, broadcast: { ack: true } },
    });
    subscriptions.push(connection);
    return connection;
}

function send(
    connection: RealtimeChannel | undefined,
    event: string,
    payload: object,
) {
    if (connection?.state === 'joined') {
        return connection.send({ type: 'broadcast', event, payload });
    }
}

function viewFor(playerId: string): Snapshot {
    return {
        game: game ? gameForPlayer(game, playerId) : null,
        members: members.value,
        version,
    };
}

function publish(): void {
    snapshot.value = viewFor(props.playerId);
    for (const member of members.value) {
        if (member.user_id !== props.playerId) {
            void send(
                stateChannels.get(member.user_id),
                'snapshot',
                viewFor(member.user_id),
            );
        }
    }
}

function applyAction(actorId: string, action: RoomAction): void {
    if (!game || action.version !== version) return;

    try {
        if (action.kind === 'open-gate' && cueGiver(game).id === actorId) {
            game = passGate(game);
        } else if (
            action.kind === 'choose-target' &&
            cueGiver(game).id === actorId &&
            typeof action.value === 'string'
        ) {
            game = chooseTarget(game, action.value);
        } else if (
            action.kind === 'give-cue' &&
            cueGiver(game).id === actorId &&
            typeof action.value === 'string' &&
            action.value.trim() &&
            action.value.length <= 80
        ) {
            game = submitCue(game, action.value.trim());
        } else if (
            action.kind === 'place-marker' &&
            currentGuesser(game)?.id === actorId &&
            typeof action.value === 'string'
        ) {
            game = placeMarker(game, action.value as Coordinate);
        } else if (
            action.kind === 'commit-marker' &&
            currentGuesser(game)?.id === actorId
        ) {
            game = commitMarker(game);
        } else if (
            action.kind === 'advance-reveal' &&
            actorId === props.playerId
        ) {
            game = advanceReveal(game);
        } else if (action.kind === 'play-again' && actorId === props.playerId) {
            const players = game.players;
            game = {
                ...playAgain(game),
                players,
                scores: Object.fromEntries(
                    players.map((player) => [player.id, 0]),
                ),
            };
        } else {
            return;
        }

        version++;
        publish();
    } catch {
        notice.value =
            'That move could not be applied. The room has been refreshed.';
        publish();
    }
}

async function refreshLobby(): Promise<void> {
    if (refreshing) return;
    refreshing = true;

    try {
        const { data, error } = await props.client.rpc('hues_room_roster', {
            target_room: roomId,
        });
        if (error) throw error;

        const roster = data as Member[];
        snapshot.value = { game, members: roster, version };

        for (const member of roster) {
            if (
                member.user_id === props.playerId ||
                listened.has(member.user_id)
            )
                continue;
            listened.add(member.user_id);
            stateChannels.set(
                member.user_id,
                channel(`state:${member.user_id}`).subscribe(),
            );
            channel(`action:${member.user_id}`)
                .on('broadcast', { event: 'action' }, ({ payload }) => {
                    applyAction(member.user_id, payload as RoomAction);
                })
                .subscribe();
        }
        publish();
        notice.value = '';
    } catch {
        notice.value = 'Could not refresh the room. Retrying…';
    } finally {
        refreshing = false;
    }
}

function connectRoom(): void {
    if (host.value) {
        void refreshLobby();
        timer = window.setInterval(() => void refreshLobby(), 2500);
        return;
    }

    channel(`state:${props.playerId}`)
        .on('broadcast', { event: 'snapshot' }, ({ payload }) => {
            const next = payload as Snapshot;
            if (next.version >= (snapshot.value?.version ?? 0)) {
                snapshot.value = next;
                notice.value = '';
            }
        })
        .subscribe();
    actionChannel = channel(`action:${props.playerId}`).subscribe((status) => {
        actionReady.value = status === 'SUBSCRIBED';
    });
}

async function enterRoom(create: boolean): Promise<void> {
    const name = playerName.value.trim();
    if (busy.value || joined.value || !name) return;
    busy.value = true;
    notice.value = '';

    try {
        const result = create
            ? await props.client.rpc('create_hues_room', { player_name: name })
            : await props.client.rpc('join_hues_room', {
                  invite_token: inviteToken.value.trim(),
                  player_name: name,
              });
        if (result.error || !result.data?.[0])
            throw result.error ?? new Error('Room unavailable');

        const room = result.data[0];
        roomId = room.room_id;
        host.value = create || room.is_host;
        joined.value = true;

        if (create) {
            const url = new URL(window.location.href);
            url.searchParams.set('room', room.invite_token);
            inviteLink.value = url.href;
        }
        connectRoom();
    } catch (error) {
        notice.value =
            error instanceof Error && error.message.includes('full')
                ? `This room is full (${MOST_PLAYERS} players).`
                : 'Could not enter that room. Check the invite and try again.';
    } finally {
        busy.value = false;
    }
}

async function copyInvite(): Promise<void> {
    try {
        await navigator.clipboard.writeText(inviteLink.value);
        copyStatus.value = 'Invite copied.';
    } catch {
        inviteInput.value?.select();
        copyStatus.value = 'Copy the selected link manually.';
    }
}

function start(): void {
    if (!host.value || !readyToStart.value || game) return;
    const roster = members.value.toSorted((a, b) => a.position - b.position);
    const started = startGame(roster.map((member) => member.name));
    const players = roster.map((member) => ({
        id: member.user_id,
        name: member.name,
    }));
    game = {
        ...started,
        players,
        scores: Object.fromEntries(players.map((player) => [player.id, 0])),
    };
    version++;
    publish();
}

function act(action: RoomAction): void {
    const command = { ...action, version: snapshot.value?.version };
    if (host.value) {
        applyAction(props.playerId, command);
    } else if (actionReady.value) {
        void send(actionChannel, 'action', command);
    }
}

onUnmounted(() => {
    window.clearInterval(timer);
    for (const subscription of subscriptions)
        void props.client.removeChannel(subscription);
});
</script>

<template>
    <main class="min-h-screen bg-neutral-950 text-neutral-100">
        <section
            v-if="!joined"
            class="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-6 p-6"
        >
            <div>
                <p
                    class="mb-2 text-sm font-semibold tracking-[0.2em] text-fuchsia-300 uppercase"
                >
                    Vibe Arcade
                </p>
                <h1 class="text-4xl font-black tracking-tight">
                    Hues &amp; Cues
                </h1>
                <p class="mt-2 text-neutral-400">
                    Create a room or join your friends with an invite.
                </p>
            </div>
            <button
                v-if="!invite"
                type="button"
                class="rounded-xl border border-white/20 bg-white/10 px-5 py-3 font-bold hover:bg-white/15"
                @click="emit('local')"
            >
                Host locally
            </button>
            <label class="grid gap-2 font-medium"
                >Your name
                <input
                    v-model="playerName"
                    maxlength="30"
                    class="rounded-xl border border-white/10 bg-white/5 px-4 py-3"
                    placeholder="What should we call you?"
                />
            </label>
            <button
                v-if="!invite"
                type="button"
                :disabled="busy || !playerName.trim()"
                class="rounded-xl bg-fuchsia-500 px-5 py-3 font-bold disabled:opacity-40"
                @click="enterRoom(true)"
            >
                Create room
            </button>
            <form
                class="grid gap-3 rounded-2xl border border-white/10 bg-white/5 p-5"
                @submit.prevent="enterRoom(false)"
            >
                <label class="grid gap-2 font-medium"
                    >Invite code
                    <input
                        v-model="inviteToken"
                        required
                        class="rounded-xl border border-white/10 bg-neutral-900 px-4 py-3"
                    />
                </label>
                <button
                    type="submit"
                    :disabled="busy || !playerName.trim()"
                    class="rounded-xl bg-cyan-500 px-5 py-3 font-bold text-neutral-950 disabled:opacity-40"
                >
                    Join room
                </button>
            </form>
            <p v-if="notice" role="status" class="text-amber-300">
                {{ notice }}
            </p>
        </section>

        <template v-else>
            <section
                v-if="!snapshot?.game"
                class="mx-auto flex min-h-screen max-w-3xl flex-col justify-center gap-6 p-6"
            >
                <div class="flex items-end justify-between gap-4">
                    <div>
                        <p class="text-sm font-semibold text-fuchsia-300">
                            GAME LOBBY
                        </p>
                        <h1 class="text-3xl font-black">Waiting for players</h1>
                    </div>
                    <p class="rounded-full bg-white/10 px-3 py-1 text-sm">
                        {{ members.length }} / {{ MOST_PLAYERS }}
                    </p>
                </div>
                <div v-if="inviteLink" class="flex gap-2">
                    <input
                        ref="inviteInput"
                        :value="inviteLink"
                        readonly
                        class="min-w-0 flex-1 rounded-xl border border-white/10 bg-white/5 px-4 py-3"
                        @click="copyInvite"
                    />
                    <button
                        type="button"
                        class="rounded-xl bg-white px-4 font-bold text-neutral-950"
                        @click="copyInvite"
                    >
                        Copy invite
                    </button>
                </div>
                <p
                    v-if="copyStatus"
                    role="status"
                    class="text-sm text-neutral-400"
                >
                    {{ copyStatus }}
                </p>
                <ol class="grid gap-3 sm:grid-cols-2">
                    <li
                        v-for="member in members"
                        :key="member.user_id"
                        class="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-4"
                    >
                        <span
                            class="grid size-10 place-items-center rounded-full bg-gradient-to-br from-fuchsia-500 to-cyan-400 font-black"
                            >{{ member.name.slice(0, 1).toUpperCase() }}</span
                        >
                        <div>
                            <strong>{{ member.name }}</strong>
                            <p class="text-xs text-neutral-500">
                                Seat {{ member.position + 1
                                }}<span v-if="member.position === 0">
                                    · Host</span
                                >
                            </p>
                        </div>
                    </li>
                </ol>
                <p v-if="!readyToStart" class="text-neutral-400">
                    Invite at least {{ FEWEST_PLAYERS - members.length }} more
                    player{{
                        FEWEST_PLAYERS - members.length === 1 ? '' : 's'
                    }}.
                </p>
                <button
                    v-if="host"
                    type="button"
                    :disabled="!readyToStart"
                    class="rounded-xl bg-fuchsia-500 px-5 py-3 font-bold disabled:opacity-40"
                    @click="start"
                >
                    Start game
                </button>
                <p v-else class="text-center text-neutral-400">
                    The host will start the game.
                </p>
                <p v-if="notice" role="status" class="text-amber-300">
                    {{ notice }}
                </p>
            </section>

            <TheGame
                v-else
                :room="{ game: snapshot.game, playerId, host }"
                @action="act"
            />
        </template>
    </main>
</template>
