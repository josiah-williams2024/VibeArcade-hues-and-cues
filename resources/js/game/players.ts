/**
 * The colours players are known by. A Marker also carries its player's initial
 * and a contrasting ring, so colour is never the only way to tell Markers
 * apart: on a Board made of colours it cannot be.
 */
export const PLAYER_COLORS = [
    '#ffffff',
    '#111111',
    '#e11d48',
    '#2563eb',
    '#16a34a',
    '#f59e0b',
    '#9333ea',
    '#06b6d4',
    '#be185d',
    '#65a30d',
] as const;

export function colorForPlayer(index: number): string {
    return PLAYER_COLORS[index % PLAYER_COLORS.length];
}

/** The letter shown on a player's Markers. */
export function initialOf(name: string): string {
    return name.trim().charAt(0).toUpperCase() || '?';
}

/**
 * Black or white, whichever can be read on top of this colour. A Marker's
 * initial has to contrast with the Marker, not with the Swatch under it.
 */
export function readableOn(hex: string): string {
    const channels = [1, 3, 5].map(
        (start) => Number.parseInt(hex.slice(start, start + 2), 16) / 255,
    );

    const luminance = channels
        .map((channel) =>
            channel <= 0.04045
                ? channel / 12.92
                : Math.pow((channel + 0.055) / 1.055, 2.4),
        )
        .reduce(
            (total, channel, index) =>
                total + channel * [0.2126, 0.7152, 0.0722][index],
            0,
        );

    return luminance > 0.4 ? '#111111' : '#ffffff';
}
