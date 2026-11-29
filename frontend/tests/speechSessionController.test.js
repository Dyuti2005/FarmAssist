import test from 'node:test';
import assert from 'node:assert/strict';
import { createSpeechSessionController } from '../src/services/voice/speechSessionController.js';

function createMockRecognitionFactory(instances) {
    return class MockSpeechRecognition {
        constructor() {
            this.lang = '';
            this.continuous = false;
            this.interimResults = false;
            this.maxAlternatives = 1;
            this.started = false;
            this.stopped = false;
            this.aborted = false;
            instances.push(this);
        }
        start() {
            this.started = true;
            this.onstart?.();
        }
        stop() {
            this.stopped = true;
            this.onend?.();
        }
        abort() {
            this.aborted = true;
        }
    };
}

const errTranslate = (code) => `ERR:${code}`;

test('speechSessionController configures dynamic language (en-IN, kn-IN, hi-IN), interim results, and speech lifecycle', () => {
    const instances = [];
    const MockRec = createMockRecognitionFactory(instances);
    const controller = createSpeechSessionController();

    for (const [inputLang, expectedLocale] of [['en', 'en-IN'], ['kn', 'kn-IN'], ['hi', 'hi-IN']]) {
        const statuses = [];
        const partials = [];
        let endValue = null;

        const started = controller.start({
            RecognitionCtor: MockRec,
            language: inputLang,
            translateError: errTranslate,
            onStatusChange: (s) => statuses.push(s),
            onResult: (_f, _i, combined) => partials.push(combined),
            onEnd: (final) => { endValue = final; }
        });

        assert.equal(started, true);
        const rec = instances[instances.length - 1];
        assert.equal(rec.lang, expectedLocale);
        assert.equal(rec.interimResults, true);

        // Simulate interim -> speech end -> final with duplicate emission
        rec.onresult({
            results: [
                Object.assign([{ transcript: 'ರಮೇಶ್' }], { isFinal: false })
            ]
        });
        rec.onresult({
            results: [
                Object.assign([{ transcript: 'ರಮೇಶ್ ಗೌಡ' }], { isFinal: true }),
                Object.assign([{ transcript: 'ರಮೇಶ್ ಗೌಡ' }], { isFinal: true })
            ]
        });
        rec.onspeechend();
        // Fire onend twice to verify single-completion guard
        rec.onend();
        rec.onend();

        assert.deepEqual(partials, ['ರಮೇಶ್', 'ರಮೇಶ್ ಗೌಡ']);
        assert.equal(endValue, 'ರಮೇಶ್ ಗೌಡ');
        assert.ok(statuses.includes('listening'));
        assert.ok(statuses.includes('processing'));
        assert.equal(statuses[statuses.length - 1], 'ended');
    }
});

test('speechSessionController prevents stale session leakage and cancels cleanly on abort', () => {
    const instances = [];
    const MockRec = createMockRecognitionFactory(instances);
    const controller = createSpeechSessionController();

    let firstEndCount = 0;
    let secondEndValue = null;

    controller.start({
        RecognitionCtor: MockRec,
        language: 'kn',
        translateError: errTranslate,
        onEnd: () => { firstEndCount += 1; }
    });
    const firstRec = instances[0];

    // Rapid restart should detach/abort first session so late events never fire onEnd
    controller.start({
        RecognitionCtor: MockRec,
        language: 'hi',
        translateError: errTranslate,
        onEnd: (val) => { secondEndValue = val; }
    });
    const secondRec = instances[1];

    assert.equal(firstRec.aborted, true);
    firstRec.onend?.();
    assert.equal(firstEndCount, 0);

    secondRec.onresult({
        results: [Object.assign([{ transcript: 'रमेश गौड़ा' }], { isFinal: true })]
    });
    controller.abort();
    assert.equal(secondRec.aborted, true);
    secondRec.onend?.();
    assert.equal(secondEndValue, null);
});

test('speechSessionController maps permission denied, no-microphone, network, and empty speech errors', () => {
    const instances = [];
    const MockRec = createMockRecognitionFactory(instances);
    const controller = createSpeechSessionController();

    for (const code of ['not-allowed', 'audio-capture', 'network', 'no-speech']) {
        let observedCode = null;
        controller.start({
            RecognitionCtor: MockRec,
            language: 'en',
            translateError: errTranslate,
            onError: (errCode) => { observedCode = errCode; }
        });
        const rec = instances[instances.length - 1];
        rec.onerror({ error: code });
        assert.equal(observedCode, code);
    }

    // Also test missing SpeechRecognition support
    let missingCode = null;
    const ok = controller.start({
        RecognitionCtor: null,
        language: 'en',
        translateError: errTranslate,
        onError: (errCode) => { missingCode = errCode; }
    });
    assert.equal(ok, false);
    assert.equal(missingCode, 'not-supported');
});
