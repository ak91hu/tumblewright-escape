"""Writes every sound of the game: python tools/audio/sounds.py <folder>
Result: water.webm (prologue), rooms.webm (the rest) and sounds.json with the place of each sound in them.
Runs in the workflow "audio". Needs numpy, scipy and ffmpeg with libopus."""
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy.io import wavfile

import synth
from synth import (SR, around, band, bubbles, creak, decay, grains, hall, mix, modes, n_of, slow, steady, swell, time_of, tone, white, whole)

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
    heel = modes(.2, [[96 * v, .034, 1], [187 * v, .024, .8], [342 * v, .015, .6], [760 * v, .008, .4], [1650 * v, .005, .25]]) + band(white(.2), 300, 2600) * decay(.2, .006) * .7
    toe = modes(.12, [[121 * v, .022, .6], [410 * v, .011, .35], [1180 * v, .006, .2]]) + band(white(.12), 400, 2400) * decay(.12, .005) * .3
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


def door_glass():
    air = band(white(1.5), 90, 900) * swell(1.5, .5, .9) * slow(1.5, 3, .5, 1)
    hinge = creak(.9, 24, 41, [[640, .02, 1], [1280, .016, .6], [2350, .01, .3]], .07)
    return hall(mix(1.9, (0, latch(), .9), (.1, modes(.4, GLASS, .02), .22), (.2, air, .16), (.3, hinge, .1), (1.5, modes(.3, GLASS, .03) + modes(.3, [[86, .05, 1.4]]), .3)), .5, .25)


def door_heavy():
    bar = mix(.4, (0, modes(.35, STEEL, .02), .5), (.02, modes(.2, FITTING, .05), .6), (.11, modes(.25, STEEL, .03), .4))
    hiss = band(white(1.4), 1400, 6500) * swell(1.4, .25, 1.1) * slow(1.4, 5, .4, 1)
    thud = modes(.9, [[47, .16, 1.6], [83, .12, 1], *STEEL]) + band(white(.9), 40, 500) * decay(.9, .05)
    return hall(mix(2.6, (0, bar, 1), (.15, creak(1.1, 17, 36, STEEL, .1), .2), (.25, hiss, .05), (1.55, thud, .9), (1.6, modes(.2, FITTING, .05), .5)), 1.5, .5)


def door_locked():
    rattle = [(at, modes(.25, GLASS, .04) * .6 + modes(.25, FITTING, .05) * .5 + modes(.25, [[104, .04, 1]]), g) for at, g in ((0, .8), (.1, .5), (.27, 1), (.36, .55))]
    return hall(mix(.8, *rattle), .5, .25)


def unlock():
    pins = [(.04 + i * .045 + rng.uniform(0, .012), modes(.06, FITTING, .08), rng.uniform(.25, .5)) for i in range(6)]
    turn = band(grains(.3, 500, 1800, 9000, .0012), 1500) * 1.2
    bolt = modes(.4, [[164, .06, 1.2], [420, .04, .8], *FITTING], .03)
    return hall(mix(1.2, *pins, (.42, turn, .7), (.74, bolt, 1), (.75, band(white(.1), 100, 900) * decay(.1, .02), .8)), .9, .35)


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
    return mix(.5, (0, modes(.2, [[155, .05, 1], [311, .04, .5], [622, .02, .2]]), 1), (.13, modes(.3, [[131, .07, 1], [262, .05, .5], [524, .02, .2]]), 1))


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
    box = modes(.3, [[92 * v, .05, 1.3], [187 * v, .034, .9], [342 * v, .02, .5], [780 * v, .009, .25]], .03) + band(white(.3), 300, 3800) * decay(.3, .022, .002) * .5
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
    return duct * .085 + vent * .011 + racks * .006 + leaves * .012


def shaft():
    s = 14
    t = time_of(s)
    return steady(s, lambda f: (f / 50) / (1 + (f / 58) ** 2.5)) * .1 * (.8 + .2 * np.sin(2 * np.pi * whole(s, .2) * t)) + steady(s, lambda f: np.exp(-(np.log(f / 340)) ** 2 / .05)) * .012 * (.5 + .5 * np.sin(2 * np.pi * whole(s, .14) * t)) + .006 * np.sin(2 * np.pi * 50 * t)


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
    fire = around(s, grains(s, 13, 500, 6500, .006)) * .5 + steady(s, lambda f: np.exp(-(np.log(f / 170)) ** 2 / .5)) * slow(s, 2, .3, 1) ** 2 * np.clip(np.minimum(time_of(s), s - time_of(s)) / .3, 0, 1) * .05
    return sheet + metal + water + fire


# ---------------------------------------------------------------- the list: file, name, variants, maker, loudness of the loudest moment in dB
ONE, LOOP = 'one', 'loop'
SOUNDS = [
    ('water', 'gasp', 1, gasp, -5), ('water', 'pant', 3, pant, -15), ('water', 'splash', 4, lambda: splash(.25), -9), ('water', 'plunge', 3, lambda: splash(1), -4),
    ('water', 'stroke', 4, stroke, -11), ('water', 'dive', 2, dive, -3), ('water', 'surface', 2, surface, -5), ('water', 'knock', 4, knock, -11), ('water', 'drip', 6, drip, -15),
    ('water', 'groan', 4, lambda: groan(1), -10), ('water', 'burst', 1, burst, -1),
    ('rooms', 'carpet', 6, step_carpet, -13), ('rooms', 'tile', 6, step_tile, -12), ('rooms', 'stone', 6, step_stone, -12), ('rooms', 'wood', 6, step_wood, -12), ('rooms', 'wet', 5, step_wet, -10), ('rooms', 'squelch', 5, squelch, -15),
    ('rooms', 'latch', 2, lambda: hall(latch(), .4, .2), -8), ('rooms', 'doorGlass', 1, door_glass, -6), ('rooms', 'doorHeavy', 1, door_heavy, -3), ('rooms', 'doorLocked', 1, door_locked, -6), ('rooms', 'unlock', 1, unlock, -6),
    ('rooms', 'type', 8, tap_key, -14), ('rooms', 'keypad', 3, keypad, -12), ('rooms', 'ok', 1, lambda: chime(784, 1175), -12), ('rooms', 'item', 1, lambda: chime(587, 784, 1175), -11), ('rooms', 'bad', 1, refuse, -9),
    ('rooms', 'paper', 3, paper, -13), ('rooms', 'rustle', 4, rustle, -15), ('rooms', 'whirl', 1, whirl, -5), ('rooms', 'reveal', 1, reveal, -8), ('rooms', 'safe', 1, safe_open, -6), ('rooms', 'tick', 2, tick, -20), ('rooms', 'hiss', 2, hiss, -20), ('rooms', 'pusher', 2, pusher, -11), ('rooms', 'parcel', 4, parcel, -11), ('rooms', 'keys', 2, jingle, -11), ('rooms', 'chair', 2, chair, -11), ('rooms', 'phone', 1, phone, -7), ('rooms', 'handset', 1, pickup_phone, -12),
    ('rooms', 'coffee', 1, coffee, -9), ('rooms', 'printer', 1, printer, -8), ('rooms', 'settle', 3, lambda: groan(.55), -17),
    ('rooms', 'robotMove', 3, robot_move, -14), ('rooms', 'robotTurn', 2, robot_turn, -15), ('rooms', 'robotHello', 1, lambda: voice((392, 587, .16), (587, 523, .1), (523, 880, .24)), -11),
    ('rooms', 'robotGoal', 1, lambda: voice((523, 659, .12), (659, 784, .12), (784, 1175, .3)), -10), ('rooms', 'robotCrash', 1, crash, -6), ('rooms', 'lift', 1, lambda: hall(mix(1.6, (0, bell(1.4, 880, .5), 1), (.32, bell(1.2, 659, .5), 1)), 1, .35), -13),
    ('rooms', 'whistle', 3, lambda tunes=iter(TUNES): whistle(*next(tunes)), -15), ('rooms', 'thunder', 3, lambda near=iter([True, True, False]): thunder(next(near)), -2), ('rooms', 'alarm', 1, alarm, -27), ('rooms', 'relay', 1, lambda: modes(.08, PLASTIC), -20),
    # Loops: the number of variants is replaced by LOOP, the level is the average one.
    ('water', 'flood', LOOP, flood, -27), ('water', 'under', LOOP, under, -20),
    ('rooms', 'air', LOOP, air, -33), ('rooms', 'shaft', LOOP, shaft, -32), ('rooms', 'fan', LOOP, fan, -30), ('rooms', 'belt', LOOP, belt, -27), ('rooms', 'clock', LOOP, clock, -38), ('rooms', 'tube', LOOP, tube, -34), ('rooms', 'rain', LOOP, rain, -24),
]
SEAM, GAP, RATE = .25, .06, {'water': '72k', 'rooms': '72k'}


def main(out):
    out.mkdir(parents=True, exist_ok=True)
    files, table = {}, {}
    for file, name, kind, make, level in SOUNDS:
        track = files.setdefault(file, [np.zeros(n_of(GAP))])
        takes = []
        for _ in range(1 if kind == LOOP else kind):
            x = band(make(), 25, order=1) if kind != LOOP else make()
            if kind == LOOP:
                x = x * 10 ** (level / 20) / np.sqrt(np.mean(x ** 2))
                m = n_of(SEAM)
                body, x = len(x), np.concatenate([x[-m:], x, x[:m]])
            else:
                x = x * 10 ** (level / 20) / np.max(np.abs(x))
                # What is too quiet to hear only costs space.
                loud = np.nonzero(np.abs(x) > 10 ** ((level - 52) / 20))[0]
                x = x[:loud[-1] + 1]
                m = min(n_of(.02), len(x) // 4)
                x[-m:] *= np.linspace(1, 0, m)
            start = sum(map(len, track)) / SR
            takes.append([round(start + (SEAM if kind == LOOP else 0), 4), round((body if kind == LOOP else len(x)) / SR, 4)])
            track += [x, np.zeros(n_of(GAP))]
        table[name] = {'file': file, 'loop': kind == LOOP, 'takes': takes}
    for file, track in files.items():
        x = np.concatenate(track)
        wav = out / f'{file}.wav'
        wavfile.write(wav, SR, (np.clip(x, -1, 1) * 32767).astype(np.int16))
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(wav), '-c:a', 'libopus', '-b:a', RATE[file], '-ac', '1', '-application', 'audio', '-map_metadata', '-1', '-fflags', '+bitexact', str(out / f'{file}.webm')], check=True)
        print(f'{file}: {len(x) / SR:.1f} s, {(out / f"{file}.webm").stat().st_size / 1e6:.2f} MB, peak {20 * np.log10(np.abs(x).max()):.1f} dB')
    (out / 'sounds.json').write_text(json.dumps(table, separators=(',', ':')))


if __name__ == '__main__':
    main(Path(sys.argv[1]))
