import test from 'node:test';
import assert from 'node:assert/strict';
import {
    depthBucket,
    isLocalHost,
    isValidGoatCounterSite,
    shouldSendAnalytics,
    buildGoatCounterUrl,
    sendAnalyticsPing,
    trackPageView,
    trackRunStart,
    trackRunEnd,
    trackDepthReached,
} from '../src/game/analytics.js';

test('depthBucket groups dungeon floors and endless waves into 5-step brackets', () => {
    assert.equal(depthBucket(0, 'normal'), 'B01-05');
    assert.equal(depthBucket(1, 'normal'), 'B01-05');
    assert.equal(depthBucket(5, 'normal'), 'B01-05');
    assert.equal(depthBucket(6, 'normal'), 'B06-10');
    assert.equal(depthBucket(14, 'daily'), 'B11-15');
    assert.equal(depthBucket(20, 'normal'), 'B16-20');
    assert.equal(depthBucket(25, 'normal'), 'B21+');
    assert.equal(depthBucket(7, 'endless'), 'W06-10');
    assert.equal(depthBucket(22, 'endless'), 'W21+');
});

test('isLocalHost and isValidGoatCounterSite enforce strict host and slug rules', () => {
    for (const h of ['', 'localhost', '127.0.0.1', '::1', '[::1]', 'dev.local']) {
        assert.equal(isLocalHost(h), true, `expected local for ${h}`);
    }
    assert.equal(isLocalHost('jrabara101.github.io'), false);

    assert.equal(isValidGoatCounterSite('archons-descent'), true);
    assert.equal(isValidGoatCounterSite('Archon123'), true);
    for (const bad of ['', '   ', '../evil', 'foo/bar', 'https://a.goatcounter.com', '-bad', 'a.b']) {
        assert.equal(isValidGoatCounterSite(bad), false, `expected invalid slug for ${bad}`);
    }
});

test('shouldSendAnalytics requires valid site, opt-in, public http(s) host, online, and non-native', () => {
    const base = {
        site: 'archons-descent',
        enabled: true,
        hostname: 'jrabara101.github.io',
        protocol: 'https:',
        online: true,
        isNative: false,
    };
    assert.equal(shouldSendAnalytics(base), true);
    assert.equal(shouldSendAnalytics({ ...base, site: '' }), false);
    assert.equal(shouldSendAnalytics({ ...base, site: '../evil' }), false);
    assert.equal(shouldSendAnalytics({ ...base, enabled: false }), false);
    assert.equal(shouldSendAnalytics({ ...base, hostname: 'localhost' }), false);
    assert.equal(shouldSendAnalytics({ ...base, hostname: '127.0.0.1' }), false);
    assert.equal(shouldSendAnalytics({ ...base, hostname: '::1' }), false);
    assert.equal(shouldSendAnalytics({ ...base, hostname: '' }), false);
    assert.equal(shouldSendAnalytics({ ...base, protocol: 'file:' }), false);
    assert.equal(shouldSendAnalytics({ ...base, online: false }), false);
    assert.equal(shouldSendAnalytics({ ...base, isNative: true }), false);
});

test('buildGoatCounterUrl formats page views and custom events cleanly', () => {
    assert.equal(
        buildGoatCounterUrl('archons-descent', { path: '/title', title: 'title', isEvent: false }),
        'https://archons-descent.goatcounter.com/count?p=%2Ftitle&t=title'
    );
    assert.equal(
        buildGoatCounterUrl('archons-descent', { path: 'event/run-start/normal/warrior', title: 'Run start: normal (warrior)', isEvent: true }),
        'https://archons-descent.goatcounter.com/count?p=event%2Frun-start%2Fnormal%2Fwarrior&t=Run%20start%3A%20normal%20(warrior)&e=true'
    );
});

test('sendAnalyticsPing uses zero-cookie no-cors fetch, swallows rejections, and stays silent when blocked', async () => {
    const calls = [];
    const okFetch = async (url, init) => { calls.push({ url, init }); };
    const env = { hostname: 'jrabara101.github.io', protocol: 'https:', online: true, isNative: false };
    const cfg = { goatcounterSite: 'archons-descent' };

    const sent = sendAnalyticsPing(
        { path: '/title', title: 'title', isEvent: false },
        { settings: { analytics: true }, cfg, env, fetchImpl: okFetch }
    );
    assert.equal(sent, true);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://archons-descent.goatcounter.com/count?p=%2Ftitle&t=title');
    assert.deepEqual(calls[0].init, { method: 'GET', mode: 'no-cors', keepalive: true, credentials: 'omit' });

    // Opted out -> 0 calls
    assert.equal(
        sendAnalyticsPing({ path: '/title', title: 'title', isEvent: false }, { settings: { analytics: false }, cfg, env, fetchImpl: okFetch }),
        false
    );
    assert.equal(calls.length, 1);

    // Localhost -> 0 calls
    assert.equal(
        sendAnalyticsPing({ path: '/title', title: 'title', isEvent: false }, { settings: { analytics: true }, cfg, env: { ...env, hostname: 'localhost' }, fetchImpl: okFetch }),
        false
    );
    assert.equal(calls.length, 1);

    // Rejected fetch never throws unhandled rejection
    const failFetch = () => Promise.reject(new Error('offline'));
    assert.equal(
        sendAnalyticsPing({ path: '/hub', title: 'hub', isEvent: false }, { settings: { analytics: true }, cfg, env, fetchImpl: failFetch }),
        true
    );
    await new Promise(r => setTimeout(r, 10));
});

test('trackPageView, trackRunStart, trackRunEnd, and trackDepthReached emit expected GoatCounter paths', () => {
    const urls = [];
    const opts = {
        cfg: { goatcounterSite: 'archons-descent' },
        env: { hostname: 'jrabara101.github.io', protocol: 'https:', online: true, isNative: false },
        fetchImpl: async url => { urls.push(url); },
    };
    const settings = { analytics: true };

    trackPageView('hub', settings, opts);
    trackRunStart({ mode: 'daily', classType: 'mage' }, settings, opts);
    trackRunEnd({ mode: 'daily', classType: 'mage', outcome: 'death' }, settings, opts);
    trackDepthReached({ mode: 'daily', depth: 14 }, settings, opts);

    assert.deepEqual(urls, [
        'https://archons-descent.goatcounter.com/count?p=%2Fhub&t=hub',
        'https://archons-descent.goatcounter.com/count?p=event%2Frun-start%2Fdaily%2Fmage&t=Run%20start%3A%20daily%20(mage)&e=true',
        'https://archons-descent.goatcounter.com/count?p=event%2Frun-end%2Fdaily%2Fmage%2Fdeath&t=Run%20end%3A%20daily%20(mage%2C%20death)&e=true',
        'https://archons-descent.goatcounter.com/count?p=event%2Fdepth%2Fdaily%2FB11-15&t=Depth%3A%20daily%20B11-15&e=true',
    ]);
});
