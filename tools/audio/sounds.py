"""Writes every sound of the game: python tools/audio/sounds.py <folder>
Result: water.webm (prologue), rooms.webm (the building), ui.webm (menus and pages), a file for each piece of music and sounds.json with the
place and the loudness of each sound in them.
Runs in the workflow "audio". Needs numpy, scipy and ffmpeg with libopus."""
import json
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from scipy.io import wavfile

import synth
from music import PIECES, hertz, pitch
from synth import (SR, around, band, bubbles, creak, decay, grains, hall, limit, loudness, mix, modes, n_of, slow, small_speaker, steady, swell, time_of, tone, white, whole)

rng = synth.rng
# Sheet steel of the fire door, brushed fittings, window glass, hard plastic.
STEEL = [[118, .5, 1], [243, .42, .8], [391, .3, .6], [617, .24, .5], [934, .16, .34], [1490, .1, .22], [2380, .06, .12]]
FITTING = [[1180, .03, 1], [1930, .024, .8], [3140, .018, .55], [4720, .012, .3], [6900, .008, .16]]
GLASS = [[212, .1, .7], [468, .09, .6], [903, .06, .4], [1740, .045, .22], [3310, .03, .1]]
PLASTIC = [[310, .028, 1], [720, .02, .6], [1350, .013, .35], [2500, .008, .15]]


# ---------------------------------------------------------------- steps
def step_carpet():
    heel = modes(.16, [[88, .028, .8], [176, .018, .8], [305, .011, .45]], .08) + band(white(.16), 140, 900) * decay(.16, .02, .004) * 2.2
    scuff = band(white(.2), 700, 4200) * swell(.2, .05, .14) * slow(.2, 60, .3, 1)
    toe = band(white(.12), 160, 1100) * decay(.12, .018, .006) * 1.6
    return mix(.42, (0, heel, 1), (.02, scuff, .34), (rng.uniform(.1, .14), toe, .6), (.12, scuff, .24))


def step_tile():
    v = rng.uniform(.93, 1.08)
    heel = modes(.12, [[182 * v, .014, .6], [690 * v, .009, .7], [1420 * v, .007, .8], [2630 * v, .005, .5], [4100 * v, .003, .3]]) + band(white(.12), 1500, 7000) * decay(.12, .004) * .9
    sole = band(white(.16), 900, 5200) * swell(.16, .03, .12) * slow(.16, 90, .1, 1)
    toe = modes(.08, [[190 * v, .012, .6], [980 * v, .006, .4], [1900 * v, .004, .3]]) + band(white(.08), 1200, 5000) * decay(.08, .004) * .3
    return mix(.4, (0, heel, 1), (.03, sole, .2), (rng.uniform(.09, .12), toe, .55))


def step_stone():
    v = rng.uniform(.9, 1.1)
    heel = modes(.14, [[168 * v, .016, .7], [385 * v, .01, .7], [1130 * v, .006, .5]]) + band(white(.14), 400, 3600) * decay(.14, .008) * 1.1
    return mix(.42, (0, heel, 1), (.015, grains(.22, 260, 2200, 9000, .0016), 1.1), (rng.uniform(.1, .14), band(white(.1), 250, 2600) * decay(.1, .008), .45))


def step_wood():
    """Parquet on joists: the board answers low, sometimes it gives a little creak."""
    v = rng.uniform(.92, 1.09)
    heel = modes(.2, [[96 * v, .034, .8], [187 * v, .024, .8], [342 * v, .018, .9], [760 * v, .011, .6], [1650 * v, .007, .4]]) + band(white(.2), 300, 2600) * decay(.2, .006) * .7
    toe = modes(.12, [[121 * v, .022, .5], [410 * v, .014, .6], [1180 * v, .008, .4]]) + band(white(.12), 400, 2400) * decay(.12, .005) * .3
    board = creak(.16, rng.uniform(60, 90), rng.uniform(95, 130), [[430, .03, 1], [910, .02, .6], [1720, .012, .3]]) * (rng.random() < .35)
    return mix(.46, (0, heel, 1), (rng.uniform(.1, .13), toe, .7), (.05, board, .05))


def step_wet():
    slap = band(white(.12), 300, 3800) * decay(.12, .014, .002) + modes(.12, [[120, .02, .8]])
    water = bubbles(.5, np.interp(time_of(.5), [0, .03, .5], [1500, 900, 0]), (.0006, .005)) * 3
    return mix(.6, (0, slap, .8), (.01, water, 1), (.05, band(white(.4), 2500, 9000) * swell(.4, .03, .36, 3), .06))


def squelch():
    press = bubbles(.28, np.interp(time_of(.28), [0, .08, .28], [200, 1100, 0]), (.0012, .006), .5) * 2.2
    pull = band(white(.2), 350, 1500) * swell(.2, .12, .07) * slow(.2, 70, 0, 1)
    return mix(.4, (0, press, 1), (.14, pull, .28))


# ---------------------------------------------------------------- doors and locks
def latch():
    return mix(.3, (0, modes(.1, FITTING, .04), .5), (.004, band(white(.05), 1500, 8000) * decay(.05, .004), .4), (.085, modes(.16, FITTING, .05), .8), (.087, modes(.16, [[260, .03, 1], [540, .02, .5]]), .7))


# A leaf starts to move after 12 % of its time and meets its stop after 84 % (class Door in apps/web/src/engine/world.ts).
def door_glass():
    """1.9 s: the strike lets go, the pane shivers, the floor spring hums, and the rubber stop gives."""
    air = band(white(1.4), 90, 900) * swell(1.4, .4, .9) * slow(1.4, 3, .5, 1)
    hinge = creak(1.1, 26, 38, [[640, .02, 1], [1280, .016, .6], [2350, .01, .3]], .07)
    shiver = modes(.5, GLASS, .02) * slow(.5, 40, .6, 1)
    stop = modes(.4, GLASS, .03) * .7 + modes(.4, [[74, .06, 1.6], [131, .04, .8]]) + band(white(.4), 60, 500) * decay(.4, .02)
    return hall(mix(2.4, (0, latch(), .9), (.2, shiver, .22), (.24, air, .18), (.3, hinge, .09), (1.6, stop, .5), (1.78, modes(.3, GLASS, .03), .1)), .5, .25)


def door_wood():
    """2 s: the lever goes down against its spring, the seal lets go, the hinges talk, and the closer catches the leaf."""
    spring = creak(.2, 70, 120, [[980, .012, 1], [2100, .008, .6], [3900, .005, .3]], .1)
    bolt = mix(.2, (0, modes(.12, FITTING, .05), .8), (.004, modes(.16, [[230, .03, 1], [470, .02, .6]]), .9))
    seal = band(white(.2), 200, 1700) * swell(.2, .02, .16, 2)
    hinge = creak(rng.uniform(.8, 1), rng.uniform(34, 44), rng.uniform(17, 24), [[310, .024, 1], [690, .018, .7], [1480, .012, .5], [2700, .007, .2]], .14)
    oil = band(white(1.2), 900, 4200) * swell(1.2, .3, .8) * slow(1.2, 7, .3, 1)
    back = mix(.3, (0, modes(.12, FITTING, .06), .5), (.045, modes(.12, FITTING, .06), .25))
    stop = modes(.5, [[61, .08, 1.6], [104, .06, 1.2], [212, .035, .7], [430, .02, .4]]) + band(white(.5), 50, 900) * decay(.5, .025)
    return hall(mix(2.5, (0, spring, .2), (.13, bolt, .8), (.24, seal, .35), (.36, hinge, .13), (.4, oil, .035), (.62, back, .5), (1.68, stop, .6)), .7, .3)


def door_heavy():
    """2.2 s: the bar goes in, sheet steel groans on its hinges, and the wall takes the blow."""
    bar = mix(.4, (0, modes(.35, STEEL, .02), .5), (.02, modes(.2, FITTING, .05), .6), (.11, modes(.25, STEEL, .03), .4))
    hiss = band(white(1.4), 1400, 6500) * swell(1.4, .25, 1.1) * slow(1.4, 5, .4, 1)
    thud = modes(.9, [[47, .16, 1.6], [83, .12, 1], *STEEL]) + band(white(.9), 40, 500) * decay(.9, .05)
    return hall(mix(2.9, (0, bar, 1), (.28, creak(1.3, 17, 36, STEEL, .1), .2), (.3, hiss, .05), (1.85, thud, .8), (1.93, modes(.2, FITTING, .05), .5), (2.1, modes(.4, STEEL, .03), .12)), 1.5, .5)


def door_locked():
    rattle = [(at, modes(.25, GLASS, .04) * .6 + modes(.25, FITTING, .05) * .5 + modes(.25, [[104, .04, 1]]), g) for at, g in ((0, .8), (.1, .5), (.27, 1), (.36, .55))]
    return hall(mix(.8, *rattle), .5, .25)


def unlock():
    pins = [(.04 + i * .045 + rng.uniform(0, .012), modes(.06, FITTING, .08), rng.uniform(.25, .5)) for i in range(6)]
    turn = band(grains(.3, 500, 1800, 9000, .0012), 1500) * 1.2
    bolt = modes(.4, [[164, .06, 1.2], [420, .04, .8], *FITTING], .03)
    return hall(mix(1.2, *pins, (.42, turn, .7), (.74, bolt, 1), (.75, band(white(.1), 100, 900) * decay(.1, .02), .8)), .9, .35)


# ---------------------------------------------------------------- things that are pushed, dropped and broken
# What a body answers when it is struck: frequency, decay time, gain. The game changes the pitch with the weight.
BODIES = {
    'soft': [[74, .03, 1], [131, .022, .7], [240, .012, .3]],
    'paper': [[108, .03, .8], [226, .022, .9], [470, .014, .6], [900, .007, .3]],
    'plastic': [[178, .03, .8], [412, .024, 1], [905, .016, .7], [1720, .01, .45], [3150, .006, .25]],
    'wood': [[122, .04, .9], [288, .03, 1], [612, .02, .7], [1290, .011, .4], [2400, .006, .2]],
    'metal': [[236, .12, .5], [594, .15, .8], [1130, .12, .8], [1890, .09, .6], [3060, .06, .4], [4870, .035, .25]],
    'ceramic': [[960, .035, .7], [2140, .05, 1], [3620, .036, .7], [5480, .022, .4], [7900, .012, .2]],
    'glass': [[1240, .09, .7], [2790, .12, 1], [4460, .08, .6], [6710, .045, .35], [9300, .02, .15]],
}
# How bright the blow itself is.
CLICK = {'soft': (90, 700), 'paper': (250, 3800), 'plastic': (900, 6000), 'wood': (400, 3600), 'metal': (1500, 9000), 'ceramic': (2200, 11000), 'glass': (2600, 13000)}


def hit(stuff):
    """One blow, and the little ones after it until the thing lies still."""
    low, high = CLICK[stuff]
    v = rng.uniform(.9, 1.12)
    blow = lambda g: modes(.5, [[f * v, tau * rng.uniform(.8, 1.2), a * rng.uniform(.6, 1.2)] for f, tau, a in BODIES[stuff]], .015) + band(white(.5), low, high) * decay(.5, .02 if stuff in ('soft', 'paper') else .004) * g
    parts, at, g = [(0, blow(.9), 1)], 0, 1
    for _ in range(rng.integers(1, 4)):
        at += rng.uniform(.05, .12) * g ** .5
        g *= rng.uniform(.25, .5)
        parts.append((at, blow(.6), g))
    return mix(.9, *parts)


def thud(soft):
    """The floor answers: carpet swallows, a screed does not."""
    body = modes(.4, [[52, .05, 1.2], [84, .035, 1], [150, .02, .5]] if soft else [[64, .06, 1.2], [112, .045, 1], [205, .03, .6], [390, .015, .35]], .06)
    return mix(.45, (0, body, 1), (0, band(white(.3), 60, 480 if soft else 1500) * decay(.3, .03 if soft else .014, .002), 1.4))


def clatter():
    """A chair falls over: tubes, castors and shells come down one after the other."""
    parts = [(0, thud(True), 1)]
    for k in range(rng.integers(6, 9)):
        at, body = .015 + abs(rng.normal(0, .17)), ('plastic', 'metal', 'plastic', 'wood')[k % 4]
        parts.append((at, hit(body), rng.uniform(.3, .8) * np.exp(-at * 3)))
    wheels = [(.12 + k * rng.uniform(.035, .05), modes(.05, PLASTIC, .1), .32 * np.exp(-k * .22)) for k in range(12)]
    return hall(mix(1.3, *parts, *wheels), .5, .2)


def shatter(stuff):
    """The crack, a cloud of pieces that each ring at their own pitch, and the last ones that dance."""
    glass = stuff == 'glass'
    s, n = (1.6, 110) if glass else (1.2, 46)
    crack = band(white(.12), 1200 if glass else 500, 14000) * decay(.12, .012 if glass else .018) * 1.6 + modes(.12, [[f, t * .4, a] for f, t, a in BODIES[stuff]], .05)
    pieces = []
    for _ in range(n):
        size, at = rng.random() ** 1.7, rng.exponential(.16 if glass else .11)
        f = (2300 + 7800 * (1 - size)) if glass else (900 + 4600 * (1 - size))
        ring = (.035 if glass else .014) * (.4 + size)
        pieces.append((at + .008, modes(.2, [[f, ring, 1], [f * 1.57, ring * .7, .6], [f * 2.31, ring * .45, .3]], .04), (.12 + .55 * size) * np.exp(-at * 1.8)))
    dance = []
    for _ in range(3):
        f, at, gap = rng.uniform(3000, 6500) if glass else rng.uniform(1500, 3400), rng.uniform(.25, .55), rng.uniform(.07, .11)
        for k in range(9):
            dance.append((at, modes(.08, [[f, .02, 1], [f * 1.6, .012, .5]], .01), .22 * .8 ** k))
            at += gap
            gap *= .8
    low = thud(False) if not glass else modes(.2, [[240, .02, 1]])
    return hall(mix(s, (0, crack, 1), (0, low, .5), *pieces, *dance), .6, .22)


def screen():
    """A flat screen gives: a dull crunch behind plastic, and a few crumbs."""
    crumbs = grains(.6, 260, 1800, 9000, .0022, swell(.6, .01, .55, 3))
    return hall(mix(1, (0, hit('plastic'), .8), (.003, band(white(.09), 700, 7500) * decay(.09, .014), 1.3), (.02, crumbs, 1.1), (.05, hit('glass'), .2)), .5, .2)


def shard(glass):
    f, r = (rng.uniform(3000, 7200), .034) if glass else (rng.uniform(1700, 3900), .013)
    one = lambda g: modes(.14, [[f, r, 1], [f * 1.58, r * .7, .55], [f * 2.34, r * .4, .3]], .02) * g
    at = rng.uniform(.045, .08)
    return mix(.4, (0, one(1), 1), (at, one(.5), 1), (at * 1.7, one(.22), 1))


def crunch():
    """A shoe on broken glass."""
    return mix(.4, (0, grains(.24, 420, 2200, 11000, .0016, swell(.24, .03, .18)), 1), (.02, band(white(.2), 1500, 8000) * swell(.2, .03, .15) * slow(.2, 90, 0, 1), .35), (.05, shard(True), .3), (.13, shard(True), .16))


def grab():
    return mix(.3, (0, band(white(.16), 500, 3800) * swell(.16, .04, .11) * slow(.16, 45, .3, 1), .5), (.05, modes(.12, [[190, .02, 1], [420, .014, .6], [980, .007, .3]], .06), .6))


def whoosh():
    s = rng.uniform(.26, .36)
    f = np.interp(time_of(s), [0, s * .45, s], [260, 900, 380])
    return (band(white(s), 250, 1600) + band(white(s), None, 200) * np.sin(2 * np.pi * np.cumsum(f) / SR) * 2) * swell(s, s * .4, s * .5, 1.6)


def castors():
    """Five twin wheels on carpet: a dull rumble that stumbles over the loops."""
    s = 5
    x = band(white(s), 70, 420) * (.6 + .4 * slow(s, 9)) + .5 * band(white(s), 500, 2400) * slow(s, 24, .1, 1) ** 2
    for _ in range(46):
        i, k = n_of(rng.uniform(0, s - .1)), modes(.08, PLASTIC, .12) * rng.uniform(.1, .6)
        x[i:i + len(k)] += k
    return around(s, x)


def scrape():
    """A foot of metal or clay that is dragged over the floor."""
    s = 4
    return around(s, creak(s, 46, 58, [[240, .02, 1], [530, .015, .8], [1180, .009, .5]], .3) * .5 + band(white(s), 300, 2600) * slow(s, 30, .2, 1))


# ---------------------------------------------------------------- small things
def tap_key():
    v = rng.uniform(.9, 1.12)
    return mix(.16, (0, modes(.06, [[290 * v, .01, .8], [1650 * v, .005, .8], [3400 * v, .003, .5]]) + band(white(.06), 2500, 9000) * decay(.06, .002) * .5, 1), (rng.uniform(.06, .085), modes(.05, [[380 * v, .007, .6], [2500 * v, .003, .35]]), .5))


def keypad():
    t = time_of(.11)
    return mix(.2, (0, modes(.06, PLASTIC, .05), .7), (.018, (np.sin(2 * np.pi * 1960 * t) + .25 * np.sin(2 * np.pi * 3920 * t)) * swell(.11, .004, .03, 1), .32))


def bell(seconds, freq, tau):
    return modes(seconds, [[freq, tau, 1], [freq * 2.005, tau * .6, .3], [freq * 3.93, tau * .28, .25], [freq * 6.3, tau * .12, .08]])


def chime(*notes):
    return hall(mix(.9 + .1 * len(notes), *[(i * .095, bell(.8, f, .24), .8) for i, f in enumerate(notes)]), .4, .2)


def refuse():
    return mix(.5, (0, modes(.2, [[207, .05, .8], [415, .045, 1], [830, .025, .35]]), 1), (.13, modes(.3, [[175, .07, .8], [349, .06, 1], [698, .03, .35]]), 1))


def paper():
    return band(grains(.42, 1500, 1400, 11000, .0018, swell(.42, .1, .25) * slow(.42, 30, .1, 1)), 900) + band(white(.42), 1800, 7000) * swell(.42, .08, .3) * .04


def rustle():
    """A foot that pushes loose sheets over the floor."""
    s = rng.uniform(.34, .5)
    slide = band(white(s), 900, 5200) * swell(s, .06, s - .1) * slow(s, 24, .1, 1)
    return mix(s + .1, (0, grains(s, 1100, 1300, 9500, .002, swell(s, .05, s - .08) * slow(s, 18, .1, 1)), 1), (0, slide, .16), (.02, band(white(.2), 200, 900) * swell(.2, .03, .16), .12))


def whirl():
    """Hundreds of sheets rise, circle and land: gusts of air, flutter, and in the end a patter of stacks."""
    s = 7.4
    t = time_of(s)
    rise, land = np.clip(t / 1.1, 0, 1) ** 1.5 * np.clip((5.9 - t) / 2.2, 0, 1), np.exp(-((t - 5.1) / .85) ** 2)
    gust = sum(band(white(s), lo, hi) * (.5 + .5 * np.sin(2 * np.pi * (f + .16 * t) * t + k)) * g for k, (lo, hi, f, g) in enumerate(((140, 520, .55, .5), (380, 1500, .72, .4), (1100, 4200, .9, .22))))
    flap = np.zeros(n_of(s))
    for at in np.sort(rng.beta(2, 2.2, 260)) * 5.4 + .15:
        beat, n = rng.uniform(17, 34), rng.integers(2, 7)
        for k in range(n):
            x = band(white(.035), 700, 6000) * decay(.035, .007, .003)
            i = n_of(at + k / beat)
            if i + len(x) < len(flap):
                flap[i:i + len(x)] += x * rng.uniform(.15, 1) * (1 - k / n)
    stacks = np.zeros(n_of(s))
    for at in np.clip(rng.normal(5.1, .6, 90), 0, s - .2):
        x = modes(.12, [[rng.uniform(150, 260), .02, .8], [rng.uniform(420, 700), .01, .4]]) + band(white(.12), 900, 6500) * decay(.12, .012, .002) * .7
        i = n_of(at)
        m = min(len(x), len(stacks) - i)
        stacks[i:i + m] += x[:m] * rng.uniform(.2, 1)
    rustling = grains(s, 900, 1500, 10000, .002, rise * .9 + land * .5)
    return hall(gust * rise * .55 + flap * (rise * .7 + .1) + stacks * .5 + rustling * .8, .7, .22)


def reveal():
    """The moment when everything is clear: strings swell from a fifth into an open chord, bells on top."""
    s = 5.2
    t = time_of(s)
    chord = np.zeros(n_of(s))
    for start, freq, g in ((0, 98, .9), (0, 146.8, .8), (.5, 196, .8), (.9, 247, .7), (1.25, 293.7, .65), (1.6, 392, .5), (1.9, 493.9, .34), (2.1, 587.3, .22)):
        e = np.clip((t - start) / 1.5, 0, 1) ** 2 * np.clip((s - t) / 2.2, 0, 1) ** 1.4
        for detune in (-.0035, .0005, .0042):
            f = freq * (1 + detune + .0022 * np.sin(2 * np.pi * 5.1 * t + freq))
            chord += sum(tone(f * h, rng.uniform(0, 6)) / h ** 1.55 for h in range(1, 7) if freq * h < 5200) * e * g / 3
    bells = [(1.9 + i * .13, bell(2.4, f, .7), .1) for i, f in enumerate((784, 988, 1175, 1568))]
    return hall(mix(s, (0, band(chord, 70, 5200), .3), *bells), 1.8, .5)


def safe_open():
    """Bolts draw back one after the other, the wheel turns, and a heavy little door swings open."""
    bolts = [(i * .13, mix(.5, (0, modes(.5, STEEL, .03), .8), (.004, modes(.2, FITTING, .05), .8), (0, modes(.3, [[74, .05, 1.4]]), 1)), 1 - i * .1) for i in range(4)]
    wheel = band(grains(.6, 260, 900, 6000, .0016), 700) * 1.3
    hinge = creak(.9, 26, 15, [[310, .07, 1], [690, .05, .6], [1370, .03, .3]], .08)
    return hall(mix(2.4, *bolts, (.6, wheel, .5), (.95, hinge, .13), (1.75, modes(.5, [[61, .09, 1.2], *STEEL], .02), .35)), .6, .25)


def hiss():
    """Compressed air leaves a valve."""
    s = rng.uniform(.35, .5)
    return hall(mix(1, (0, modes(.1, FITTING, .02), .35), (.004, band(white(s), 1800, 11000) * decay(s, s * .28, .006), .9)), .9, .3)


def pusher():
    """The arm of the sorting line: valve, piston, padded plate against cardboard, and the way back."""
    return hall(mix(1.3, (0, band(white(.16), 1500, 9000) * decay(.16, .04, .003), .6), (.05, band(white(.2), 200, 1200) * swell(.2, .06, .12), .5), (.17, modes(.25, [[118, .035, 1.2], [274, .022, .7], [610, .012, .3]], .02), 1), (.62, band(white(.3), 1400, 8000) * decay(.3, .08, .01), .35), (.8, modes(.12, STEEL, .02), .16)), .9, .28)


def parcel():
    """A cardboard box drops into a bin and settles."""
    v = rng.uniform(.88, 1.14)
    box = modes(.3, [[92 * v, .05, .9], [187 * v, .034, .9], [342 * v, .024, .9], [780 * v, .012, .5]], .03) + band(white(.3), 300, 3800) * decay(.3, .022, .002) * .8
    return hall(mix(.9, (0, box, 1), (rng.uniform(.13, .19), box, .28), (.05, band(white(.3), 900, 5000) * swell(.3, .04, .2) * slow(.3, 50, .2, 1), .1)), .9, .28)


def tick():
    return mix(.2, (0, modes(.1, [[2100, .007, 1], [3650, .005, .6], [880, .012, .4]], .01), 1), (0, band(white(.03), 2000, 9000) * decay(.03, .0015), .4))


def jingle():
    hits = []
    for _ in range(26):
        f = rng.uniform(2600, 7200)
        hits.append((abs(rng.normal(.3, .22)), modes(.3, [[f, .06, 1], [f * 1.52, .045, .6], [f * 2.27, .03, .35]]), rng.uniform(.1, .6)))
    return hall(mix(1, *hits), .4, .12)


def chair():
    spring = creak(.5, 60, 26, [[420, .03, 1], [880, .02, .6], [1900, .012, .3]], .2)
    cloth = band(white(.5), 400, 3800) * swell(.5, .1, .35) * slow(.5, 18, .2, 1)
    return mix(.8, (0, cloth, .16), (.05, modes(.2, [[92, .04, 1]]), .5), (.08, spring, .3), (.3, band(white(.4), 2400, 7000) * swell(.4, .05, .3), .04))


def phone():
    """Two bursts of an electronic desk phone, through its small speaker, in a large carpeted room."""
    t = time_of(.42)
    ring = np.where(np.sin(2 * np.pi * 21 * t) > 0, 1.0, 0.0)
    ring = np.convolve(ring, np.ones(90) / 90, 'same')
    x = (tone(np.full(len(t), 1046.0)) + .4 * tone(np.full(len(t), 3138.0))) * ring + (tone(np.full(len(t), 1318.0)) + .4 * tone(np.full(len(t), 3954.0))) * (1 - ring)
    x = band(np.tanh(x * 1.4), 600, 4600) * swell(.42, .012, .05, 1)
    return hall(mix(1.15, (0, x, 1), (.56, x, 1), (.02, modes(.4, [[410, .05, 1]]), .05)), .7, .3)


def pickup_phone():
    return mix(.6, (0, modes(.1, PLASTIC, .05), .8), (.05, modes(.15, PLASTIC, .05), .5), (.2, band(white(.35), 500, 3400) * swell(.35, .03, .2), .05))


def coffee():
    t = time_of(1.7)
    motor = (tone(96 + 8 * slow(1.7, 6)) + .6 * tone(192 + 12 * slow(1.7, 6)) + .4 * band(white(1.7), 700, 5200)) * swell(1.7, .12, .18) * (.7 + .3 * np.sin(2 * np.pi * 31 * t))
    beans = grains(1.7, 130, 800, 6000, .005) * swell(1.7, .05, .7)
    t = time_of(3.6)
    pump = (np.sin(2 * np.pi * 50 * t) + .6 * np.sin(2 * np.pi * 100 * t) + .4 * np.sin(2 * np.pi * 200 * t) + .25 * band(white(3.6), 200, 1800)) * swell(3.6, .2, .3)
    pour = bubbles(3.4, 420, (.0008, .0035), .2) * 2 + band(white(3.4), 1600, 7000) * .07
    return hall(mix(6.6, (0, modes(.1, PLASTIC), .6), (.15, motor, .4), (.15, beans, .5), (2.1, pump, .2), (2.5, pour * swell(3.4, .3, .8), .6), (5.7, band(white(.8), 2500, 9500) * swell(.8, .02, .7), .22), (6.4, modes(.1, PLASTIC), .5)), .5, .18)


def printer():
    t = time_of(3.4)
    whine = sum(g * tone(np.interp(t, [0, .5, 2.9, 3.4], [90 * k, 310 * k, 310 * k, 70 * k])) for k, g in ((1, 1), (2, .5), (3.02, .4), (5, .22))) * swell(3.4, .3, .4)
    roll = band(white(3.4), 500, 3500) * (.35 + .65 * (np.sin(2 * np.pi * 7.5 * t) > 0)) * swell(3.4, .4, .4)
    clicks = [(.3 + i * .267, modes(.08, PLASTIC, .06), .5) for i in range(11)]
    return hall(mix(4.4, (0, modes(.15, PLASTIC), .9), (.15, whine, .12), (.2, roll, .12), *clicks, (3.5, band(white(.3), 1200, 8000) * swell(.3, .05, .2), .35), (3.75, modes(.2, [[190, .03, 1], *PLASTIC]), 1), (4.0, bell(.35, 1568, .12), .3)), .5, .2)


# ---------------------------------------------------------------- the robot
def servo(seconds, *pitch):
    t = time_of(seconds)
    f = np.interp(t / seconds, np.linspace(0, 1, len(pitch)), pitch)
    motor = tone(f) + .45 * tone(f * 2.01) + .3 * tone(f * 5.02) + .16 * tone(f * 11.04)
    gears = band(white(seconds), 1400, 5200) * (.5 + .5 * np.sin(2 * np.pi * np.cumsum(f / 6) / SR))
    return (motor * .4 + gears * .22) * swell(seconds, .05, .12, 1)


def robot_move():
    return mix(.62, (0, servo(.55, 190, 345, 350, 210), .8), (.02, band(white(.55), 90, 700) * swell(.55, .1, .2), .16), (.53, modes(.08, PLASTIC, .05), .25))


def robot_turn():
    return mix(.45, (0, servo(.36, 420, 560, 430), .7), (.35, modes(.08, PLASTIC, .05), .3))


def voice(*notes):
    """The robot speaks in short glides with a soft, round timbre."""
    parts, at = [], 0
    for a, b, length in notes:
        f = np.geomspace(a, b, n_of(length)) * (1 + .006 * np.sin(2 * np.pi * 23 * time_of(length)))
        parts.append((at, (tone(f) + .35 * tone(f * 2) + .12 * tone(f * 3)) * swell(length, .015, length * .45), .7))
        at += length * .85
    return hall(mix(at + .2, *parts), .3, .16)


def crash():
    carton = band(white(.5), 80, 900) * decay(.5, .04) + modes(.5, [[112, .06, 1.4], [205, .04, .8], [390, .025, .4]])
    return hall(mix(1, (0, modes(.2, PLASTIC, .03), .9), (.005, carton, .9), (.14, carton, .3), (.12, voice((520, 210, .34)), .4)), .5, .22)


# ---------------------------------------------------------------- the hero
def breath(seconds, inward, effort=1.0):
    air = white(seconds)
    if inward:
        x = band(air, 900, 2100) + .8 * band(air, 2300, 3600) + .35 * band(air, 4200, 8000)
        env = swell(seconds, seconds * .45, seconds * .3)
    else:
        x = band(air, 350, 900) * 1.1 + .7 * band(air, 1000, 1900) + .22 * band(air, 2400, 4200)
        env = swell(seconds, seconds * .16, seconds * .75)
    return x * env * slow(seconds, 26, .65, 1) * effort


def gasp():
    drops = bubbles(1.2, np.interp(time_of(1.2), [0, .1, 1.2], [900, 500, 10]), (.0008, .004))
    return hall(mix(2.6, (0, drops, 1.4), (.06, breath(.62, True, 1.5), .5), (.78, breath(.7, False, 1.1), .4), (1.5, breath(.42, True), .34), (1.96, breath(.6, False), .28)), 1.2, .3)


def pant():
    return hall(mix(1.35, (0, breath(.45, True), .4), (.52, breath(.75, False), .34)), 1.2, .22)


def whistle(*notes, beat=.3):
    """A person whistling to themselves: sine with a breathy edge, sliding pitch, vibrato on long notes. (semitones above a', beats)"""
    total = sum(b for _, b in notes) * beat + .2
    n = n_of(total)
    pitch, level, at = np.zeros(n), np.zeros(n), 0.0
    last = notes[0][0]
    for s, b in notes:
        i, m = n_of(at), n_of(b * beat)
        m = min(m, n - i)
        if s is None:
            pitch[i:i + m] = last
        else:
            t = np.arange(m) / SR
            glide = np.clip(t / .055, 0, 1)
            vibrato = .22 * np.clip((t - .18) / .3, 0, 1) * np.sin(2 * np.pi * 5.4 * t)
            pitch[i:i + m] = last + (s - last) * np.sin(glide * np.pi / 2) ** 2 + vibrato
            hold = b * beat
            level[i:i + m] = np.clip(t / .035, 0, 1) * np.clip((hold - t) / .07, 0, 1) * (.75 + .25 * np.exp(-t / .3))
            last = s
        at += b * beat
    level = np.convolve(level, np.hanning(900) / np.hanning(900).sum(), 'same') * slow(total, 7, .82, 1)[:n]
    f = 880 * 2 ** ((pitch + slow(total, 5, -.09, .09)[:n]) / 12)
    phase = 2 * np.pi * np.cumsum(f) / SR
    # Breath is noise that was filtered around the note: noise bands moved up to the pitch.
    hiss = band(white(total), None, 260)[:n] * np.sin(phase) * 2.6 + band(white(total), 2200, 6500)[:n] * .05
    return hall(level * (np.sin(phase) + .05 * np.sin(2 * phase) + .015 * np.sin(3 * phase)) + level ** .7 * hiss * .22, .8, .28)


# Tunes written for this game.
TUNES = [
    [(3, 1), (7, 1), (5, 1.5), (3, .5), (0, 1), (3, 2), (None, .6), (3, 1), (7, 1), (10, 1.5), (8, .5), (7, 1), (5, 2.4), (None, .5), (8, 1), (7, .5), (5, .5), (3, 1), (2, 1), (-2, 1), (0, 1), (3, 3)],
    [(0, .5), (4, .5), (7, 1.5), (9, .5), (7, 1), (4, 1.5), (None, .5), (2, .5), (5, .5), (9, 1.5), (7, .5), (5, 1), (2, 1.6), (None, .5), (4, .5), (7, .5), (11, 1.5), (9, .5), (7, .5), (6, .5), (7, 2.8)],
    [(7, 1.5), (5, .5), (3, 1), (5, 1), (0, 2.2), (None, .4), (3, 1.5), (5, .5), (7, 1), (3, 1), (-2, 2.2), (None, .4), (0, .75), (3, .75), (7, .5), (8, 1), (5, 1), (3, 3)],
]


# ---------------------------------------------------------------- water and metal
def splash(size):
    length = .7 + size * .9
    t = time_of(length)
    slap = band(white(length), 180, 2400) * decay(length, .035 + .04 * size, .004)
    spray = band(white(length), 2200, 10000) * swell(length, .03, length * .9, 3) * .16
    drops = bubbles(length, np.interp(t, [0, .05, .25, length], [500, 2600, 900, 0]) * (.4 + size), (.0007, .005 + .009 * size), .25)
    return hall(mix(length, (0, slap, .5 * (.5 + size)), (.01, spray, .9), (.015, drops, 2.2)), 1.4, .3)


def stroke():
    sweep = band(white(.8), 300, 1700) * swell(.8, .3, .45) * slow(.8, 14, .4, 1)
    return hall(mix(1, (0, sweep, .2), (.12, bubbles(.8, 600, (.0012, .009), .3) * swell(.8, .2, .5), 2)), 1.3, .28)


def dive():
    """The head goes under: a slap, then the treble closes and big bubbles pass the ears."""
    t = time_of(2.2)
    open_ear = band(white(2.2), 900, 9000) * np.exp(-t / .05) * .6
    closing = band(white(2.2), 60, 420) * swell(2.2, .05, 2) * .55
    passing = bubbles(2.2, np.interp(t, [0, .12, .9, 2.2], [500, 520, 130, 10]), (.004, .02), .35, 1.2)
    return mix(2.2, (0, open_ear, .8), (0, modes(.5, [[58, .12, 1]]), .9), (.02, closing, .9), (.04, band(passing, None, 1500), 1.5))


def surface():
    t = time_of(1.5)
    run = band(white(1.5), 1300, 8500) * np.interp(t, [0, .06, .35, 1.5], [0, .5, .16, 0]) * slow(1.5, 40, .3, 1)
    return hall(mix(1.5, (0, band(white(.2), 250, 2600) * decay(.2, .04, .01), .7), (.01, run, .7), (.03, bubbles(1.4, np.interp(time_of(1.4), [0, .1, 1.4], [2400, 1200, 30]), (.0007, .006)), 2.4)), 1.3, .3)


def knock():
    """Something light and hollow bumps against the wall and rocks on the water."""
    v = rng.uniform(.8, 1.3)
    body = modes(.3, [[138 * v, .05, 1], [287 * v, .035, .7], [544 * v, .02, .4], [1190 * v, .01, .15]])
    return hall(mix(1, (0, body, .9), (.21, body, .3), (.03, bubbles(.8, 260, (.002, .008)), 1.2)), 1.5, .4)


def drip():
    r = rng.uniform(.0011, .0026)
    f = 3.26 / r
    t = time_of(.12)
    plink = np.exp(-t * f * .016) * np.sin(2 * np.pi * f * (1 + 1.7 * t) * t) * np.minimum(1, t / .0008)
    return hall(mix(.2, (0, band(white(.02), 2500) * decay(.02, .0015), .12), (.006, plink, 1)), 1.7, .5)


def groan(low):
    return hall(creak(rng.uniform(1.1, 1.7), rng.uniform(14, 24) * low, rng.uniform(26, 48) * low, STEEL, .09), 1.8, .55)


def burst():
    """The door gives way: the bolt snaps, the leaf hits the wall, the flight of stairs empties itself into the office."""
    length = 9.5
    t = time_of(length)
    snap = mix(1, (0, modes(.6, STEEL, .01), 1), (0, band(white(.3), 1000, 9000) * decay(.3, .02), .9), (.015, modes(.5, FITTING, .04), .7))
    slam = modes(1.4, [[41, .3, 2], [66, .22, 1.4], *STEEL]) + band(white(1.4), 30, 400) * decay(1.4, .12)
    flow = np.interp(t, [0, .12, .55, 2.6, 5.2, length], [0, .55, 1, .85, .3, 0])
    wall = band(white(length), 35, 190) * 1.3 + band(white(length), 190, 900) * .9 * slow(length, 9, .6, 1) + band(white(length), 900, 3600) * .42 * slow(length, 13, .45, 1) + band(white(length), 3600, 11000) * .14 * slow(length, 18, .3, 1)
    chunks = bubbles(length, flow * 1500, (.0025, .03), .25, 1.3)
    wash = band(white(length), 500, 2600) * (.5 + .5 * np.sin(2 * np.pi * .62 * t)) ** 2 * np.interp(t, [0, 2.5, 4.5, length], [0, 0, .5, 0])
    thumps = [(rng.uniform(.6, 3.6), modes(.5, [[rng.uniform(55, 110), .08, 1], [rng.uniform(150, 260), .05, .6]]), rng.uniform(.3, .8)) for _ in range(9)]
    return hall(mix(length, (0, snap, 1), (.3, slam, 1.1), (.02, wall * flow, .5), (.1, chunks, 1.7), (0, wash, .3), *thumps), 1.1, .25, 80, 4000)


# ---------------------------------------------------------------- weather
def thunder(near):
    length = 8.5 if near else 7
    t = time_of(length)
    roll = np.zeros(len(t))
    for _ in range(26):
        at = rng.exponential(1.5) if near else .2 + rng.exponential(1.9)
        if at < length - 1:
            m = length - at
            roll[n_of(at):n_of(at) + n_of(m)] += (band(white(m), 22, rng.uniform(70, 260)) * decay(m, rng.uniform(.25, .9), .03))[:len(roll) - n_of(at)] * rng.uniform(.3, 1)
    crack = band(white(length), 300, 7000) * (np.exp(-t / .05) + .5 * np.exp(-np.abs(t - .13) / .03) + .6 * np.exp(-np.abs(t - .3) / .06)) * slow(length, 120, .2, 1)
    return hall(mix(length, (0, roll * np.interp(t, [0, length * .7, length], [1, .7, 0]), 1), (0, crack, .75 if near else 0)), 1.5, .3, 40, 1800)


def alarm():
    t = time_of(5.6)
    f = np.where((t * 1.7) % 1 < .5, 790.0, 985.0)
    x = band(np.tanh(2 * tone(f)), 500, 2400) * (np.minimum(1, ((t * 1.7) % .5) / .02)) * swell(5.6, .4, 1.4)
    return hall(x, 2.2, 1.4, 200, 1500)


# ---------------------------------------------------------------- loops
def ripple(seconds, rate, size, loud):
    x = bubbles(seconds + .4, rate, size, .2)
    return around(seconds, x) * loud


def flood():
    s = 18
    body = steady(s, lambda f: (f / 80) / (1 + (f / 90) ** 2.6)) * .1 + steady(s, lambda f: np.exp(-(np.log(f / 560)) ** 2 / .5)) * .022
    t = time_of(s)
    lap = sum(np.maximum(0, np.sin(2 * np.pi * whole(s, r) * t + p)) ** 5 for r, p in ((.31, 0), (.43, 2), (.22, 4)))
    laps = around(s, bubbles(s, lap * 210, (.0016, .01), .2)) * 1.1 + steady(s, lambda f: np.exp(-(np.log(f / 900)) ** 2 / .7)) * lap * .03
    hum = .012 * np.sin(2 * np.pi * 50 * t) + .006 * np.sin(2 * np.pi * 100 * t)
    return around(s, hall(body + laps, 1.6, .45)) + hum


def under():
    s = 10
    t = time_of(s)
    return steady(s, lambda f: (f / 45) / (1 + (f / 60) ** 3.2)) * .3 * (.8 + .2 * np.sin(2 * np.pi * whole(s, .5) * t)) + around(s, band(bubbles(s, 22, (.004, .016), .3, 1.2), None, 900)) * 1.6


def air(s=22):
    """Air conditioning of an office after hours, with the hum of the server room behind the wall."""
    t = time_of(s)
    duct = steady(s, lambda f: (f / 60) / (1 + (f / 75) ** 2.3)) * (.9 + .1 * np.sin(2 * np.pi * whole(s, .13) * t))
    vent = steady(s, lambda f: np.exp(-(np.log(f / 1500)) ** 2 / 1.1))
    racks = sum(g * np.sin(2 * np.pi * whole(s, f) * t + f) for f, g in ((50, .5), (100, 1), (150, .4), (237, .35), (474, .22), (711, .1)))
    leaves = steady(s, lambda f: np.exp(-(np.log(f / 4200)) ** 2 / .5)) * np.clip(np.sin(2 * np.pi * whole(s, .09) * t) * np.sin(2 * np.pi * whole(s, .23) * t + 1), 0, 1) ** 1.5
    room = steady(s, lambda f: np.exp(-(np.log(f / 480)) ** 2 / .6)) * (.85 + .15 * np.sin(2 * np.pi * whole(s, .18) * t + 2))
    return duct * .035 + room * .03 + vent * .018 + racks * .006 + leaves * .016


def shaft():
    s = 14
    t = time_of(s)
    return steady(s, lambda f: (f / 50) / (1 + (f / 58) ** 2.5)) * .035 * (.8 + .2 * np.sin(2 * np.pi * whole(s, .2) * t)) + steady(s, lambda f: np.exp(-(np.log(f / 340)) ** 2 / .05)) * .035 * (.5 + .5 * np.sin(2 * np.pi * whole(s, .14) * t)) + steady(s, lambda f: np.exp(-(np.log(f / 900)) ** 2 / .7)) * .022 + .006 * np.sin(2 * np.pi * 50 * t)


def fan():
    """A small computer fan that works a little too hard: blades, bearing and the air through the grille."""
    s = 8
    t = time_of(s)
    drift = 1.2 * np.sin(2 * np.pi * whole(s, .25) * t) + .7 * np.sin(2 * np.pi * whole(s, .63) * t)
    blades = sum(g * np.sin(2 * np.pi * whole(s, f) * t + k * drift) for k, (f, g) in enumerate(((73, .5), (511, 1), (1022, .45), (1533, .2), (2044, .12)), 1))
    grille = steady(s, lambda f: np.exp(-(np.log(f / 1900)) ** 2 / .8) + .5 * np.exp(-(np.log(f / 420)) ** 2 / .4))
    return blades * .035 + grille * .09 * (.93 + .07 * np.sin(2 * np.pi * whole(s, 1.4) * t))


def belt():
    """The sorting line: motor hum, rubber over rollers, and a seam that comes by once a second."""
    s = 8
    t = time_of(s)
    hum = sum(g * np.sin(2 * np.pi * whole(s, f) * t + .3 * np.sin(2 * np.pi * whole(s, .5) * t)) for f, g in ((50, .5), (100, 1), (200, .35), (287, .3), (574, .12)))
    rubber = steady(s, lambda f: np.exp(-(np.log(f / 620)) ** 2 / .9)) * (.8 + .2 * np.sin(2 * np.pi * whole(s, 7.5) * t))
    rollers = around(s, np.convolve(grains(s, 26, 300, 2600, .004), modes(.08, [[410, .014, 1], [980, .009, .6], [2150, .005, .3]])))
    seam = np.zeros(n_of(s) + n_of(.3))
    for k in range(8):
        beat = modes(.2, [[96, .03, 1], [233, .02, .6], [720, .01, .3]], .01)
        i = n_of(k)
        seam[i:i + len(beat)] += beat
    return hum * .05 + rubber * .1 + rollers * .12 + around(s, seam) * .16


def clock():
    """A mantel clock, half a second per beat; tick and tock differ."""
    s = 8
    x = np.zeros(n_of(s) + n_of(.3))
    for k in range(16):
        beat = mix(.28, (0, modes(.12, [[1750 - 260 * (k % 2), .009, 1], [2900 - 300 * (k % 2), .006, .6], [640, .016, .5]], .006), 1), (.011, modes(.1, [[1300, .006, .4]]), .6), (0, modes(.2, [[212, .03, .25]]), 1))
        i = n_of(k * .5)
        x[i:i + len(beat)] += beat
    return around(s, x)


def tube():
    """Ballast of a ceiling light."""
    s = 4
    t = time_of(s)
    return sum(np.sin(2 * np.pi * f * t + f) / (1 + abs(f - 300) / 260) for f in range(100, 2600, 100)) * .04 + steady(s, lambda f: np.exp(-(np.log(f / 5200)) ** 2 / .2)) * .006


def rain():
    s = 16
    sheet = steady(s, lambda f: np.exp(-(np.log(f / 3400)) ** 2 / 1.5) + .6 * np.exp(-(np.log(f / 600)) ** 2 / .7)) * .07 + steady(s, lambda f: (f / 60) / (1 + (f / 70) ** 2.4)) * .05
    metal = around(s, np.convolve(grains(s, 95, 900, 8000, .002), modes(.05, [[1240, .012, 1], [2170, .009, .7], [3890, .006, .4]]))) * .12
    water = ripple(s, 340, (.0007, .0026), .85)
    return sheet + metal + water


# ---------------------------------------------------------------- the building and the world around it
def wind():
    """Air at the windows: gusts that come and go, a thin whistle in a joint, leaves outside."""
    s = 20
    t = time_of(s)
    gust = .5 + .5 * np.sin(2 * np.pi * whole(s, .1) * t) * np.sin(2 * np.pi * whole(s, .15) * t + 1)
    body = steady(s, lambda f: np.exp(-(np.log(f / 430)) ** 2 / .42))
    joint = steady(s, lambda f: np.exp(-(np.log(f / 980)) ** 2 / .012))
    leaves = steady(s, lambda f: np.exp(-(np.log(f / 3900)) ** 2 / .4))
    return body * (.35 + .65 * gust) * .1 + joint * gust ** 3 * .022 + leaves * (.2 + gust ** 2) * .035


def gust():
    """One long breath of wind that howls through a gap."""
    s = rng.uniform(4, 5.2)
    t = time_of(s)
    f = np.interp(t / s, [0, .35, .6, 1], [300, rng.uniform(430, 560), rng.uniform(380, 470), 280]) * (1 + .03 * slow(s, 3, -1, 1))
    howl = band(white(s), None, 34) * np.sin(2 * np.pi * np.cumsum(f) / SR) * 9 + band(white(s), None, 50) * np.sin(2 * np.pi * np.cumsum(f * 2.02) / SR) * 3
    return hall((howl * .5 + band(white(s), 250, 1600) * .5) * swell(s, s * .45, s * .5, 1.4), 1.6, .4)


def bird(kind):
    """Birds in the trees behind the windows."""
    def note(a, b, length, wobble=0.0, rate=30):
        n = time_of(length)
        f = np.linspace(a, b, len(n)) * (1 + wobble * np.sin(2 * np.pi * rate * n))
        return (tone(f) + .12 * tone(f * 2)) * swell(length, length * .2, length * .5, 1)
    v = rng.uniform(.94, 1.06)
    if kind == 0:
        parts = [(i * .19, note((4700 if i % 2 == 0 else 3650) * v, (4600 if i % 2 == 0 else 3560) * v, .12), .8) for i in range(6)]
    elif kind == 1:
        parts = [(sum(rng.uniform(.1, .2) for _ in range(i)), note(rng.uniform(3300, 4300) * v, rng.uniform(2700, 5200) * v, rng.uniform(.05, .09), .06, 70), rng.uniform(.4, 1)) for i in range(7)]
    elif kind == 2:
        parts = [(at, note(a * v, b * v, d, .012, 22), .8) for at, a, b, d in ((0, 2050, 2250, .22), (.27, 2600, 2300, .16), (.47, 2300, 2320, .3), (.85, 3100, 3900, .1), (.98, 3800, 2900, .12))]
    else:
        parts = [(i * .075, note(5200 * v - i * 110, 4500 * v - i * 110, .05), .5 + .05 * i) for i in range(12)]
    return hall(mix(1.7, *parts), 1.1, .3, 900, 9000)


def siren():
    """Far away in the city, and nobody answers."""
    s = 9
    t = time_of(s)
    f = 610 + 230 * np.sin(2 * np.pi * .21 * t - 1.4)
    return hall(band(np.tanh(1.5 * tone(f)), 350, 1500) * swell(s, 2.4, 3.4, 1.4), 2.6, 1.1, 200, 1600)


def pour():
    """Water that finds its way down the steps."""
    s = 12
    t = time_of(s)
    run = steady(s, lambda f: np.exp(-(np.log(f / 1500)) ** 2 / .9)) * (.75 + .25 * np.sin(2 * np.pi * whole(s, .4) * t))
    return around(s, hall(ripple(s, 620, (.0009, .0065), .9), .9, .35)) + run * .035


def pipe():
    """A pipe in the wall knocks, then something runs down in it."""
    v = rng.uniform(.88, 1.14)
    tap = modes(.7, [[214 * v, .16, 1], [530 * v, .12, .8], [917 * v, .08, .5], [1610 * v, .05, .3]])
    gurgle = band(bubbles(1.8, 60, (.003, .011), .4, 1.2) * swell(1.8, .5, 1), 120, 1100)
    return hall(mix(3, (0, tap, .8), (rng.uniform(.18, .26), tap, .45), (rng.uniform(.44, .6), tap, .2), (.8, gurgle, 1.6)), 1, .35)


def cooler():
    """Air rises in the water bottle."""
    glugs = []
    for i in range(int(rng.integers(3, 6))):
        t = time_of(.2)
        f = rng.uniform(210, 290) * (1 + 1.1 * t / .2)
        glugs.append((i * rng.uniform(.15, .19), (tone(f) + .5 * tone(f * 2.1) + .2 * tone(f * 3.3)) * swell(.2, .02, .15, 1.5), rng.uniform(.5, 1)))
    return hall(mix(1.4, *glugs, (.05, bubbles(1.1, 90, (.0015, .005)), .7)), .5, .2)


def radiator():
    """Warm metal stretches."""
    v = rng.uniform(.85, 1.2)
    return hall(mix(1.4, *[(at + rng.uniform(0, .06), modes(.25, [[640 * v, .05, .8], [1430 * v, .04, 1], [2760 * v, .02, .5]], .02), g) for at, g in ((0, 1), (.21, .5), (.62, .7))]), .7, .25)


def beep(high):
    n = time_of(.075)
    pip = (np.sin(2 * np.pi * high * n) + .2 * np.sin(2 * np.pi * high * 3 * n)) * swell(.075, .003, .02, 1)
    return hall(mix(.3, (0, pip, 1), (.11, pip, .8)), .7, .22, 400, 7000)


def tube_rush():
    """A carrier shoots through a glass tube over the head."""
    s = rng.uniform(1, 1.25)
    t = time_of(s)
    f = np.interp(t / s, [0, .45, 1], [420, 1500, 560])
    air_ = band(white(s), None, 260) * np.sin(2 * np.pi * np.cumsum(f) / SR) * 2.4 + band(white(s), 900, 6000) * .35
    felt = band(white(s), 120, 700) * (.6 + .4 * np.sin(2 * np.pi * 31 * t))
    joints = [(s * k, modes(.12, [[1240, .02, .6], [2480, .014, .5], [410, .02, .8]], .03), .5) for k in (.3, .52, .7)]
    return hall(mix(s + .3, (0, (air_ + felt * .5) * swell(s, s * .4, s * .45, 1.3), 1), *joints), .8, .25)


def grille():
    """The roller grille winds up: motor, slats over the guide, and the stop at the top."""
    s = 2.9
    t = time_of(s)
    motor = (tone(np.interp(t, [0, .3, 2.6, s], [40, 98, 104, 60])) + .6 * tone(np.interp(t, [0, .3, 2.6, s], [80, 196, 208, 120])) + .3 * band(white(s), 500, 2600)) * swell(s, .2, .25, 1)
    slats = [(.12 + k * .083 + rng.uniform(0, .012), modes(.16, [[430, .03, .8], [1130, .024, 1], [2240, .016, .7], [3900, .01, .4]], .05), rng.uniform(.4, .9)) for k in range(29)]
    return hall(mix(s + .6, (0, motor, .16), *slats, (2.62, modes(.6, STEEL, .02), .9), (2.64, modes(.3, FITTING, .05), .5)), 1.3, .35)


def debris():
    """Rubble slides somewhere in the ruins."""
    s = rng.uniform(2, 2.8)
    stones = [(abs(rng.normal(.5, .5)), modes(.2, [[rng.uniform(140, 320), .02, 1], [rng.uniform(600, 1500), .009, .7], [rng.uniform(1800, 3600), .005, .4]]), rng.uniform(.1, 1)) for _ in range(34)]
    return hall(mix(s, *stones, (.1, grains(s - .2, 420, 500, 6000, .004, swell(s - .2, .3, s * .7, 1.5)), 1)), 1.4, .45, 150, 4000)


def spark():
    """A torn cable strikes an arc."""
    s = rng.uniform(.35, .6)
    n = n_of(s)
    arc = np.zeros(n)
    for at in np.arange(0, s, .01):
        if rng.random() < .72:
            i, m = n_of(at + rng.uniform(0, .002)), n_of(.004)
            m = min(m, n - i)
            if m > 0:
                arc[i:i + m] += rng.standard_normal(m) * np.exp(-np.arange(m) / 50) * rng.uniform(.3, 1)
    return hall(mix(1.3, (0, band(arc, 900, 13000), 1), (.05, grains(1.1, 60, 2000, 9000, .003, swell(1.1, .05, .9, 2)), .7)), .6, .2)


def fire():
    """A car burns down: a low roar that flickers, crackling, now and then a pop."""
    s = 12
    t = time_of(s)
    flicker = .6 + .4 * np.sin(2 * np.pi * whole(s, 1.3) * t + np.sin(2 * np.pi * whole(s, .4) * t)) * np.sin(2 * np.pi * whole(s, .7) * t)
    roar = steady(s, lambda f: np.exp(-(np.log(f / 260)) ** 2 / .7)) * flicker * .07
    breath_ = steady(s, lambda f: np.exp(-(np.log(f / 1300)) ** 2 / .6)) * flicker ** 2 * .025
    pops = around(s, np.convolve(grains(s, 2.2, 200, 3000, .02), modes(.06, [[380, .012, 1], [900, .008, .6]])))
    return roar + breath_ + around(s, grains(s, 34, 900, 9000, .003)) * .9 + pops * .25


def press():
    """The printing press: a cam twice a second, rollers, and the paper that is drawn through."""
    s = 6
    t = time_of(s)
    x = np.zeros(n_of(s) + n_of(.4))
    for k in range(12):
        hit = mix(.35, (0, modes(.2, [[104, .03, 1.2], [246, .022, .8], [730, .012, .4], [1800, .006, .25]], .01), 1 if k % 2 == 0 else .6), (.12, band(white(.2), 1200, 7000) * swell(.2, .05, .13), .28))
        i = n_of(k * .5)
        x[i:i + len(hit)] += hit
    motor = sum(g * np.sin(2 * np.pi * whole(s, f) * t) for f, g in ((50, .4), (150, .6), (300, .35), (452, .2)))
    rollers = steady(s, lambda f: np.exp(-(np.log(f / 1100)) ** 2 / .8)) * (.7 + .3 * np.sin(2 * np.pi * 2 * t))
    return around(s, x) * .3 + motor * .05 + rollers * .07


def flaps():
    """A split-flap board turns: many small leaves fall one after the other."""
    s = 2
    x = np.zeros(n_of(s) + n_of(.2))
    for at in np.sort(rng.uniform(0, s, 150)):
        v = rng.uniform(.85, 1.2)
        leaf = mix(.06, (0, modes(.05, [[1250 * v, .006, 1], [2600 * v, .004, .7], [520 * v, .009, .5]], .008), 1), (0, band(white(.03), 1800, 8000) * decay(.03, .004), .5))
        i = n_of(at)
        x[i:i + len(leaf)] += leaf * rng.uniform(.4, 1)
    return around(s, x)


def clink():
    """A cup is set down on its saucer."""
    v = rng.uniform(.92, 1.12)
    cup = modes(.5, [[2350 * v, .07, 1], [3920 * v, .05, .7], [6100 * v, .03, .4], [1180 * v, .03, .3]], .01)
    return hall(mix(.9, (0, cup, 1), (rng.uniform(.07, .12), cup, .45), (rng.uniform(.17, .24), cup, .2)), .6, .2)


def heart():
    """What one hears when the air runs out."""
    beat = lambda f: modes(.3, [[f, .06, 1], [f * 2.1, .045, .8], [f * 4.6, .035, .7], [f * 7.3, .02, .4]])
    return mix(.75, (0, beat(58), 1), (.24, beat(50), .7))


def cloth():
    s = rng.uniform(.18, .26)
    return band(white(s), 600, 4200) * swell(s, s * .4, s * .5, 1.3) * slow(s, 40, .4, 1)


# ---------------------------------------------------------------- menus and pages
def ui_press():
    return mix(.12, (0, modes(.1, [[540, .016, 1], [1130, .011, .6], [2350, .006, .35]]), 1))


def ui_back():
    return mix(.16, (0, modes(.1, [[470, .018, 1], [940, .011, .5]]), .8), (.05, modes(.1, [[330, .022, 1], [690, .012, .4]]), 1))


def ui_two(a, b):
    return hall(mix(.4, (0, bell(.3, a, .07), .8), (.06, bell(.3, b, .1), 1)), .3, .12)


def ui_open():
    return hall(mix(.6, (0, paper(), .7), (.05, bell(.5, 440, .12), .3), (.12, bell(.4, 660, .12), .25)), .4, .15)


def ui_close():
    return hall(mix(.4, (0, paper()[:n_of(.3)], .6), (.12, modes(.12, [[210, .03, 1], [480, .016, .5]]), .7)), .3, .12)


def ui_send():
    s = .26
    f = np.linspace(500, 1900, n_of(s))
    return hall(mix(.4, (0, band(white(s), None, 400) * np.sin(2 * np.pi * np.cumsum(f) / SR) * swell(s, .15, .1, 1) * 2.2, 1), (.2, bell(.2, 1175, .05), .3)), .3, .12)


def ui_receive():
    note = lambda f: modes(.4, [[f, .11, 1], [f * 3.98, .03, .25], [f * 9.1, .01, .08]])
    return hall(mix(.6, (0, note(659), .9), (.11, note(880), 1)), .5, .2)


def ui_place():
    """A carrier is dropped into its tube."""
    return hall(mix(.45, (0, modes(.16, [[168, .03, 1.2], [355, .02, .8], [820, .01, .5]]), 1), (.03, band(white(.3), 300, 2200) * swell(.3, .03, .26, 2), .5)), .4, .16)


def ui_start():
    """The game begins: a deep swell under a rising shimmer."""
    s = 3.2
    t = time_of(s)
    low = sum(tone(np.full(len(t), f)) * g for f, g in ((73.4, 1), (110, .7), (146.8, .7), (220, .4))) * swell(s, .5, 2.4, 1.6)
    air_ = band(white(s), 600, 5200) * swell(s, 1.1, 1.8, 2) * .12
    return hall(mix(s, (0, low, .5), (0, air_, 1), *[(.35 + i * .16, bell(1.8, f, .5), .2) for i, f in enumerate((587, 880, 1175, 1760))]), 1.8, .45)


# ---------------------------------------------------------------- the radio
def note(name):
    return hertz(pitch(name))


def radio():
    """The little radio on the shelf of the print studio, tuned to a station that plays one of the hero's tunes."""
    beat, s = .4, 24
    chords = ('C3 G3 E4', 'A2 E3 C4', 'D3 A3 F4', 'G2 D3 B3')
    parts, at = [], 0.0
    for k in range(int(s / beat)):
        names = chords[(k // 4) % 4].split()
        parts.append((k * beat, modes(.5, [[note(names[0]) if k % 4 == 0 else note(names[1]), .16, 1], [2 * note(names[0]), .09, .4]]) if k % 2 == 0 else sum(modes(.3, [[note(n), .08, 1], [2 * note(n), .05, .4]]) for n in names[1:]) * .45, .8))
        parts.append((k * beat + beat / 2, band(white(.09), 5000, 11000) * decay(.09, .018, .002), .12))
    for semi, length in TUNES[1] + TUNES[1]:
        if semi is not None and at + length * beat < s:
            f = 440 * 2 ** (semi / 12)
            n = length * beat
            parts.append((at, (tone(np.full(n_of(n), f)) + .4 * tone(np.full(n_of(n), 2 * f)) + .25 * tone(np.full(n_of(n), 3 * f))) * swell(n, .02, n * .4, 1), .34))
        at += length * beat
    x = around(s, mix(s + 1, *parts))
    return band(np.tanh(band(x, 320, 3300) * 1.1), 280, 3600) + steady(s, lambda f: np.exp(-(np.log(f / 2600)) ** 2 / .5)) * .008


# ---------------------------------------------------------------- the list: file, name, variants, maker, loudness in LUFS
# One-shots are as loud as their loudest tenth of a second, loops as their loudest three seconds. The levels follow what
# a person expects of a game: speech and events up to -16, steps and hands about -22, the air of a place about -28.
LOOP, PIECE = 'loop', 'piece'
SOUNDS = [
    ('water', 'gasp', 1, gasp, -16), ('water', 'pant', 3, pant, -21), ('water', 'splash', 4, lambda: splash(.25), -18), ('water', 'plunge', 3, lambda: splash(1), -14),
    ('water', 'stroke', 4, stroke, -19), ('water', 'dive', 2, dive, -14), ('water', 'surface', 2, surface, -16), ('water', 'knock', 4, knock, -20), ('water', 'drip', 6, drip, -21),
    ('water', 'groan', 4, lambda: groan(1), -18), ('water', 'heart', 1, heart, -19), ('water', 'burst', 1, burst, -10),
    ('rooms', 'carpet', 10, step_carpet, -23), ('rooms', 'tile', 8, step_tile, -22), ('rooms', 'stone', 9, step_stone, -22), ('rooms', 'wood', 9, step_wood, -22), ('rooms', 'wet', 6, step_wet, -20), ('rooms', 'squelch', 6, squelch, -23), ('rooms', 'cloth', 4, cloth, -31),
    ('rooms', 'latch', 2, lambda: hall(latch(), .4, .2), -19), ('rooms', 'doorGlass', 2, door_glass, -17), ('rooms', 'doorWood', 2, door_wood, -17), ('rooms', 'doorHeavy', 2, door_heavy, -14), ('rooms', 'doorLocked', 1, door_locked, -17), ('rooms', 'unlock', 1, unlock, -17), ('rooms', 'grille', 1, grille, -17),
    *[('rooms', f'hit{stuff.capitalize()}', 5, lambda stuff=stuff: hit(stuff), level) for stuff, level in (('soft', -20), ('paper', -21), ('plastic', -19), ('wood', -19), ('metal', -19), ('ceramic', -20), ('glass', -20))],
    ('rooms', 'thudSoft', 4, lambda: thud(True), -18), ('rooms', 'thudHard', 4, lambda: thud(False), -18), ('rooms', 'clatter', 4, clatter, -16), ('rooms', 'breakGlass', 3, lambda: shatter('glass'), -14), ('rooms', 'breakCeramic', 3, lambda: shatter('ceramic'), -14), ('rooms', 'breakScreen', 2, screen, -15),
    ('rooms', 'shardGlass', 6, lambda: shard(True), -25), ('rooms', 'shardCeramic', 5, lambda: shard(False), -25), ('rooms', 'crunch', 5, crunch, -21), ('rooms', 'grab', 4, grab, -25), ('rooms', 'whoosh', 3, whoosh, -23),
    ('ui', 'type', 8, tap_key, -26), ('rooms', 'keypad', 3, keypad, -20), ('rooms', 'ok', 1, lambda: chime(784, 1175), -19), ('rooms', 'item', 1, lambda: chime(587, 784, 1175), -18), ('rooms', 'bad', 1, refuse, -18),
    ('rooms', 'paper', 3, paper, -22), ('rooms', 'rustle', 4, rustle, -24), ('rooms', 'whirl', 1, whirl, -16), ('rooms', 'reveal', 1, reveal, -16), ('rooms', 'safe', 1, safe_open, -15), ('rooms', 'tick', 2, tick, -27), ('rooms', 'hiss', 2, hiss, -23), ('rooms', 'pusher', 2, pusher, -19), ('rooms', 'parcel', 4, parcel, -19), ('rooms', 'keys', 2, jingle, -19), ('rooms', 'chair', 2, chair, -20), ('rooms', 'phone', 1, phone, -15), ('rooms', 'handset', 1, pickup_phone, -20),
    ('rooms', 'coffee', 1, coffee, -19), ('rooms', 'printer', 1, printer, -19), ('rooms', 'settle', 3, lambda: groan(.55), -22),
    ('rooms', 'robotMove', 3, robot_move, -21), ('rooms', 'robotTurn', 2, robot_turn, -21), ('rooms', 'robotHello', 1, lambda: voice((392, 587, .16), (587, 523, .1), (523, 880, .24)), -17),
    ('rooms', 'robotGoal', 1, lambda: voice((523, 659, .12), (659, 784, .12), (784, 1175, .3)), -17), ('rooms', 'robotCrash', 1, crash, -15), ('rooms', 'lift', 1, lambda: hall(mix(1.6, (0, bell(1.4, 880, .5), 1), (.32, bell(1.2, 659, .5), 1)), 1, .35), -19),
    ('rooms', 'whistle', 3, lambda tunes=iter(TUNES): whistle(*next(tunes)), -20), ('rooms', 'thunder', 3, lambda near=iter([True, True, False]): thunder(next(near)), -12), ('rooms', 'alarm', 1, alarm, -27), ('rooms', 'relay', 1, lambda: modes(.08, PLASTIC), -24),
    ('rooms', 'gust', 3, gust, -23), ('rooms', 'bird', 4, lambda kinds=iter(range(4)): bird(next(kinds)), -24), ('rooms', 'siren', 1, siren, -29), ('rooms', 'pipe', 3, pipe, -22), ('rooms', 'cooler', 2, cooler, -21), ('rooms', 'clink', 3, clink, -24), ('rooms', 'radiator', 3, radiator, -23),
    ('rooms', 'beep', 2, lambda f=iter([1760, 2090]): beep(next(f)), -23), ('rooms', 'tubeRush', 3, tube_rush, -19), ('rooms', 'deskBell', 1, lambda: hall(bell(1.6, 2093, .42), .8, .2), -20), ('rooms', 'debris', 2, debris, -20), ('rooms', 'spark', 3, spark, -20),
    ('ui', 'uiMove', 2, lambda: modes(.05, [[1900, .006, 1], [950, .01, .6]], .02), -33), ('ui', 'uiPress', 3, ui_press, -24), ('ui', 'uiBack', 1, ui_back, -24), ('ui', 'uiOn', 1, lambda: ui_two(740, 988), -24), ('ui', 'uiOff', 1, lambda: ui_two(740, 554), -24),
    ('ui', 'uiOpen', 1, ui_open, -21), ('ui', 'uiClose', 1, ui_close, -22), ('ui', 'uiSend', 1, ui_send, -21), ('ui', 'uiReceive', 1, ui_receive, -20), ('ui', 'uiGood', 1, lambda: chime(784, 988, 1319), -18), ('ui', 'uiBad', 1, refuse, -18), ('ui', 'uiPlace', 2, ui_place, -20), ('ui', 'uiStart', 1, ui_start, -17),
    # Loops: the number of variants is replaced by LOOP.
    ('water', 'flood', LOOP, flood, -24), ('water', 'under', LOOP, under, -20), ('water', 'pour', LOOP, pour, -25), ('rooms', 'castors', LOOP, castors, -22), ('rooms', 'scrape', LOOP, scrape, -22),
    ('rooms', 'air', LOOP, air, -29), ('rooms', 'shaft', LOOP, shaft, -28), ('rooms', 'wind', LOOP, wind, -27), ('rooms', 'fan', LOOP, fan, -27), ('rooms', 'belt', LOOP, belt, -23), ('rooms', 'press', LOOP, press, -21), ('rooms', 'flaps', LOOP, flaps, -21), ('rooms', 'clock', LOOP, clock, -28), ('rooms', 'tube', LOOP, tube, -31), ('rooms', 'rain', LOOP, rain, -22), ('rooms', 'fire', LOOP, fire, -21), ('rooms', 'radio', LOOP, radio, -23),
    # The pieces are played from beginning to end; two of the moods have a second one, so that an evening does not repeat itself.
    *[(f'music.{name}', name, PIECE, None, level) for name, level in (('title', -21), ('calm', -22), ('calm2', -22), ('work', -22), ('work2', -22), ('tense', -20), ('after', -20))],
]
SEAM, GAP = .25, .06


def sides_of(file):
    return 2 if file.startswith('music') else 1


def main(out):
    out.mkdir(parents=True, exist_ok=True)
    files, table = {}, {}
    pool = ProcessPoolExecutor()
    pieces = {name: pool.submit(play) for name, play in PIECES.items()}
    for file, name, kind, make, level in SOUNDS:
        sides = sides_of(file)
        track = files.setdefault(file, [np.zeros((n_of(GAP), sides))])
        takes, loop, once, heard = [], kind == LOOP, kind == PIECE, []
        for _ in range(1 if loop or once else kind):
            x = (pieces[name].result() if once else make()).reshape(-1, sides)
            if not loop and not once:
                x = band(x[:, 0], 25, order=1)[:, None]
            window = 3 if loop or once else .1
            x = limit(x * 10 ** ((level - loudness(x, window)) / 20))
            heard.append((loudness(x, window), loudness(small_speaker(x), window)))
            if loop:
                m = n_of(SEAM)
                body, x = len(x), np.concatenate([x[-m:], x, x[:m]])
            elif not once:
                # What is too quiet to hear only costs space.
                loud = np.nonzero(np.abs(x[:, 0]) > np.abs(x).max() * 10 ** (-52 / 20))[0]
                x = x[:loud[-1] + 1]
                m = min(n_of(.02), len(x) // 4)
                x[-m:] *= np.linspace(1, 0, m)[:, None]
            start = sum(map(len, track)) / SR
            takes.append([round(start + (SEAM if loop else 0), 4), round((body if loop else len(x)) / SR, 4)])
            track += [x, np.zeros((n_of(GAP), sides))]
        full, small = np.mean(heard, 0)
        table[name] = {'file': file, 'loop': loop, 'takes': takes, 'loud': round(float(full), 1), 'small': round(float(small), 1)}
        print(f'{name:11} {full:6.1f} LUFS, on a small speaker {small:6.1f}')
        assert abs(full - level) < 2.5, f'{name} is {full:.1f} LUFS instead of {level}'
    for file, track in files.items():
        x = np.concatenate(track)
        wav = out / f'{file}.wav'
        wavfile.write(wav, SR, (np.clip(x, -1, 1) * 32767).astype(np.int16))
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(wav), '-c:a', 'libopus', '-b:a', '72k' if file in ('water', 'rooms') else '56k' if sides_of(file) == 2 else '64k', '-ac', str(x.shape[1]), '-application', 'audio', '-map_metadata', '-1', '-fflags', '+bitexact', str(out / f'{file}.webm')], check=True)
        print(f'{file}: {len(x) / SR:.1f} s, {(out / f"{file}.webm").stat().st_size / 1e6:.2f} MB, peak {20 * np.log10(np.abs(x).max()):.1f} dB')
    (out / 'sounds.json').write_text(json.dumps(table, separators=(',', ':')))


if __name__ == '__main__':
    main(Path(sys.argv[1]))
