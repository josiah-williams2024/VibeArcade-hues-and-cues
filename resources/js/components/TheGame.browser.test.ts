import { beforeEach, expect, it } from 'vite-plus/test';
import { userEvent } from 'vitest/browser';
import { page } from 'vitest/browser';
import { createApp } from 'vue';
import TheGame from './TheGame.vue';

function mountGame(): void {
    const root = document.createElement('div');
    document.body.append(root);
    createApp(TheGame).mount(root);
}

beforeEach(() => {
    document.body.innerHTML = '';
    localStorage.clear();
});

it('will not start a game until three people are playing', async () => {
    mountGame();

    await expect
        .element(page.getByRole('button', { name: 'Start game' }))
        .toBeDisabled();
});

async function setUpPlayers(...players: string[]): Promise<void> {
    mountGame();

    for (const [index, name] of players.entries()) {
        await userEvent.fill(
            page.getByRole('textbox', { name: `Player ${index + 1}` }),
            name,
        );
    }

    await page.getByRole('button', { name: 'Start game' }).click();
}

it('opens the first Round behind a gate naming the Cue Giver', async () => {
    await setUpPlayers('Ann', 'Bob', 'Cal');

    await expect.element(page.getByText('Pass to Ann')).toBeVisible();
    await expect
        .element(page.getByText('Everybody else, look away'))
        .toBeVisible();
});

it('keeps the Swatches hidden until the Cue Giver passes the gate', async () => {
    await setUpPlayers('Ann', 'Bob', 'Cal');

    expect(
        page.getByRole('button', { name: /^Choose / }).elements(),
    ).toHaveLength(0);

    await page.getByRole('button', { name: "I'm Ann" }).click();

    expect(
        page.getByRole('button', { name: /^Choose / }).elements(),
    ).toHaveLength(4);
});

it('shows the Board while the Cue Giver prepares a Cue', async () => {
    await setUpPlayers('Ann', 'Bob', 'Cal');
    await page.getByRole('button', { name: "I'm Ann" }).click();

    await expect.element(page.getByText('Ann’s private view')).toBeVisible();
    expect(
        page.getByRole('button', { name: /^[A-P]\d+$/ }).elements(),
    ).toHaveLength(480);
});

async function giveCue(cue: string): Promise<string> {
    await page.getByRole('button', { name: /^I'm / }).click();

    const choices = page.getByRole('button', { name: /^Choose / }).elements();
    let target = '';

    if (choices.length > 0) {
        target = choices[0].getAttribute('aria-label')!.replace('Choose ', '');
        await page
            .getByRole('button', { name: `Choose ${target}`, exact: true })
            .click();
    }

    await userEvent.fill(page.getByRole('textbox', { name: 'Your cue' }), cue);
    await page.getByRole('button', { name: 'Give cue' }).click();

    return target;
}

/**
 * Coordinates far enough from the Target to be worth nothing, so that a Round
 * scores exactly what the test intends and never by accident.
 */
function spotsBesides(target: string, howMany: number): string[] {
    const rows = 'ABCDEFGHIJKLMNOP';
    const [, letter, column] = /^([A-P])(\d+)$/.exec(target)!;
    const targetRow = rows.indexOf(letter);
    const targetColumn = Number(column) - 1;
    const spots: string[] = [];

    for (let row = 0; row < rows.length; row += 1) {
        for (let index = 0; index < 30; index += 1) {
            const stepsAway = Math.max(
                Math.abs(row - targetRow),
                Math.abs(index - targetColumn),
            );

            if (stepsAway >= 3 && spots.length < howMany) {
                spots.push(`${rows[row]}${index + 1}`);
            }
        }
    }

    return spots;
}

it('shows the Board and the Cue, and asks the first Guesser to place', async () => {
    await setUpPlayers('Ann', 'Bob', 'Cal');
    await giveCue('frog');

    await expect
        .element(page.getByRole('list', { name: 'Cues this round' }))
        .toHaveTextContent('frog');
    await expect.element(page.getByText('Bob to place')).toBeVisible();
    expect(
        page.getByRole('button', { name: /^[A-P]\d+$/ }).elements(),
    ).toHaveLength(480);
});

it('lets a Guesser move a Marker before committing it', async () => {
    await setUpPlayers('Ann', 'Bob', 'Cal');
    await giveCue('frog');

    const atD10 = page.getByRole('button', { name: 'D10', exact: true });
    const atE11 = page.getByRole('button', { name: 'E11', exact: true });

    await atD10.click();
    await expect.element(atD10).toHaveAttribute('aria-pressed', 'true');

    await atE11.click();
    await expect.element(atD10).toHaveAttribute('aria-pressed', 'false');
    await expect.element(atE11).toHaveAttribute('aria-pressed', 'true');
});

it('passes play to the next Guesser when a Marker is committed', async () => {
    await setUpPlayers('Ann', 'Bob', 'Cal');
    await giveCue('frog');

    await page.getByRole('button', { name: 'D10', exact: true }).click();
    await page.getByRole('button', { name: 'Done' }).click();

    await expect.element(page.getByText('Cal to place')).toBeVisible();
});

async function placeAt(coordinate: string): Promise<void> {
    await page.getByRole('button', { name: coordinate, exact: true }).click();
    await page.getByRole('button', { name: 'Done' }).click();
}

it('sends the Cue Giver back behind the gate for the second Cue', async () => {
    await setUpPlayers('Ann', 'Bob', 'Cal');
    await giveCue('frog');
    await placeAt('D10');
    await placeAt('D11');

    await expect.element(page.getByText('Pass to Ann')).toBeVisible();
});

it('reminds the Cue Giver of the Target without letting them change it', async () => {
    await setUpPlayers('Ann', 'Bob', 'Cal');
    await giveCue('frog');
    await placeAt('D10');
    await placeAt('D11');
    await page.getByRole('button', { name: "I'm Ann" }).click();

    expect(
        page.getByRole('button', { name: /^Choose / }).elements(),
    ).toHaveLength(0);
    await expect.element(page.getByText('Your swatch')).toBeVisible();
});

it('places in the opposite order after the second Cue', async () => {
    await setUpPlayers('Ann', 'Bob', 'Cal');
    await giveCue('frog');
    await placeAt('D10');
    await placeAt('D11');
    await giveCue('green thing');

    await expect.element(page.getByText('Cal to place')).toBeVisible();
});

it('reveals the Target, then the Scoring Frame, then the points', async () => {
    await setUpPlayers('Ann', 'Bob', 'Cal');
    const target = await giveCue('frog');
    const [first, second, third] = spotsBesides(target, 3);

    await placeAt(target);
    await placeAt(first);
    await giveCue('green thing');
    await placeAt(second);
    await placeAt(third);

    await expect
        .element(page.getByText(`The target was ${target}`))
        .toBeVisible();

    await page.getByRole('button', { name: 'Next' }).click();
    await expect.element(page.getByText('Scoring frame')).toBeVisible();

    await page.getByRole('button', { name: 'Next' }).click();
    await expect.element(page.getByText('Bob scored 3')).toBeVisible();
    await expect.element(page.getByText('Ann scored 1')).toBeVisible();
});

it('shows the scoreboard and the Round counter while people place', async () => {
    await setUpPlayers('Ann', 'Bob', 'Cal');
    await giveCue('frog');

    await expect.element(page.getByText('Round 1 of 6')).toBeVisible();
    await expect
        .element(page.getByRole('list', { name: 'Scoreboard' }))
        .toBeVisible();
});

it('keeps a history of every Cue used', async () => {
    await setUpPlayers('Ann', 'Bob', 'Cal');
    await giveCue('frog');
    await placeAt('D10');
    await placeAt('D11');
    await giveCue('green thing');

    await page.getByText('Cues used').click();

    const history = page.getByRole('list', { name: 'Cues used' });
    await expect.element(history).toHaveTextContent('frog');
    await expect.element(history).toHaveTextContent('green thing');
});

it('puts the players back where they were after a reload', async () => {
    await setUpPlayers('Ann', 'Bob', 'Cal');
    await giveCue('frog');
    await placeAt('D10');

    document.body.innerHTML = '';
    mountGame();

    await expect.element(page.getByText('Cal to place')).toBeVisible();
});

it('forgets a game that was abandoned', async () => {
    await setUpPlayers('Ann', 'Bob', 'Cal');
    await giveCue('frog');
    await page.getByRole('button', { name: 'Abandon game' }).click();

    document.body.innerHTML = '';
    mountGame();

    await expect
        .element(page.getByRole('button', { name: 'Start game' }))
        .toBeVisible();
});

let cueCount = 0;

/** Play one whole Round, optionally letting the first Guesser find the Target. */
async function playRound(findTheTarget = false): Promise<void> {
    const target = await giveCue(`cue ${(cueCount += 1)}`);
    const spots = spotsBesides(target, 4);

    await placeAt(findTheTarget ? target : spots[0]);
    await placeAt(spots[1]);

    await giveCue(`cue ${(cueCount += 1)}`);
    await placeAt(spots[2]);
    await placeAt(spots[3]);

    for (let step = 0; step < 3; step += 1) {
        await page.getByRole('button', { name: 'Next' }).click();
    }
}

it('names a winner once everybody has been Cue Giver twice', async () => {
    await setUpPlayers('Ann', 'Bob', 'Cal');

    await playRound(true);
    for (let round = 0; round < 5; round += 1) {
        await playRound();
    }

    await expect.element(page.getByText('Bob wins')).toBeVisible();
}, 60_000);

it('starts again with the same players and no Scores', async () => {
    await setUpPlayers('Ann', 'Bob', 'Cal');

    await playRound(true);
    for (let round = 0; round < 5; round += 1) {
        await playRound();
    }

    await page.getByRole('button', { name: 'Play again' }).click();
    await expect.element(page.getByText('Pass to Ann')).toBeVisible();

    await giveCue('a fresh cue');
    await expect
        .element(page.getByRole('list', { name: 'Scoreboard' }))
        .toHaveTextContent('Bob 0');
}, 60_000);

it('keeps a Marker initial legible against the Marker colour', async () => {
    await setUpPlayers('Ann', 'Bob', 'Cal');
    await giveCue('frog');
    await placeAt('D10');

    const swatch = page
        .getByRole('button', { name: 'D10', exact: true })
        .element();
    const marker = swatch.querySelector('span')!;
    const look = getComputedStyle(marker);

    expect(marker.textContent?.trim()).toBe('B');
    expect(look.color).not.toBe(look.backgroundColor);
});

it('refuses a Swatch that already holds a Marker', async () => {
    await setUpPlayers('Ann', 'Bob', 'Cal');
    await giveCue('frog');
    await placeAt('D10');

    await expect
        .element(page.getByRole('button', { name: 'D10', exact: true }))
        .toBeDisabled();
});

it('lets people abandon a game before anybody has placed', async () => {
    await setUpPlayers('Ann', 'Bob', 'Cal');

    await page.getByRole('button', { name: 'Abandon game' }).click();

    await expect
        .element(page.getByRole('button', { name: 'Start game' }))
        .toBeVisible();
});

it('shows how many Rounds a game of this size will take', async () => {
    mountGame();

    for (const [index, name] of ['Ann', 'Bob', 'Cal'].entries()) {
        await userEvent.fill(
            page.getByRole('textbox', { name: `Player ${index + 1}` }),
            name,
        );
    }

    await expect.element(page.getByText('3 playing · 6 rounds')).toBeVisible();
});

it('plays another round robin when the lead is tied', async () => {
    await setUpPlayers('Ann', 'Bob', 'Cal');

    // Nobody scores, so all three finish level and the game goes round again.
    for (let round = 0; round < 6; round += 1) {
        await playRound();
    }

    await expect.element(page.getByText('Round 7 of 9')).toBeVisible();
}, 60_000);
