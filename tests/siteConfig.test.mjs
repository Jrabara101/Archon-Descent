import test from 'node:test';
import assert from 'node:assert/strict';
import {
    FAIR_PLAY_PITCH,
    SITE_CONFIG,
    normalizeHttpUrl,
    getEffectiveSiteConfig,
    getSupportLinks,
    hasSupportLinks,
    getCommunityLinks,
} from '../src/game/siteConfig.js';

test('FAIR_PLAY_PITCH and default SITE_CONFIG match spec verbatim', () => {
    assert.equal(FAIR_PLAY_PITCH, 'Free. Fair. No energy. No ads. Works offline.');
    assert.equal(SITE_CONFIG.playUrl, 'https://jrabara101.github.io/Archon-Descent/');
    assert.equal(SITE_CONFIG.apkUrl, 'https://github.com/Jrabara101/Archon-Descent/releases/latest/download/archons-descent.apk');
    assert.equal(SITE_CONFIG.repoUrl, 'https://github.com/Jrabara101/Archon-Descent');
    assert.equal(hasSupportLinks(SITE_CONFIG), false);
    assert.deepEqual(getCommunityLinks(SITE_CONFIG), []);
    assert.equal(SITE_CONFIG.goatcounterSite, '');
});

test('normalizeHttpUrl accepts http/https URLs and rejects unsafe or malformed strings', () => {
    assert.equal(normalizeHttpUrl('  https://ko-fi.com/archon  '), 'https://ko-fi.com/archon');
    assert.equal(normalizeHttpUrl('http://example.com/game'), 'http://example.com/game');
    for (const bad of ['', '   ', null, undefined, 'ko-fi.com/archon', 'javascript:alert(1)', 'JAVASCRIPT:alert(1)', 'data:text/html,hi', 'ftp://example.com', '/relative/path']) {
        assert.equal(normalizeHttpUrl(bad), '', `expected reject for ${JSON.stringify(bad)}`);
    }
});

test('getSupportLinks and getCommunityLinks filter out blank or invalid URLs', () => {
    const cfg = {
        ...SITE_CONFIG,
        support: {
            kofi: 'https://ko-fi.com/archon',
            itch: 'javascript:alert(1)',
            githubSponsors: 'https://github.com/sponsors/Jrabara101',
        },
        community: {
            discord: 'https://discord.gg/archon',
        },
    };
    const links = getSupportLinks(cfg);
    assert.equal(hasSupportLinks(cfg), true);
    assert.deepEqual(links.map(l => l.id), ['kofi', 'githubSponsors']);
    assert.equal(links[0].label, 'Ko-fi');
    assert.equal(links[0].url, 'https://ko-fi.com/archon');
    assert.equal(links[1].label, 'GitHub Sponsors');
    assert.deepEqual(getCommunityLinks(cfg), [{ id: 'discord', label: 'Discord', url: 'https://discord.gg/archon' }]);
});

test('getEffectiveSiteConfig ignores window override outside DEV mode', () => {
    const prevWin = globalThis.window;
    globalThis.window = {
        __SITE_CONFIG_OVERRIDE__: { support: { kofi: 'https://ko-fi.com/injected' } },
    };
    try {
        // In Node (import.meta.env is undefined / not DEV), override must be ignored
        const eff = getEffectiveSiteConfig(SITE_CONFIG);
        assert.equal(hasSupportLinks(eff), false);
    } finally {
        if (prevWin === undefined) delete globalThis.window;
        else globalThis.window = prevWin;
    }
});
