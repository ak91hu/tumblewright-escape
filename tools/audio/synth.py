"""Building blocks for the sounds of the game. Everything is computed from physical models: bodies ring in their modes,
water is a crowd of bubbles, creaks are stick-slip, air is shaped noise. No recordings are used."""
import numpy as np
from scipy.signal import butter, fftconvolve, lfilter, sosfilt

SR = 48000
rng = np.random.default_rng(417)


def n_of(seconds):
    return int(round(seconds * SR))


def time_of(seconds):
    return np.arange(n_of(seconds)) / SR


def white(seconds):
    return rng.standard_normal(n_of(seconds))


def band(x, low=None, high=None, order=2):
    """Keeps the frequencies between `low` and `high`; either may be missing."""
    if low and high:
        return sosfilt(butter(order, [low, min(high, SR * 0.49)], 'band', fs=SR, output='sos'), x)
    return sosfilt(butter(order, low or min(high, SR * 0.49), 'high' if low else 'low', fs=SR, output='sos'), x)


def swell(seconds, attack, release, curve=2.0):
    """Rises within `attack` and falls for `release` seconds."""
    t = time_of(seconds)
    up = np.clip(t / max(attack, 1e-4), 0, 1)
    down = np.clip((seconds - t) / max(release, 1e-4), 0, 1)
    return np.sin(up * np.pi / 2) ** 2 * down ** curve


def decay(seconds, tau, attack=0.0008):
    t = time_of(seconds)
    return np.minimum(1, t / attack) * np.exp(-t / tau)


def modes(seconds, partials, spread=0.0):
    """A struck body: [frequency, decay time, gain] per mode."""
    t, out = time_of(seconds), np.zeros(n_of(seconds))
    for f, tau, g in partials:
        f *= 1 + rng.normal(0, spread) if spread else 1
        if f < SR * 0.45:
            out += g * np.exp(-t / tau) * np.sin(2 * np.pi * f * t + rng.uniform(0, 0.6))
    return out * np.minimum(1, t / 0.0004)


def mix(seconds, *parts):
    """Adds (start, signal, gain) into one buffer."""
    out = np.zeros(n_of(seconds))
    for at, x, g in parts:
        i = n_of(at)
        m = min(len(x), len(out) - i)
        if m > 0:
            out[i:i + m] += x[:m] * g
    return out


def slow(seconds, rate, low=0.0, high=1.0):
    """A random curve that wanders about `rate` times per second."""
    k = max(2, int(seconds * rate) + 2)
    return low + (high - low) * np.interp(np.linspace(0, k - 1, n_of(seconds)), np.arange(k), rng.random(k))


def tone(freq, phase=0.0):
    """Oscillator whose frequency is a curve."""
    return np.sin(2 * np.pi * np.cumsum(freq) / SR + phase)


def bubbles(seconds, rate, radius=(0.0008, 0.009), rise=0.12, power=1.6):
    """Water: every bubble is a short rising tone whose pitch follows its size (3.26 / radius). `rate` per second, or a curve."""
    out = np.zeros(n_of(seconds) + n_of(0.4))
    density = np.broadcast_to(rate, (n_of(seconds),)) if np.ndim(rate) else np.full(n_of(seconds), float(rate))
    total = density.sum() / SR
    count = rng.poisson(total)
    if not count:
        return out[:n_of(seconds)]
    starts = np.searchsorted(np.cumsum(density) / SR, np.sort(rng.random(count)) * total)
    a, b = radius
    u = rng.random(count)
    radii = (a ** (1 - power) + u * (b ** (1 - power) - a ** (1 - power))) ** (1 / (1 - power))
    for i, r in zip(starts, radii):
        f = 3.26 / r
        damping = 0.13 * f / 8 + 0.0072 * f ** 1.5 / 8
        m = min(n_of(min(0.38, 6 / damping)), len(out) - i)
        t = np.arange(m) / SR
        depth = rng.random() ** 3
        up = rise * rng.random() * damping
        out[i:i + m] += depth * (r / b) ** 0.9 * np.exp(-damping * t) * np.sin(2 * np.pi * f * (1 + up * t) * t) * np.minimum(1, t / 0.0006)
    return out[:n_of(seconds)]


def creak(seconds, start, end, body, roughness=0.12):
    """Stick-slip: a train of slips whose rate glides from `start` to `end`, heard through the body that carries it."""
    rate, out, t = np.linspace(start, end, 64), np.zeros(n_of(seconds)), 0.0
    while t < seconds - 0.002:
        f = np.interp(t / seconds, np.linspace(0, 1, 64), rate) * (1 + rng.normal(0, roughness))
        out[n_of(t) % len(out)] += 0.5 + 0.5 * rng.random()
        t += 1 / max(f, 4)
    return fftconvolve(out, modes(0.25, body, 0.01))[:n_of(seconds)] * swell(seconds, seconds * 0.2, seconds * 0.35, 1)


def grains(seconds, rate, low, high, length=0.004, envelope=None):
    """Many tiny impacts: grit, rustling paper, crackling, rain."""
    out = np.zeros(n_of(seconds))
    for at in np.sort(rng.random(rng.poisson(rate * seconds))) * seconds:
        i, m = n_of(at), n_of(length * rng.uniform(0.4, 1.8))
        m = min(m, len(out) - i)
        if m > 8:
            out[i:i + m] += rng.standard_normal(m) * np.exp(-np.arange(m) / (m / 4)) * rng.random() ** 2.5 * (envelope[i] if envelope is not None else 1)
    return band(out, low, high)


def steady(seconds, shape):
    """Noise with the spectrum `shape(f)` that repeats without a seam."""
    n = n_of(seconds)
    f = np.fft.rfftfreq(n, 1 / SR)
    x = np.fft.irfft(shape(np.maximum(f, 1)) * np.exp(2j * np.pi * rng.random(len(f))), n)
    return x / np.sqrt(np.mean(x ** 2))


def around(seconds, x):
    """Folds what rings past the end back to the beginning, so that a loop has no seam."""
    n, out = n_of(seconds), np.zeros(n_of(seconds))
    for i in range(0, len(x), n):
        out[:len(x[i:i + n])] += x[i:i + n]
    return out


def whole(seconds, freq):
    """The nearest frequency that fits a loop a whole number of times."""
    return round(freq * seconds) / seconds


def hall(x, seconds, wet, low=200, high=5000):
    """A room: early reflections and a tail that loses its treble first. The result is longer by `seconds`."""
    n = n_of(seconds)
    t = np.arange(n) / SR
    tail = band(rng.standard_normal(n), low, high) * np.exp(-6.9 * t / seconds)
    tail += band(rng.standard_normal(n), low, high * 0.35) * np.exp(-5.2 * t / seconds) * 0.6
    for _ in range(9):
        tail[int(rng.uniform(0.006, 0.07) * SR)] += rng.uniform(3, 7) * rng.choice([-1, 1])
    tail /= np.sqrt(np.sum(tail ** 2))
    out = fftconvolve(x, tail) * wet
    out[:len(x)] += x
    return out


def loudness(x, window):
    """The loudest `window` seconds in LUFS (ITU-R BS.1770, without the gate). `x` holds one column per side."""
    y = lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, .73248077421585], x, axis=0)
    y = lfilter([1, -2, 1], [1, -1.99004745483398, .99007225036621], y, axis=0)
    n = min(n_of(window), len(y))
    c = np.concatenate([[0], np.cumsum(np.sum(y ** 2, axis=1))])
    return -.691 + 10 * np.log10(max(1e-12, ((c[n:] - c[:-n]) / n).max()))


def small_speaker(x):
    """What the speaker of a phone or a flat laptop leaves of it."""
    return sosfilt(butter(4, 220, 'high', fs=SR, output='sos'), x, axis=0)


def limit(x, knee=.6):
    """Rounds off what would go past full scale."""
    a = np.abs(x)
    return np.where(a > knee, np.sign(x) * (knee + (.93 - knee) * np.tanh((a - knee) / (.93 - knee))), x)
