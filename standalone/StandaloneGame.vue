<script setup lang="ts">
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { onMounted, ref, shallowRef } from 'vue';

import TheGame from '../resources/js/components/TheGame.vue';
import OnlineRoom from './OnlineRoom.vue';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const configured = Boolean(url && key?.startsWith('sb_publishable_'));
const status = ref<'connecting' | 'connected' | 'error'>('connecting');
const roomClient = shallowRef<SupabaseClient<any, any, any, any, any>>();
const playerId = ref('');
const local = ref(false);
const invite = new URLSearchParams(window.location.search).get('room') ?? '';

async function connectGuest(): Promise<void> {
    if (!configured) return;
    status.value = 'connecting';

    try {
        const client = createClient(url, key);
        const existing = await client.auth.getSession();
        if (existing.error) throw existing.error;
        const session =
            existing.data.session ??
            (await client.auth.signInAnonymously()).data.session;
        if (!session) throw new Error('Guest session unavailable');
        await client.realtime.setAuth();
        playerId.value = session.user.id;
        roomClient.value = client;
        status.value = 'connected';
    } catch {
        status.value = 'error';
    }
}

onMounted(() => void connectGuest());
</script>

<template>
    <TheGame v-if="local" />
    <OnlineRoom
        v-else-if="roomClient"
        :client="roomClient"
        :player-id="playerId"
        :invite="invite"
        @local="local = true"
    />
    <section
        v-else-if="configured"
        class="grid min-h-screen place-items-center bg-neutral-950 p-6 text-center text-white"
    >
        <div>
            <p v-if="status === 'connecting'" class="text-neutral-400">
                Connecting to the game room…
            </p>
            <template v-else>
                <h1 class="text-2xl font-bold">Could not connect</h1>
                <p class="mt-2 text-neutral-400">
                    Check your connection and try again.
                </p>
                <button
                    type="button"
                    class="mt-5 rounded-lg bg-fuchsia-500 px-4 py-2 font-bold"
                    @click="connectGuest"
                >
                    Try again
                </button>
            </template>
        </div>
    </section>
    <TheGame v-else />
</template>
