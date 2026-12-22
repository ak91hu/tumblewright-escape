"""The music of the game: seven pieces, each written out from its first bar to a real ending. One tune of five notes (a step
up a fifth, then down the scale) runs through all of them: in minor in the title, broken into figures where somebody
thinks, clenched in the flood, and in major once the player is outside.

Melodies and harmony are written by hand. The computer plays them: it leads the inner voices the shortest way from chord
to chord, bows the strings in one stroke across a phrase, and gives time and weight to the notes as a player would."""
import re
from itertools import product

import numpy as np
from scipy.signal import fftconvolve

from synth import SR, band, n_of, time_of

STEPS = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
QUALITIES = {
    '': (0, 4, 7), 'm': (0, 3, 7), 'maj7': (4, 11, 7, 0), 'm7': (3, 10, 7, 0), '7': (4, 10, 7, 0), 'maj9': (4, 11, 2, 7), 'm9': (3, 10, 2, 7), 'add9': (4, 2, 7, 0),
    '6': (4, 9, 7, 0), 'm6': (3, 9, 7, 0), 'sus': (5, 7, 0), '7sus': (5, 10, 7, 0), '9sus': (5, 10, 2, 7), 'm7b5': (3, 6, 10, 0), 'madd9': (3, 2, 7, 0),
}
# What a tune may rest on besides the notes of the chord, in semitones over its root.
TENSIONS = {'major': {2, 9, 6, 11}, 'minor': {2, 5, 9, 10}, 'sus': {2, 9, 4}}


def pitch(name):
    """Number of a note such as 'Eb4'; 69 is the A of the orchestra."""
    return STEPS[name[0]] + name.count('#') - name[1:].count('b') + 12 * (int(name[-1]) + 1)


def hertz(m):
    return 440 * 2 ** ((m - 69) / 12)


def chord(symbol):
    """Root, bass and the notes of a chord, the telling ones first."""
    name, _, under = symbol.partition('/')
    root, quality = re.fullmatch(r'([A-G][#b]?)(.*)', name).groups()
    r = pitch(root + '0') % 12
    return r, pitch(under + '0') % 12 if under else r, [(r + s) % 12 for s in QUALITIES[quality]], quality


def voicing(notes, before, low, high):
    """Four voices that move as little as they can and leave room between them."""
    # A plain triad doubles whichever of its notes lies best.
    choices = [notes[:4]] if len(notes) > 3 else [notes + [n] for n in notes]
    best, cost = None, 1e9
    for v in [v for four in choices for v in product(*[[m for m in range(low, high + 1) if m % 12 == p] for p in four])]:
        v = sorted(v)
        gaps = [b - a for a, b in zip(v, v[1:])]
        if min(gaps) < 1 or max(gaps) > 12:
            continue
        c = sum(abs(a - b) ** 1.3 for a, b in zip(v, before)) if before else abs(sum(v) / 4 - (low + high) / 2) * 4
        c += sum({1: 7, 2: 1.5}.get(g, 0) for g in gaps) + (2 if gaps[0] < 4 and v[0] < 52 else 0)
        if c < cost:
            best, cost = v, c
    return best


# ---------------------------------------------------------------- instruments
def wave(partials):
    """One turn of an oscillator with these partials."""
    t = np.arange(4096) / 4096
    x = sum(g * np.sin(2 * np.pi * h * t + h * h * .7) for h, g in partials)
    return np.append(x, x[0]) / np.sqrt(np.mean(x ** 2))


STRING = wave([(h, h ** -1.9) for h in range(1, 9)]), wave([(h, h ** -1.15) for h in range(1, 15)])
REED = wave([(1, 1), (2, .05), (3, .34), (4, .04), (5, .13), (7, .05)]), wave([(1, 1), (2, .1), (3, .6), (4, .1), (5, .36), (6, .08), (7, .2), (9, .1)])
HORN = wave([(1, 1), (2, .5), (3, .2), (4, .07)]), wave([(1, 1), (2, .85), (3, .6), (4, .36), (5, .2), (6, .1)])


def struck(rng, f, seconds, loud, partials, damp=.12, knock=0.0, noise=(300, 2400)):
    """Something that is hit once and rings: `partials` are [ratio, decay, gain]. The damper falls after `seconds`."""
    total = min(seconds + damp * 5, max(p[1] for p in partials) * 5)
    t, out = time_of(total), np.zeros(n_of(total))
    for ratio, tau, gain in partials:
        if f * ratio < 9000:
            out += gain * np.exp(-t / tau) * np.sin(2 * np.pi * f * ratio * t + rng.uniform(0, 6.28))
    out *= np.minimum(1, t / .003) * np.exp(-np.maximum(0, t - seconds) / damp)
    if knock:
        m = min(len(out), n_of(.05))
        out[:m] += band(rng.standard_normal(n_of(.05)), *noise)[:m] * np.exp(-np.arange(m) / SR / .009) * knock
    return out * loud


def piano(rng, f, seconds, loud):
    """Felt between hammer and strings; each note has two strings that beat against each other, and a second, slower decay."""
    tau, stiff, parts = 2.3 * (262 / f) ** .55, 2.6e-4 * (f / 262) ** 1.2, []
    for h in range(1, 13):
        g, r = h ** -(2.5 - 1.0 * loud) * (.55 if h == 7 else 1), h * np.sqrt(1 + stiff * h * h)
        parts += [[r, tau * .38 / h ** .55, g * .7], [r * (1 + rng.uniform(1.5e-4, 5e-4)), tau * 1.5 / h ** .7, g * .3]]
    return struck(rng, f, seconds, loud, parts, .16, .1 + .12 * loud, (180, 1500))


def harp(rng, f, seconds, loud):
    tau = 1.5 * (262 / f) ** .5
    return struck(rng, f, max(seconds, 1.6), loud, [[h, tau / h ** .9, h ** -(2.1 - .5 * loud) * abs(np.sin(h * 1.1)) * 1.3] for h in range(1, 10)], .3, .06)


def marimba(rng, f, seconds, loud):
    return struck(rng, f, 1.2, loud, [[1, .42 * (262 / f) ** .7, 1], [3.93, .07, .2 * loud + .05], [9.2, .02, .07]], .2, .1, (250, 1300))


def vibraphone(rng, f, seconds, loud):
    x = struck(rng, f, seconds + .6, loud, [[1, 2.2, 1], [3.98, .8, .16 * loud + .03], [10.5, .1, .04]], .35, .03)
    return x * (1 - .16 * (1 + np.sin(2 * np.pi * 4.3 * time_of(len(x) / SR)[:len(x)] + rng.uniform(0, 6))) / 2)


def celesta(rng, f, seconds, loud):
    return struck(rng, f, 2.5, loud, [[1, .9, 1], [2.0, .5, .12], [4.02, .3, .2], [6.9, .07, .06]], .4, .04, (1500, 5000))


def plucked(rng, f, seconds, loud):
    """Pizzicato of the low strings."""
    tau = .36 * (110 / f) ** .4
    return struck(rng, f, 1.1, loud, [[h, tau / h ** .8, h ** -1.7] for h in range(1, 9)], .1, .12, (120, 900))


def bowed(rng, notes, total, waves=STRING, players=1, vibrato=.0045, glide=.05, attack=.12, release=.3, air=.0):
    """Plays (start, length, note, loudness) in one stroke: the pitch slides, the bow never leaves the string within a phrase."""
    first, last = notes[0][0], max(a + d for a, d, _, _ in notes)
    span = min(total, last + release * 4) - first
    n, out, t = n_of(span), np.zeros(n_of(span)), time_of(span)
    dark, bright, grid = *waves, np.arange(4097)
    for _ in range(players):
        lag, own = rng.uniform(-.025, .025) if players > 1 else 0, rng.normal(0, .0022) if players > 1 else 0
        curve, weight, onset = np.zeros(n), np.zeros(n), np.zeros(n)
        for k, (a, d, m, g) in enumerate(notes):
            i, j = max(0, n_of(a - first + lag)), min(n, n_of(a - first + d + lag))
            tied = k + 1 < len(notes) and notes[k + 1][0] - (a + d) < .06
            curve[i:] = m
            # Every note swells a little towards its middle; a tied one hands its sound to the next.
            u = np.linspace(0, 1, max(1, j - i))
            weight[i:j] = g * (.8 + .2 * np.sin(np.pi * u ** .8)) * (1 if tied else np.minimum(1, (1 - u) * d / min(d * .4, .25) + .12))
            onset[i:j] = np.arange(j - i) / SR
        width = max(1, n_of(glide))
        curve = np.convolve(np.pad(curve, width, 'edge'), np.hanning(2 * width + 1) / np.hanning(2 * width + 1).sum(), 'valid')[:n]
        weight = smooth(weight, attack, release)
        shake = np.sin(2 * np.pi * np.cumsum(5.1 + .5 * np.sin(2 * np.pi * .23 * t + rng.uniform(0, 6))) / SR + rng.uniform(0, 6))
        f = hertz(curve) * (1 + own + vibrato * np.minimum(1, onset / .7) * shake)
        phase = (np.cumsum(f) / SR + rng.random()) % 1 * 4096
        b = np.clip(weight, 0, 1) ** 1.2
        out += (np.interp(phase, grid, dark) * (1 - b) + np.interp(phase, grid, bright) * b) * weight
        if air:
            out += band(rng.standard_normal(n), 900, 5200) * weight * air
    return first, out / players ** .62


def smooth(x, up, down):
    """Follows a curve with one speed on the way up and another on the way down, at a hundredth of the sample rate."""
    k = SR // 1000
    y, level = np.zeros(len(x[::k])), 0.0
    a, b = 1 - np.exp(-1 / (1000 * up / 2.2)), 1 - np.exp(-1 / (1000 * down / 2.2))
    for i, v in enumerate(x[::k]):
        level += (v - level) * (a if v > level else b)
        y[i] = level
    return np.interp(np.arange(len(x)), np.arange(len(y)) * k, y)


# ---------------------------------------------------------------- the player
class Score:
    """Takes down the parts bar by bar. `sections` are lists of chords, one per bar; `slow` stretches single bars."""

    def __init__(self, seed, bpm, beats, sections, slow=None, tail=5.5):
        self.rng, self.beats = np.random.default_rng(seed), beats
        self.starts, self.chords = {}, []
        for name, chords in sections:
            self.starts[name] = len(self.chords)
            self.chords += chords.split()
        bars, slow, clock = len(self.chords), {k % len(self.chords): v for k, v in (slow or {}).items()}, [0.6]
        for bar in range(bars):
            u = (bar % 8 + .5) / 8
            # A phrase leans forward in its middle and takes its time at both ends.
            pace = 60 / bpm * (1 + .045 * (2 * u - 1) ** 2) * slow.get(bar, 1)
            clock += [clock[-1] + pace * (k + 1) for k in range(beats)]
        self.clock = np.array(clock)
        self.total = clock[-1] + tail
        self.dry, self.sung = np.zeros((n_of(self.total) + 1, 2)), []
        self.upper = self.lead(50, 69)
        self.lower = self.lead(45, 62)

    def lead(self, low, high):
        out = []
        for symbol in self.chords:
            out.append(voicing(chord(symbol)[2], out[-1] if out else None, low, high))
        return out

    def when(self, bar, beat=0.0):
        return float(np.interp(bar * self.beats + beat, np.arange(len(self.clock)), self.clock))

    def put(self, at, x, gain, pan):
        """`pan` from -1 to 1. The far ear hears a little less, a little later."""
        for side in (0, 1):
            away = max(0, pan * (1 if side == 0 else -1))
            i = max(0, n_of(at + .0006 * away))
            m = min(len(x), len(self.dry) - i)
            self.dry[i:i + m, side] += x[:m] * gain * (1 - .62 * away)

    def read(self, text, section, up=0):
        """Melody of a section: 'D4:1 A4:2 | r:3' with one group per bar. Returns (bar, beat, beats, note)."""
        out = []
        for k, group in enumerate(text.split('|')):
            beat = 0.0
            for token in group.split():
                name, length = token.split(':')
                if name != 'r':
                    out.append((self.starts[section] + k, beat, float(length), pitch(name) + up))
                beat += float(length)
            assert abs(beat - self.beats) < 1e-6, f'{section}, bar {k + 1}: {beat} beats'
        return out

    def tune(self, play, text, section, loud=.6, gain=.5, pan=0.0, up=0, swell=.25):
        """A melody. It grows towards the highest note of its phrase of four bars; long and stressed notes weigh more."""
        notes = self.read(text, section, up)
        self.sung += [(self.when(b, a), self.when(b, a + d), m, b, d, a) for b, a, d, m in notes]
        shaped = []
        for b, a, d, m in notes:
            phrase = [q for q in notes if q[0] // 4 == b // 4]
            top = max(q[3] for q in phrase)
            g = loud * (1 - swell * min(1, (top - m) / 12)) * (1.05 if a == 0 else .97) * self.rng.uniform(.95, 1.04)
            shaped.append((self.when(b, a) + self.rng.normal(0, .007), self.when(b, a + d) - self.when(b, a), m, g))
        if play in (piano, harp, marimba, vibraphone, celesta, plucked):
            for at, d, m, g in shaped:
                self.put(at + .012, play(self.rng, hertz(m), d * 1.15, g), gain, pan)
        else:
            at, x = bowed(self.rng, shaped, self.total, **play)
            self.put(at, x, gain, pan)

    def pads(self, section, bars=None, loud=(.4, .5), gain=.2, voices=4, up=0, bass=True, first=0, pan=.5):
        """The strings: four voices and the basses, each a line of its own. `loud` runs from the first to the last bar."""
        start = self.starts[section] + first
        bars = bars or self.length(section) - first
        rows = [[self.upper[b][v] + up for b in range(start, start + bars)] for v in range(4 - voices, 4)]
        if bass:
            rows.append([self.bass(b, 36) for b in range(start, start + bars)])
        for v, row in enumerate(rows):
            line, low = [], bass and v == len(rows) - 1
            for k, m in enumerate(row):
                g = np.interp(k, [0, max(1, bars - 1)], loud) * (.95 if low else 1)
                a, z = self.when(start + k), self.when(start + k + 1)
                if line and line[-1][2] == m:
                    line[-1] = (line[-1][0], z - line[-1][0], m, (line[-1][3] + g) / 2)
                else:
                    line.append((a, z - a, m, g))
            at, x = bowed(self.rng, line, self.total, players=3 if low else 5, vibrato=.003, glide=.07, attack=.55, release=.9, air=.012)
            self.put(at, x, gain * (1.05 if low else 1), .12 if low else pan * (2 * v / max(1, voices - 1) - 1))

    def length(self, section):
        after = [s for s in self.starts.values() if s > self.starts[section]]
        return (min(after) if after else len(self.chords)) - self.starts[section]

    def bass(self, bar, low):
        """The bass note of a bar, not far from the one before."""
        p = chord(self.chords[bar])[1]
        options = [m for m in range(low - 3, low + 12) if m % 12 == p]
        return min(options, key=lambda m: abs(m - (low + 4)))

    def figure(self, play, section, patterns, loud=.4, gain=.4, pan=0.0, bars=None, first=0, up=0, low=40, upper=False):
        """Accompaniment: a pattern holds (beat, voice or 'b' for the bass, weight). Bars take turns between the patterns,
        and what would rub against the tune is left out."""
        start = self.starts[section] + first
        last = None
        for bar in range(start, start + (bars or self.length(section) - first)):
            choice = [k for k in range(len(patterns)) if k != last or len(patterns) == 1]
            last = choice[int(self.rng.integers(len(choice)))]
            voices = (self.upper if upper else self.lower)[bar]
            for beat, voice, weight in patterns[last]:
                m = self.bass(bar, low) if voice == 'b' else voices[voice % 4] + 12 * (voice // 4) + up
                at = self.when(bar, beat)
                if any(a - .05 < at < z and 0 < abs(m - s) < 3 for a, z, s, *_ in self.sung):
                    continue
                hold = self.when(bar + 1) - at if play is piano else self.when(bar, beat + 1) - at
                self.put(at + self.rng.normal(0, .009) + .012, play(self.rng, hertz(m), hold, loud * weight * self.rng.uniform(.88, 1.08)), gain, pan)

    def rubs(self):
        """Long notes of the tunes that fight with their chord."""
        out = []
        for _, _, m, bar, d, beat in self.sung:
            root, bass, notes, quality = chord(self.chords[bar])
            kind = 'sus' if 'sus' in quality else 'minor' if quality.startswith('m') and not quality.startswith('maj') else 'major'
            if d >= 1 and m % 12 not in notes and m % 12 not in (root, bass) and (m - root) % 12 not in TENSIONS[kind]:
                out.append(f'bar {bar + 1}, beat {beat + 1:g}: {m} over {self.chords[bar]}')
        return out

    def finish(self, wet=.34, seconds=3.1):
        """Everybody sits in the same hall."""
        rubs = self.rubs()
        assert not rubs, '; '.join(rubs)
        n, sides = n_of(seconds), []
        t = np.arange(n) / SR
        for side in (0, 1):
            tail = band(self.rng.standard_normal(n), 170, 4600) * np.exp(-6.9 * t / seconds) + .8 * band(self.rng.standard_normal(n), 170, 1500) * np.exp(-5.4 * t / seconds)
            tail *= np.minimum(1, t / .018)
            for _ in range(8):
                tail[int(self.rng.uniform(.012, .08) * SR)] += self.rng.uniform(2, 5) * self.rng.choice([-1, 1])
            x = band(self.dry[:, side] + .18 * self.dry[:, 1 - side], 32)
            sides.append(x + fftconvolve(x, tail / np.sqrt(np.sum(tail ** 2)))[:len(x)] * wet)
        out = np.stack(sides, 1)
        fade = n_of(2.5)
        out[-fade:] *= np.cos(np.linspace(0, np.pi / 2, fade))[:, None] ** 2
        return out


CELLO = dict(waves=STRING, players=1, vibrato=.0055, glide=.06, attack=.13, release=.35, air=.01)
VIOLINS = dict(waves=STRING, players=7, vibrato=.0042, glide=.055, attack=.2, release=.5, air=.012)
CLARINET = dict(waves=REED, players=1, vibrato=.0012, glide=.022, attack=.07, release=.16, air=.016)
FAR_HORN = dict(waves=HORN, players=2, vibrato=.001, glide=.03, attack=.12, release=.35, air=.004)

SPARSE3 = [[(0, 'b', 1), (1, 1, .6), (2, 2, .55)], [(0, 'b', 1), (1, 2, .6), (2, 1, .5)], [(0, 'b', 1), (1.5, 2, .55)]]
FLOW3 = [[(0, 'b', 1), (.5, 0, .5), (1, 1, .6), (1.5, 2, .55), (2, 3, .6), (2.5, 1, .45)], [(0, 'b', 1), (.5, 1, .5), (1, 2, .6), (1.5, 3, .55), (2, 2, .5), (2.5, 0, .45)], [(0, 'b', 1), (1, 1, .6), (1.5, 3, .5), (2, 2, .55), (2.5, 1, .4)]]
SPARSE4 = [[(0, 'b', 1), (1.5, 1, .55), (2.5, 2, .5)], [(0, 'b', 1), (2, 2, .55)], [(0, 'b', 1), (1, 1, .5), (3, 3, .45)]]
FLOW4 = [[(0, 'b', 1), (.5, 0, .5), (1, 1, .55), (1.5, 2, .5), (2, 3, .6), (2.5, 2, .45), (3, 1, .5), (3.5, 0, .4)], [(0, 'b', 1), (1, 1, .55), (1.5, 2, .5), (2, 3, .6), (3, 2, .5), (3.5, 1, .4)], [(0, 'b', 1), (.5, 1, .5), (1.5, 3, .55), (2, 2, .5), (2.5, 1, .45), (3.5, 2, .4)]]


# ---------------------------------------------------------------- the pieces
def title():
    """The lights are still on. A slow waltz in D minor: the tune alone, with strings, a warmer middle, and its return high up."""
    s = Score(11, 74, 3, [
        ('intro', 'Dmadd9 Bbmaj7 Gm9 A7sus'), ('a', 'Dm Bbmaj7 F/A C Gm7 Dm/F Em7b5 A7'), ('a2', 'Dm Bbmaj7 F/A C7 Gm7 Dm/F A7 Dm'),
        ('b', 'Bbmaj7 C Am7 Dm7 Gm9 C7 Fmaj7 A7/C#'), ('c', 'Dm Bbmaj7 F/A C Gm7 Dm/F A7 Bbmaj7'), ('coda', 'Gm9 Dm/F Em7b5 A7sus Dmadd9 Dmadd9'),
    ], {11: 1.06, 19: 1.12, 27: 1.12, 34: 1.08, 35: 1.12, -3: 1.15, -2: 1.2, -1: 1.3})
    a = 'D4:1 A4:2 | G4:1 F4:1 D4:1 | C4:1 A4:2 | G4:1.5 F4:.5 E4:1 | D4:1 Bb4:1.5 A4:.5 | A4:1 F4:2 | G4:1 F4:.5 E4:.5 D4:1 | E4:3'
    s.tune(piano, 'r:2 A4:1 | F4:3 | r:1 D5:1 A4:1 | E4:3', 'intro', .4, .5, .1)
    s.tune(piano, a, 'a', .62, .62, .1)
    s.tune(piano, 'D4:1 A4:1.5 Bb4:.5 | A4:1 F4:1 D4:1 | C4:1 C5:2 | Bb4:.5 A4:.5 G4:2 | Bb4:1 D5:1.5 C5:.5 | A4:1.5 G4:.5 F4:1 | E4:1 G4:1 C#4:1 | D4:3', 'a2', .68, .62, .1)
    s.tune(CELLO, 'F3:2 D4:1 | E4:2 C4:1 | E4:1 C4:1 A3:1 | F3:1 A3:2 | Bb3:1 A3:1 D4:1 | C4:2 Bb3:1 | A3:1 C4:1 E4:1 | E4:1 C#4:1 A3:1', 'b', .62, .3, -.25)
    s.tune(piano, 'r:2 F5:1 | r:1 G5:2 | r:3 | r:1 D5:1 F5:1 | r:3 | r:1 E5:2 | r:3 | r:1 G5:1 E5:1', 'b', .34, .5, .35)
    s.tune(VIOLINS, 'D5:1 A5:2 | G5:1 F5:1 D5:1 | C5:1 A5:2 | G5:1.5 F5:.5 E5:1 | Bb4:1 D5:1.5 C5:.5 | A4:1.5 G4:.5 F4:1 | E4:1 G4:1 C#5:1 | D5:3', 'c', .66, .2, -.2)
    s.tune(piano, 'D4:1 A4:2 | G4:1 F4:1 D4:1 | C4:1 A4:2 | G4:1.5 F4:.5 E4:1 | r:3 | r:3 | r:3 | r:1 F4:1 D4:1', 'c', .6, .5, .15)
    s.tune(piano, 'D4:1 A4:2 | A4:1 F4:2 | G4:1 E4:2 | D4:3 | r:1 D4:1 A4:1 | E5:3', 'coda', .46, .6, .1)
    s.figure(piano, 'intro', SPARSE3, .34, .5, -.15)
    s.figure(piano, 'a', SPARSE3, .4, .5, -.15)
    s.figure(piano, 'a2', FLOW3, .4, .46, -.15)
    s.figure(harp, 'b', FLOW3, .42, .42, .3)
    s.figure(piano, 'c', FLOW3, .5, .46, -.15)
    s.figure(piano, 'coda', SPARSE3, .34, .5, -.15, bars=5)
    s.pads('a', loud=(.12, .32), gain=.11, first=4, bass=False)
    s.pads('a2', loud=(.34, .44), gain=.13)
    s.pads('b', loud=(.4, .6), gain=.12)
    s.pads('c', loud=(.68, .5), gain=.15)
    s.pads('coda', loud=(.42, .16), gain=.13)
    return s.finish()


def calm():
    """An empty floor in the evening. Few notes and much air; a clarinet answers the piano, and the middle turns to darker keys."""
    s = Score(23, 63, 4, [
        ('intro', 'Fmaj9 Fmaj9 Em7 Am9'), ('a', 'Fmaj9 Fmaj9 Em7 Em7 Am9 Am9 Dm9 G9sus'), ('a2', 'Fmaj9 G/F Em7 Am7 Dm7 G7sus Cmaj9 Cmaj9'),
        ('b', 'Abmaj7 Bb/Ab Gm7 Cm7 Fm9 Bb7sus Ebmaj9 E7'), ('c', 'Am9 Fmaj9 C/E G Dm9 Fmaj7 Am9 Fmaj9'), ('coda', 'Cadd9 Fmaj9 Cadd9'),
    ], {11: 1.06, 19: 1.1, 27: 1.15, -4: 1.1, -2: 1.12, -1: 1.3})
    s.tune(piano, 'r:4 | r:2 E5:1 C5:1 | B4:4 | r:2 G4:1 E4:1', 'intro', .38, .55, .15)
    s.tune(piano, 'r:1 A4:1 C5:1 E5:1 | E5:2 D5:1 C5:1 | B4:3 G4:1 | r:1 G4:1 B4:1 D5:1 | C5:2 B4:1 A4:1 | E4:3 r:1 | r:1 F4:1 A4:1 C5:1 | D5:2 C5:1 A4:1', 'a', .5, .58, .15)
    s.tune(CLARINET, 'A4:1 C5:1 E5:2 | D5:2 B4:2 | B4:1 D5:1 G5:2 | E5:2 C5:2 | F5:1.5 E5:.5 D5:2 | C5:2 D5:1 A4:1 | B4:2 G4:2 | E4:3 r:1', 'a2', .46, .15, -.3)
    s.tune(piano, 'r:4 | r:2 G5:2 | r:4 | r:2 G4:1 B4:1 | r:4 | r:2 F4:2 | r:4 | r:1 D5:1 G5:2', 'a2', .34, .5, .25)
    s.tune(CELLO, 'C4:2 Eb4:2 | D4:3 F4:1 | G4:2 F4:1 D4:1 | Eb4:3 G4:1 | Ab4:2 G4:1 F4:1 | F4:2 Eb4:1 C4:1 | D4:2 G4:2 | B3:2 E4:1 D4:1', 'b', .6, .24, -.2)
    s.tune(piano, 'A4:1 E5:3 | D5:1 C5:3 | C5:2 G4:2 | B4:3 A4:1 | F4:1 A4:1 E5:2 | C5:2 A4:2 | B4:2 C5:1 E4:1 | A4:4', 'c', .56, .6, .12)
    s.tune(VIOLINS, 'r:4 | r:4 | G4:2 E5:2 | D5:4 | r:4 | r:1 E5:1 F5:2 | E5:4 | C5:4', 'c', .4, .11, -.35)
    s.tune(piano, 'r:1 D5:1 G5:2 | E5:3 C5:1 | G4:4', 'coda', .36, .55, .15)
    s.figure(piano, 'intro', SPARSE4, .32, .5, -.15)
    s.figure(piano, 'a', SPARSE4, .36, .5, -.15)
    s.figure(harp, 'a2', FLOW4, .34, .4, .3)
    s.figure(piano, 'b', SPARSE4, .4, .48, -.1)
    s.figure(piano, 'c', FLOW4, .38, .44, -.15)
    s.figure(piano, 'coda', SPARSE4, .3, .5, -.15)
    s.pads('intro', loud=(.1, .3), gain=.12)
    s.pads('a', loud=(.3, .34), gain=.11)
    s.pads('a2', loud=(.34, .4), gain=.11)
    s.pads('b', loud=(.42, .58), gain=.12)
    s.pads('c', loud=(.56, .4), gain=.12)
    s.pads('coda', loud=(.34, .1), gain=.12)
    return s.finish(.38, 3.4)


def calm2():
    """Late sun through leaves: D major in three, harp and clarinet, with a chord from the minor where a shadow falls."""
    s = Score(37, 80, 3, [
        ('intro', 'Dmaj9 Gmaj7 Dmaj9 A9sus'), ('a', 'Dmaj9 Bm7 Gmaj7 A7sus F#m7 Bm7 Em9 A7sus'), ('a2', 'Dmaj9 F#m7 Gmaj7 Gm6 D/F# Em7 A7 D'),
        ('b', 'Bbmaj7 C/Bb Am7 Dm7 Gm9 C7sus Fmaj7 A7sus'), ('solo', 'Bm7 F#m7 Gmaj7 D/F# Em7 Bm7 G6 A7sus'), ('c', 'Dmaj9 Bm7 Gmaj7 Gm6 D/F# Em7 A7 Bm7'), ('coda', 'Gmaj7 Gm6 Dmaj9 Gmaj7 Gm6 Dadd9'),
    ], {11: 1.05, 19: 1.12, 27: 1.12, 35: 1.12, -2: 1.12, -1: 1.35})
    s.tune(celesta, 'r:2 A5:1 | F#5:3 | r:2 C#5:1 | B4:3', 'intro', .3, .4, .35)
    s.tune(CLARINET, 'F#4:2 A4:1 | D5:2 C#5:1 | B4:2 A4:1 | E4:3 | A4:2 C#5:1 | B4:1.5 A4:.5 F#4:1 | G4:2 B4:1 | A4:3', 'a', .5, .16, -.2)
    s.tune(CLARINET, 'F#4:1 A4:1 D5:1 | E5:2 C#5:1 | D5:2 B4:1 | Bb4:2 E4:1 | A4:2 F#4:1 | G4:1 B4:1 D5:1 | C#5:1 E5:1 A4:1 | D5:3', 'a2', .54, .16, -.2)
    s.tune(VIOLINS, 'D5:2 F5:1 | G5:2 E5:1 | C5:2 E5:1 | D5:1.5 C5:.5 A4:1 | Bb4:1 A4:1 D5:1 | C5:2 F4:1 | A4:1 C5:1 E5:1 | D5:1 E5:2', 'b', .56, .17, -.25)
    s.tune(piano, 'B4:1 F#5:2 | E5:1 C#5:2 | D5:1 B4:2 | A4:3 | G4:1 E5:1 D5:1 | B4:1 F#4:2 | G4:1 B4:1 E5:1 | D5:2 E4:1', 'solo', .54, .6, .1)
    s.tune(CLARINET, 'F#4:2 A4:1 | D5:2 C#5:1 | B4:1 D5:2 | Bb4:2 E4:1 | A4:2 F#4:1 | G4:1 B4:1 D5:1 | C#5:1 E5:1 A4:1 | D5:3', 'c', .58, .16, -.2)
    s.tune(VIOLINS, 'r:3 | r:3 | F#5:2 D5:1 | E5:2 Bb4:1 | D5:2 A4:1 | B4:2 G4:1 | G4:2 C#5:1 | F#4:3', 'c', .46, .13, .3)
    s.tune(celesta, 'r:1 B5:1 F#5:1 | r:1 E5:2 | A5:3 | r:1 B5:1 D5:1 | r:1 Bb5:2 | F#5:3', 'coda', .32, .42, .3)
    s.tune(CELLO, 'D4:3 | Bb3:3 | A3:3 | B3:3 | Bb3:3 | A3:3', 'coda', .42, .2, -.25)
    for name, loud in (('intro', .32), ('a', .36), ('a2', .38), ('c', .42), ('coda', .3)):
        s.figure(harp, name, FLOW3, loud, .46, .25)
    s.figure(piano, 'b', FLOW3, .4, .42, -.15)
    s.figure(piano, 'solo', SPARSE3, .38, .5, -.15)
    s.pads('a', loud=(.14, .3), gain=.1)
    s.pads('a2', loud=(.3, .42), gain=.11)
    s.pads('b', loud=(.44, .58), gain=.12, voices=3)
    s.pads('solo', loud=(.18, .34), gain=.1, first=4, bass=False)
    s.pads('c', loud=(.5, .46), gain=.12)
    s.pads('coda', loud=(.36, .1), gain=.12)
    return s.finish(.38, 3.2)


MALLETS = [[(0, 0, .9), (.5, 2, .5), (1, 1, .6), (1.5, 3, .55), (2, 2, .7), (2.5, 1, .45), (3, 3, .6), (3.5, 2, .45)], [(0, 1, .9), (.5, 3, .5), (1, 2, .6), (2, 0, .75), (2.5, 2, .5), (3, 3, .6), (3.5, 1, .45)], [(0, 0, .9), (.5, 1, .5), (1.5, 2, .65), (2, 3, .6), (3, 1, .65), (3.5, 2, .45)], [(0, 2, .85), (.5, 0, .45), (1, 3, .65), (1.5, 1, .45), (2.5, 2, .65), (3, 0, .5), (3.5, 3, .5)]]
STEPS4 = [[(0, 'b', 1), (2, 'b', .6)], [(0, 'b', 1), (2.5, 'b', .55)], [(0, 'b', 1), (1.5, 'b', .5), (3, 'b', .6)]]
MALLETS3 = [[(0, 0, .85), (.5, 2, .5), (1, 3, .65), (1.5, 1, .45), (2, 2, .6), (2.5, 3, .45)], [(0, 1, .85), (1, 2, .6), (1.5, 3, .5), (2.5, 1, .5)], [(0, 2, .85), (.5, 1, .45), (1, 0, .6), (2, 3, .6), (2.5, 2, .45)]]
STEPS3 = [[(0, 'b', 1)], [(0, 'b', 1), (2, 'b', .5)], [(0, 'b', 1), (1.5, 'b', .5)]]


def work():
    """Something is being worked out. Wooden bars tick along, never twice the same; an idea appears, is turned over, and holds."""
    s = Score(41, 96, 4, [
        ('intro', 'Am9 Am9 Fmaj7 Fmaj7'), ('one', 'C/E C/E Gsus G Am7 Em7 Fmaj7 E7sus'), ('two', 'Am Em7 Fmaj7 C Dm7 Am/C Bm7b5 E7'), ('three', 'Cmaj9 Am7 Fmaj9 G Em7 Am7 Dm7 G7sus'),
        ('still', 'Abmaj7 Abmaj7 Ebmaj7 Ebmaj7 Fm9 Fm9 G7sus G7'), ('four', 'Cmaj9 G/B Am7 Em7 Fmaj9 C/E Dm9 E7'), ('five', 'Am Em7 Fmaj7 C Dm7 Am/C Bm7b5 E7'), ('coda', 'Fmaj7 Fmaj7 Dm9 Dm9 Am9 Am9'),
    ], {35: 1.06, 43: 1.05, 51: 1.06, -2: 1.1, -1: 1.3})
    idea = 'A4:3 E5:1 | D5:1 B4:1 G4:2 | A4:1.5 G4:.5 F4:1 A4:1 | G4:3 r:1 | F4:1 A4:1 D5:2 | C5:2 E5:1 C5:1 | B4:1 D5:1 F5:1 D5:1 | E5:2 G#4:2'
    s.tune(CLARINET, idea, 'two', .46, .14, -.3)
    s.tune(vibraphone, 'G4:1 B4:1 D5:2 | C5:2 E4:2 | A4:1 C5:1 G5:2 | D5:3 B4:1 | B4:1 G4:1 E5:2 | C5:3 A4:1 | F5:1 E5:1 D5:1 C5:1 | D5:3 r:1', 'three', .46, .4, .3)
    s.tune(celesta, 'r:2 C5:1 G5:1 | Eb5:4 | r:2 D5:1 G5:1 | Bb4:4 | r:2 C5:1 Ab5:1 | G5:2 F5:2 | r:1 D5:1 F5:1 C6:1 | B5:4', 'still', .36, .42, .3)
    s.tune(CELLO, 'E4:2 D4:1 C4:1 | D4:3 B3:1 | C4:2 E4:2 | B3:3 G3:1 | A3:1 C4:1 G4:2 | E4:3 C4:1 | F4:2 E4:1 D4:1 | E4:2 G#3:2', 'four', .54, .22, -.25)
    s.tune(CLARINET, idea, 'five', .5, .14, -.3)
    s.tune(VIOLINS, 'E4:4 | G4:3 E4:1 | C5:4 | E5:3 C5:1 | A4:4 | A4:2 G4:2 | F4:4 | E4:2 D4:2', 'five', .42, .11, .3)
    s.tune(vibraphone, 'A4:1 E5:3 | r:4 | D5:1 C5:3 | r:4 | B4:4 | r:4', 'coda', .4, .42, .25)
    for name, loud in (('intro', .3), ('one', .36), ('two', .34), ('three', .38), ('four', .36), ('five', .38), ('coda', .26)):
        s.figure(marimba, name, MALLETS, loud, .5, .2, bars=5 if name == 'coda' else None)
    for name in ('one', 'two', 'three', 'four', 'five'):
        s.figure(plucked, name, STEPS4, .5, .42, -.1, low=36)
    s.figure(harp, 'still', SPARSE4, .36, .45, -.25)
    s.figure(harp, 'four', SPARSE4, .3, .4, .4, up=12)
    s.pads('one', loud=(.12, .34), gain=.1, first=2, bass=False)
    s.pads('two', loud=(.3, .4), gain=.1, voices=3, bass=False)
    s.pads('three', loud=(.38, .44), gain=.1, bass=False)
    s.pads('still', loud=(.4, .5), gain=.12)
    s.pads('four', loud=(.4, .5), gain=.11)
    s.pads('five', loud=(.5, .46), gain=.11)
    s.pads('coda', loud=(.36, .1), gain=.11)
    return s.finish(.28, 2.4)


def work2():
    """Second thoughts: a quick, light three in D dorian that keeps changing its mind about major and minor."""
    s = Score(53, 112, 3, [
        ('intro', 'Dm9 G/D Dm9 G/D'), ('one', 'Dm9 G/D Dm9 Em7 Fmaj7 G Am7 Am7'), ('two', 'Bbmaj7 Am7 Gm7 C7 Fmaj7 Bbmaj7 Em7b5 A7'), ('three', 'Dm9 G Cmaj7 Fmaj7 Bm7b5 E7 Am7 A7'),
        ('still', 'F#m7 Bm7 Gmaj7 A Gmaj7 F#m7 Em9 A7sus'), ('four', 'Dmaj9 D/F# Gmaj7 Gm6 D/A Bm7 Em7 A7'), ('five', 'Dm9 G/D Dm9 Em7 Fmaj7 G Am7 C'), ('six', 'Bbmaj7 Am7 Gm7 C7 Fmaj7 Bbmaj7 Em7b5 A7'), ('coda', 'Dm9 G/D Dm9 G/D Bbmaj7 C Dadd9 Dadd9'),
    ], {35: 1.08, 43: 1.05, 59: 1.06, -3: 1.08, -2: 1.12, -1: 1.3})
    s.tune(vibraphone, 'D4:1 A4:2 | G4:1.5 A4:.5 B4:1 | A4:1 F4:2 | E4:3 | A4:1 C5:2 | B4:1.5 A4:.5 G4:1 | E4:1 G4:1 C5:1 | B4:1 A4:2', 'one', .46, .42, .25)
    s.tune(CLARINET, 'D5:2 F5:1 | E5:2 C5:1 | D5:1 Bb4:1 G4:1 | E4:2 G4:1 | A4:1 C5:1 E5:1 | D5:2 F4:1 | G4:1 Bb4:1 D5:1 | C#5:2 E4:1', 'two', .5, .15, -.3)
    s.tune(vibraphone, 'F5:2 E5:1 | D5:1 B4:1 G4:1 | E5:2 D5:1 | C5:1 A4:2 | D5:1 B4:1 F4:1 | G#4:1 B4:1 D5:1 | C5:2 B4:1 | A4:1 C#5:2', 'three', .48, .42, .25)
    s.tune(CELLO, 'A3:2 C#4:1 | D4:2 B3:1 | D4:1 F#4:2 | E4:2 C#4:1 | B3:1 D4:1 G4:1 | F#4:2 C#4:1 | G4:1 F#4:1 D4:1 | E4:3', 'still', .56, .23, -.25)
    s.tune(celesta, 'D5:1 A5:2 | F#5:3 | G5:1 F#5:1 D5:1 | E5:2 Bb4:1 | A4:1 F#5:2 | D5:3 | B4:1 E5:1 G5:1 | E5:2 C#5:1', 'four', .38, .42, .3)
    s.tune(CLARINET, 'D4:1 A4:2 | G4:1.5 A4:.5 B4:1 | A4:1 F4:2 | E4:3 | A4:1 C5:2 | B4:1.5 C5:.5 D5:1 | C5:1 E5:1 G5:1 | E5:2 C5:1', 'five', .5, .15, -.3)
    s.tune(VIOLINS, 'D5:2 F5:1 | E5:2 C5:1 | D5:1 Bb4:1 G4:1 | E4:2 G4:1 | A4:1 C5:1 E5:1 | D5:2 F5:1 | G4:1 Bb4:1 D5:1 | C#5:2 E5:1', 'six', .52, .17, -.2)
    s.tune(vibraphone, 'D4:1 A4:2 | G4:1.5 A4:.5 B4:1 | A4:3 | r:3 | F5:1 D5:2 | E5:3 | r:1 F#4:1 A4:1 | E5:3', 'coda', .4, .42, .25)
    for name, loud in (('intro', .3), ('one', .32), ('two', .36), ('three', .36), ('five', .36), ('six', .38), ('coda', .28)):
        s.figure(marimba, name, MALLETS3, loud, .46, .1, bars=6 if name == 'coda' else None)
    for name in ('one', 'two', 'three', 'four', 'five', 'six'):
        s.figure(plucked, name, STEPS3, .48, .42, -.1, low=36)
    s.figure(harp, 'still', FLOW3, .36, .42, .3)
    s.figure(harp, 'four', FLOW3, .38, .42, .3)
    s.pads('two', loud=(.18, .4), gain=.1, voices=3, bass=False)
    s.pads('three', loud=(.38, .44), gain=.1, voices=3, bass=False)
    s.pads('still', loud=(.36, .46), gain=.12)
    s.pads('four', loud=(.44, .5), gain=.11)
    s.pads('six', loud=(.46, .5), gain=.12)
    s.pads('coda', loud=(.4, .1), gain=.11)
    return s.finish(.28, 2.4)


DRIVE = [[(k / 2, v, w) for k, (v, w) in enumerate(row)] for row in (
    [('b', 1), (0, .45), (1, .6), (0, .45), ('b', .8), (0, .45), (2, .65), (1, .45)], [('b', 1), (0, .45), (0, .4), (1, .6), ('b', .8), (1, .5), (0, .45), (2, .6)], [('b', 1), (1, .5), (0, .45), (2, .6), ('b', .75), (0, .4), (1, .6), (0, .45)])]


def tense():
    """The water. The tune is squeezed into low strings over a pulse; it climbs in steps, breaks at the top, and does not resolve."""
    s = Score(67, 104, 4, [
        ('intro', 'Dm Dm Dm Dm'), ('one', 'Dm Dm Bb/D Bb/D Gm/D Gm/D A7/C# A7/C#'), ('two', 'Dm Dm/C Bbmaj7 A7 Gm Bb Em7b5 A7'), ('three', 'Fm Fm/Eb Dbmaj7 C7 Bbm Db Gm7b5 C7'),
        ('top', 'Abm Ebmaj7 Em7b5 A7 Bbmaj7 Gm7 Em7b5 A7sus'), ('four', 'Dm Dm Bb/D Bb/D Gm/D Gm/D Dm Dm'), ('coda', 'Bbmaj7 Gm6 A7sus A7sus'),
    ], {-2: 1.08, -1: 1.25})
    low = 'D3:1 A3:3 | G3:1 F3:1 E3:2 | F3:1 D3:3 | r:4 | G3:1 D4:3 | Bb3:1 A3:1 G3:2 | A3:1 E3:3 | r:2 G3:1 E3:1'
    s.tune(CELLO, low, 'one', .52, .24, -.3)
    s.tune(FAR_HORN, 'D4:1 A4:3 | G4:1 F4:3 | F4:1 D4:3 | E4:2 C#4:2 | Bb3:1 G4:3 | F4:1 D4:3 | G4:1 E4:1 Bb4:2 | A4:3 r:1', 'two', .56, .17, .25)
    s.tune(VIOLINS, 'F4:1 C5:3 | Bb4:1 Ab4:3 | Ab4:1 F4:3 | G4:2 E4:2 | Db5:1 Bb4:3 | Ab4:1 F5:3 | Db5:1 Bb4:1 G5:2 | E5:4', 'three', .62, .17, -.2)
    s.tune(VIOLINS, 'Eb5:4 | G5:3 D5:1 | Bb5:2 G5:2 | A5:4 | F5:2 D5:2 | Bb4:2 G4:2 | Bb4:2 G4:2 | E4:4', 'top', .74, .19, -.2)
    s.tune(FAR_HORN, 'Ab3:1 Eb4:3 | Bb3:4 | E4:3 D4:1 | C#4:4 | D4:1 A4:3 | G4:1 F4:3 | E4:4 | r:4', 'top', .66, .18, .25)
    s.tune(CELLO, low.replace('A3:1 E3:3 | r:2 G3:1 E3:1', 'A3:1 F3:3 | r:4'), 'four', .5, .24, -.3)
    s.tune(VIOLINS, 'A4:4 | Bb4:4 | A4:4 | E4:4', 'coda', .3, .12, .2)
    for name, loud in (('intro', .3), ('one', .4), ('two', .5), ('three', .58), ('top', .66), ('four', .42)):
        s.figure(plucked, name, DRIVE, loud, .46, -.15, low=38)
    for bar in range(len(s.chords) - 4):
        for beat, g in ((0, 1), (1, .35)) if bar < 12 else ((0, 1), (1.5, .4), (2, .7)):
            s.put(s.when(bar, beat), struck(s.rng, 49, .5, 1, [[1, .3, 1], [1.6, .16, .5], [2.3, .09, .3]], .1, .3, (60, 300)), .3 * g * np.interp(bar, [0, 12, 30, 36], [.6, .8, 1.2, .7]), 0)
    s.pads('intro', loud=(.12, .34), gain=.13, voices=3)
    s.pads('one', loud=(.34, .44), gain=.12, voices=3)
    s.pads('two', loud=(.44, .56), gain=.13)
    s.pads('three', loud=(.56, .7), gain=.13)
    s.pads('top', loud=(.8, .5), gain=.15)
    s.pads('four', loud=(.42, .34), gain=.12, voices=3)
    s.pads('coda', loud=(.36, .1), gain=.12)
    return s.finish(.3, 2.8)


def after():
    """Outside. The tune comes back in E minor, finds its major key, and the whole orchestra takes it up before the piano says goodbye."""
    s = Score(79, 69, 4, [
        ('intro', 'Em9 Cmaj7 Em9 Dsus'), ('a', 'Em7 Cmaj7 G/B D Em7 Cmaj9 Am7 Dsus'), ('b', 'G D/F# Em7 C G/B Am7 C/D D'), ('c', 'Ebmaj7 F Gm7 Bb/D Cm7 F7sus Bbmaj7 D7sus'),
        ('d', 'G D/F# Em7 C G/B Am7 C/D D7'), ('coda', 'C Cm6 G/B Em7 Cmaj9 Gadd9'),
    ], {11: 1.06, 19: 1.05, 27: 1.14, 35: 1.12, -3: 1.08, -2: 1.12, -1: 1.35})
    s.tune(piano, 'r:4 | r:2 B4:1 G4:1 | r:4 | r:2 A4:1 D4:1', 'intro', .4, .58, .12)
    s.tune(piano, 'E4:1 B4:3 | A4:1 G4:3 | G4:1 D5:3 | A4:3 F#4:1 | G4:1 B4:1 E5:2 | D5:1.5 B4:.5 G4:2 | A4:1 C5:1 E5:1 D5:1 | A4:4', 'a', .58, .62, .12)
    s.tune(CELLO, 'G3:1 D4:3 | A3:3 D4:1 | B3:1 E4:2 D4:1 | C4:1 E4:1 G4:2 | D4:2 B3:2 | C4:1 A3:1 E4:2 | D4:3 C4:1 | A3:3 r:1', 'b', .62, .27, -.25)
    s.tune(piano, 'r:4 | r:2 F#5:1 D5:1 | r:4 | r:3 E5:1 | r:2 G5:2 | r:4 | r:2 E5:1 G5:1 | F#5:4', 'b', .36, .52, .3)
    s.tune(FAR_HORN, 'G4:2 Bb4:2 | A4:3 C5:1 | D5:2 Bb4:2 | F4:2 D4:2 | Eb4:1 G4:1 C5:2 | Bb4:1 C5:1 F4:2 | D5:3 A4:1 | G4:2 A4:2', 'c', .58, .19, .25)
    s.tune(VIOLINS, 'G4:1 D5:3 | A5:3 D5:1 | B4:1 E5:2 D5:1 | C5:1 E5:1 G5:2 | D5:2 B4:2 | C5:1 A4:1 E5:2 | D5:3 C5:1 | A4:2 D5:2', 'd', .76, .23, -.2)
    s.tune(FAR_HORN, 'B3:4 | D4:3 A3:1 | G4:4 | E4:2 G4:2 | G4:4 | E4:4 | G4:4 | F#4:4', 'd', .6, .16, .3)
    s.tune(piano, 'G4:1 E5:3 | Eb5:1 C5:3 | B4:1 D5:3 | B4:1 G4:3 | r:1 G4:1 D5:2 | B4:4', 'coda', .46, .6, .12)
    s.figure(piano, 'intro', SPARSE4, .34, .5, -.15)
    s.figure(piano, 'a', SPARSE4, .4, .5, -.15)
    s.figure(piano, 'b', FLOW4, .4, .44, -.1)
    s.figure(harp, 'c', FLOW4, .44, .44, .3)
    s.figure(piano, 'd', FLOW4, .54, .46, -.1)
    s.figure(harp, 'd', FLOW4, .44, .36, .4, up=12)
    s.figure(piano, 'coda', SPARSE4, .36, .5, -.15, bars=5)
    s.pads('intro', loud=(.1, .3), gain=.12)
    s.pads('a', loud=(.28, .4), gain=.12)
    s.pads('b', loud=(.4, .54), gain=.12)
    s.pads('c', loud=(.54, .74), gain=.13)
    s.pads('d', loud=(.82, .62), gain=.16)
    s.pads('coda', loud=(.5, .1), gain=.14)
    return s.finish(.38, 3.5)


PIECES = {'title': title, 'calm': calm, 'calm2': calm2, 'work': work, 'work2': work2, 'tense': tense, 'after': after}
