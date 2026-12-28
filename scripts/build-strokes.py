#!/usr/bin/env python3
"""Build public/strokes/: how each kanji and kana that a square of the site can show is written, stroke by stroke.

The shapes are the glyphs of Noto Serif JP 500, as everywhere on the site, and the order and the direction of the strokes
come from KanjiVG. The font draws almost every stroke as a contour of its own, so each line of KanjiVG, moved onto the
glyph, says which contours it writes and in which direction: src/kanji-writing.ts uncovers them along that line.

    python3 -m pip install fonttools brotli numpy
    npm run strokes            # all of them, in about 20 seconds
    npm run strokes -- 水火    # only these

It needs the font sources of `npm run fonts`, and downloads a fixed release of KanjiVG once. The output is deterministic.
It stops if a line would leave part of its kanji uncovered, or goes in other directions than in KanjiVG. Look at the
characters that change all the same: nothing else checks that a stroke got the right contours. If Noto draws a stroke far
from its place in KanjiVG, move it in MOVED; never edit the JSON files by hand.

The home page's introduction carries its own strokes for 80 and 240, in src/home-intro.ts, and takes from here those of
the other numbers. If you change a mask there, check that the finished kanji is whole.
"""

import gzip
import hashlib
import importlib.util
import json
import os
import pathlib
import re
import sys
import urllib.request
import xml.etree.ElementTree as ElementTree
from multiprocessing import Pool

# Each process uses one core: NumPy's own threads would compete with them.
os.environ.setdefault('VECLIB_MAXIMUM_THREADS', '1')
os.environ.setdefault('OPENBLAS_NUM_THREADS', '1')
import numpy as np
from fontTools import subset
from fontTools.pens.basePen import decomposeQuadraticSegment
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'strokes'
CACHE = ROOT / 'tmp' / 'kanjivg'
KANJIVG = 'https://github.com/KanjiVG/kanjivg/releases/download/r20260714/kanjivg-20260714.xml.gz'
KANJIVG_SHA256 = 'd4a8e5e11533fe6a5d81a158b2c153964322641d2982c90a919461f3c06dca6b'
BASELINE = 880  # Of the em square of 1000, which is the view box.
# Strokes that Noto draws too far from their place in KanjiVG to find their ink: how far to move them first, in units.
MOVED = {'嬉': {3: (0, -115)}, '帳': {4: (0, -70), 9: (0, 70)}, '頭': {6: (-10, 70)}}
SAMPLE = 16  # Units between the points of a line.
FONT_STEP, FIT_STEP = 5, 14  # Units between the points of ink looked at: to measure the lines, and to move them.


def kanjivg():
    local = CACHE / KANJIVG.rsplit('/', 1)[1]
    if not local.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        print(f'Downloading {KANJIVG}')
        with urllib.request.urlopen(KANJIVG) as response:
            local.write_bytes(response.read())
    data = local.read_bytes()
    if hashlib.sha256(data).hexdigest() != KANJIVG_SHA256:
        local.unlink()
        sys.exit('Unexpected checksum for KanjiVG; the download was removed.')
    return {kanji.get('id'): kanji for kanji in ElementTree.fromstring(gzip.decompress(data)).iter('kanji')}


def cubic(a, b, c, d):
    t = np.linspace(0, 1, 13)[1:, None]
    return (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d


def line_of(path):
    """The points of a KanjiVG stroke, which only uses the commands M, C and S."""
    tokens = re.findall(r'[A-Za-z]|-?(?:\d+\.?\d*|\.\d+)', path)
    at, command, here, control, points = 0, None, np.zeros(2), None, []

    def pair():
        nonlocal at
        at += 2
        return np.array([float(tokens[at - 2]), float(tokens[at - 1])])

    while at < len(tokens):
        if tokens[at].isalpha():
            command, at = tokens[at], at + 1
        origin = here if command.islower() else np.zeros(2)
        if command in 'Mm':
            here, control = pair() + origin, None
            points.append(here[None])
        elif command in 'CcSs':
            first = pair() + origin if command in 'Cc' else here if control is None else 2 * here - control
            control, end = pair() + origin, pair() + origin
            points.append(cubic(here, first, control, end))
            here = end
        else:
            sys.exit(f'Unknown path command in KanjiVG: {command}')
    return np.concatenate(points)


def contours_of(glyphs, name):
    """Each contour of a glyph as an SVG path, in the view box, and as a polygon."""
    pen = DecomposingRecordingPen(glyphs)
    glyphs[name].draw(pen)
    contours = []
    for operation, args in pen.value:
        points = [(x, BASELINE - y) for x, y in args]
        text = lambda *pairs: ' '.join(f'{round(x)} {round(y)}' for x, y in pairs)
        if operation == 'moveTo':
            contours.append(['M' + text(points[0]), [np.array(points[0])]])
        elif operation == 'lineTo':
            contours[-1][0] += 'L' + text(points[0])
            contours[-1][1].append(np.array(points[0]))
        elif operation == 'curveTo':
            contours[-1][0] += 'C' + text(*points)
            contours[-1][1].extend(cubic(contours[-1][1][-1], *map(np.array, points)))
        elif operation == 'qCurveTo':
            for middle, end in decomposeQuadraticSegment(points):
                contours[-1][0] += 'Q' + text(middle, end)
                start, middle, end = contours[-1][1][-1], np.array(middle), np.array(end)
                contours[-1][1].extend(cubic(start, (start + 2 * middle) / 3, (end + 2 * middle) / 3, end))
        else:
            contours[-1][0] += 'Z'
    return [(path, np.array(polygon)) for path, polygon in contours]


def area(polygon):
    x, y = polygon.T
    return (x * np.roll(y, -1) - np.roll(x, -1) * y).sum() / 2


def inside(points, polygon):
    x, y = points.T
    result = np.zeros(len(points), bool)
    for (x0, y0), (x1, y1) in zip(polygon, np.roll(polygon, -1, 0)):
        if y0 != y1:
            result ^= ((y0 > y) != (y1 > y)) & (x < (x1 - x0) * (y - y0) / (y1 - y0) + x0)
    return result


def grid(step):
    axis = np.arange(-20, 1020, step) + step / 2
    return np.stack(np.meshgrid(axis, axis), -1).reshape(-1, 2)


def shapes_of(contours):
    """The contours that are ink, each with its holes: their path and their polygons."""
    sign = np.sign(area(max((polygon for _, polygon in contours), key=lambda polygon: abs(area(polygon)))))
    shapes = [[path, [polygon]] for path, polygon in contours if np.sign(area(polygon)) == sign]
    for path, hole in contours:
        if np.sign(area(hole)) != sign:
            around = [shape for shape in shapes if inside(hole, shape[1][0]).mean() > .9]
            owner = min(around, key=lambda shape: abs(area(shape[1][0])))
            owner[0] += path
            owner[1].append(hole)
    return shapes


def ink_of(shape, points):
    low, high = shape[1][0].min(0), shape[1][0].max(0)
    points = points[((points >= low) & (points <= high)).all(1)]
    return points[np.logical_xor.reduce([inside(points, polygon) for polygon in shape[1]])]


def lengths(line):
    return np.r_[0, np.cumsum(np.hypot(*np.diff(line, axis=0).T))]


def resample(line, count):
    along = lengths(line)
    at = np.linspace(0, along[-1], count)
    return np.c_[np.interp(at, along, line[:, 0]), np.interp(at, along, line[:, 1])]


def nearest(points, line):
    """How far each point is from a line, and where along it (0 to 1)."""
    start, step = line[:-1], np.diff(line, axis=0)
    at = np.clip(((points[:, None] - start) * step).sum(2) / ((step ** 2).sum(1) + 1e-9), 0, 1)
    distance = np.hypot(*(points[:, None] - (start + at[..., None] * step)).transpose(2, 0, 1))
    segment = distance.argmin(1)
    each = np.arange(len(points))
    return distance[each, segment], (segment + at[each, segment]) / len(step)


def bare(points, line, width):
    """Which points a mask of that width along the line leaves uncovered: its turns are round, and its ends are cut square."""
    start, step = line[:-1], np.diff(line, axis=0)
    at = ((points[:, None] - start) * step).sum(2) / ((step ** 2).sum(1) + 1e-9)
    distance = np.hypot(*(points[:, None] - (start + np.clip(at, 0, 1)[..., None] * step)).transpose(2, 0, 1))
    distance[at[:, 0] < 0, 0] = distance[at[:, -1] > 1, -1] = np.inf
    return distance.min(1) > width / 2


def spread(points, lines, beyond=0):
    """How far each point is from every line, and the place of its nearest sample: enough to move the lines, and fast.
    `beyond` also counts what is straight ahead of both ends, up to that far, as the end itself."""
    own = lines
    if beyond:
        steps = np.arange(SAMPLE, beyond, SAMPLE)[:, None]
        ahead = lambda line, back: line[0] + steps * (line[0] - line[back]) / (np.hypot(*(line[0] - line[back])) + 1e-9)
        lines = [np.concatenate([ahead(line, min(4, len(line) - 1))[::-1], line, ahead(line[::-1], min(4, len(line) - 1))]) for line in own]
    samples = np.concatenate(lines)
    squared = (points ** 2).sum(1)[:, None] + (samples ** 2).sum(1) - 2 * points @ samples.T
    blocks = np.split(squared, np.cumsum([len(line) for line in lines])[:-1], axis=1)
    where = np.array([block.argmin(1) for block in blocks])
    if beyond:
        where = np.array([np.clip(each - len(steps), 0, len(line) - 1) for each, line in zip(where, own)])
    return np.sqrt(np.maximum(0, np.array([block.min(1) for block in blocks]))), where


def offsets(line, points, where):
    """From each sample of a line to the middle of the ink that it has nearest, and how much ink that is."""
    count = len(line)
    weight = np.bincount(where, minlength=count).astype(float)
    middle = np.c_[np.bincount(where, points[:, 0], count), np.bincount(where, points[:, 1], count)]
    return np.where(weight[:, None] > 0, middle / np.maximum(weight, 1)[:, None] - line, 0), weight


def pull(line, points, where, reach):
    """Move a line towards the middle of its ink; the points of the line less than `reach` apart move together."""
    offset, weight = offsets(line, points, where)
    along = lengths(line)
    kernel = np.exp(-.5 * ((along[:, None] - along) / reach) ** 2) * np.minimum(weight, 6)
    return line + .6 * (kernel @ offset) / np.maximum(kernel.sum(1), 1e-9)[:, None]


def simplify(line, tolerance):
    """The fewest points that keep a line within a distance of itself (Ramer, Douglas and Peucker)."""
    if len(line) < 3:
        return line
    distance = nearest(line, line[[0, -1]])[0]
    far = int(distance.argmax())
    if distance[far] <= tolerance:
        return line[[0, -1]]
    return np.concatenate([simplify(line[:far + 1], tolerance)[:-1], simplify(line[far:], tolerance)])


def together(ink, lines):
    """Move all the lines to the ink as one, so that none jumps to the ink of the one beside it."""
    for reach in np.geomspace(500, 90, 14):
        distance, where = spread(ink, lines)
        owner = distance.argmin(0)
        moves = [offsets(line, ink[owner == index], where[index][owner == index]) for index, line in enumerate(lines)]
        samples, offset, weight = np.concatenate(lines), np.concatenate([move for move, _ in moves]), np.concatenate([ink for _, ink in moves])
        squared = (samples ** 2).sum(1)[:, None] + (samples ** 2).sum(1) - 2 * samples @ samples.T
        kernel = np.exp(-.5 * squared / reach ** 2) * np.minimum(weight, 6)
        samples = samples + .6 * (kernel @ offset) / np.maximum(kernel.sum(1), 1e-9)[:, None]
        lines = np.split(samples, np.cumsum([len(line) for line in lines])[:-1])
    return lines


def bend(ink, lines, allowed, reaches, beyond=0):
    """Move each line towards the ink that it has nearest, of the one that it is allowed to write."""
    for reach in reaches:
        distance, where = spread(ink, lines, beyond)
        owner = np.where(allowed, distance, np.inf).argmin(0)
        lines = [pull(line, ink[owner == index], where[index][owner == index], reach) if (owner == index).any() else line
                 for index, line in enumerate(lines)]
    return lines


def shapes_written(inks, lines):
    """The ways to share the shapes among the lines: which lines write each one. Every line writes the shape that it runs
    along the most, and maybe others where a part of it has no ink of its own, as the second stroke of 日 its top."""
    parts = np.repeat(np.arange(len(inks)), [len(points) for points in inks])
    owner = spread(np.concatenate(inks), lines)[0].argmin(0)
    share = np.array([np.bincount(owner[parts == shape], minlength=len(lines)) / (parts == shape).sum() for shape in range(len(inks))])
    ends = np.cumsum([len(line) for line in lines])[:-1]
    over = [[near < 26 for near in np.split(spread(np.concatenate(lines), [points])[0][0], ends)] for points in inks]
    own = np.array([[near.mean() for near in row] for row in over]).argmax(0)
    ways = {}
    for beyond in (None, 0, 130):
        # Unless another stroke that writes the shape already goes along there, or straight ahead.
        beside = [spread(line, lines, beyond)[0] < 34 for line in lines] if beyond is not None else None
        needs = np.zeros_like(share)
        for shape, row in enumerate(over):
            for stroke, near in enumerate(row):
                alone = near & ~over[own[stroke]][stroke]
                for other in np.flatnonzero(own == shape):
                    if beside and other != stroke:
                        alone = alone & ~beside[stroke][other]
                needs[shape, stroke] = alone.mean()
        for enough in (.08, .15, .25):
            writes = (np.arange(len(inks))[:, None] == own) | (share > .05) & (needs > enough)
            for shape in np.flatnonzero(~writes.any(1)):
                writes[shape, share[shape].argmax()] = True
            ways[writes.tobytes()] = writes
    return ways.values()


def strain(line, planned):
    """How much a line turned from its directions in KanjiVG: 0 if it only moved or grew."""
    way, was = (each[4:] - each[:-4] for each in (line, planned))
    return (1 - (way * was).sum(1) / (np.hypot(*way.T) * np.hypot(*was.T) + 1e-9)).mean()


def best_fit(inks, planned):
    """The lines of KanjiVG along the middle of the ink, and which shapes each one writes. No single rule is right for every
    glyph: it tries several, and keeps the one that turns the lines the least, leaves the least ink far from its line and
    shares the fewest shapes."""
    ink = np.concatenate(inks)
    parts = np.repeat(np.arange(len(inks)), [len(points) for points in inks])
    best = None
    for start in (lambda: bend(ink, together(ink, planned), True, [400] * 4), lambda: bend(ink, planned, True, [400] * 10)):
        if best and best[0] < .02 * len(planned):
            break  # Good enough: the other start is only for the hard ones.
        start = start()
        for writes in shapes_written(inks, start):
            for beyond in (0, 130):
                allowed = writes[parts].T
                lines = bend(ink, start, allowed, np.geomspace(260, 34, 18), beyond)
                far = np.maximum(0, np.where(allowed, spread(ink, lines, beyond)[0], np.inf).min(0) - 55).sum() * FIT_STEP ** 2 / 3e5
                cost = sum(strain(*pair) for pair in zip(lines, planned)) + far + .05 * (writes.sum() - len(lines))
                if best is None or cost < best[0]:
                    best = cost, lines, writes
    return best[1:]


def write(job):
    character, contours, paths = job
    shapes = shapes_of(contours)
    inks = [ink_of(shape, grid(FIT_STEP)) for shape in shapes]
    ink = np.concatenate(inks)
    lines = [line_of(path) for path in paths]
    # From the box of KanjiVG to the one of the glyph, whose lines run inside it.
    drawn = np.concatenate(lines)
    low, high = drawn.min(0), drawn.max(0)
    glyph_low, glyph_high = ink.min(0) + [25, 12], ink.max(0) - [25, 12]
    scale = (glyph_high - glyph_low) / np.maximum(high - low, 1)
    if high[1] - low[1] < 15:
        scale[1] = scale[0]  # 一
    lines = [(line - (low + high) / 2) * scale + (glyph_low + glyph_high) / 2 for line in lines]
    lines = [resample(line, max(8, round(lengths(line)[-1] / SAMPLE))) for line in lines]
    for stroke, offset in MOVED.get(character, {}).items():
        lines[stroke - 1] = lines[stroke - 1] + offset
    placed = lines

    lines, writes = best_fit(inks, lines)

    def ink_by_stroke():
        found = [[] for _ in lines]
        for shape, outline in enumerate(shapes):
            points = ink_of(outline, grid(FONT_STEP))
            strokes = np.flatnonzero(writes[shape])
            owner = strokes[np.array([nearest(points, lines[stroke])[0] for stroke in strokes]).argmin(0)]
            for stroke in strokes:
                found[stroke].append(points[owner == stroke])
        return [np.concatenate(points) for points in found]

    strokes = []
    for index, points in enumerate(ink_by_stroke()):
        if len(points) == 0:
            sys.exit(f'{character}: stroke {index + 1} writes nothing.')
        line = lines[index]
        # Only along its ink, without the part that another stroke hides, and past both ends, which are cut square.
        at = nearest(points, line)[1] * (len(line) - 1)
        line = simplify(line[int(np.floor(at.min())):int(np.ceil(at.max())) + 1], 5)
        at = nearest(points, line)[1]
        for end, before, beyond in ((0, 1, points[at <= 0]), (-1, -2, points[at >= 1])):
            way = (line[end] - line[before]) / np.hypot(*(line[end] - line[before]))
            line[end] = line[end] + way * (max(0, ((beyond - line[end]) @ way).max(initial=0)) + 8)
        for _ in range(4):
            width = 2 * int(np.ceil(nearest(points, line)[0].max())) + 12
            left = points[bare(points, line, width - 6)]
            if len(left) == 0:
                break
            # Ink beside an end, where the brush turns back: the line goes on to the farthest of it.
            at = nearest(left, line)[1]
            for end, beyond in ((0, left[at <= 0]), (-1, left[at >= 1])):
                if len(beyond):
                    far = beyond[np.hypot(*(beyond - line[end]).T).argmax()]
                    far = (far + 8 * (far - line[end]) / np.hypot(*(far - line[end])))[None]
                    line = np.concatenate([far, line] if end == 0 else [line, far])
        line = np.rint(line)
        # It keeps the directions of KanjiVG, or it took the ink of another stroke.
        if strain(lines[index], placed[index]) > .5:
            sys.exit(f'{character}: stroke {index + 1} goes in other directions than in KanjiVG.')
        width = 2 * int(np.ceil(nearest(points, line)[0].max())) + 12
        if bare(points, line, width).any():
            sys.exit(f'{character}: stroke {index + 1} does not cover all of its ink.')
        strokes.append({'line': 'M' + 'L'.join(f'{x:.0f} {y:.0f}' for x, y in line), 'width': width,
                        'length': round(lengths(line)[-1]), 'shapes': np.flatnonzero(writes[:, index]).tolist()})
    return character, {'kanji': character, 'shapes': [path for path, _ in shapes], 'strokes': strokes}


def written_characters():
    """What can be written stroke by stroke: the kanji that open and every entry of the sections, but not 〜 nor ／.
    Keep in sync with squareCharacters() in src/lib/site-vocabulary.ts."""
    read = lambda file: json.loads((ROOT / 'public' / file).read_text('utf-8'))
    collection = read('collection.json')
    texts = [entry['character'] for entry in collection['kanji'] + collection['supportingKanji']]
    texts += [word['written'] for word in collection['vocabulary']]
    for section in read('content/navigation.json')['sections']:
        if section['kind'] != 'kanji':
            for entry in read(section['file'])['entries']:
                texts += [entry[field] for field in ('written', 'hiragana', 'katakana') if field in entry]
    return sorted({character for text in texts for character in text if not re.match(r'[\s／〜]', character)})


def main():
    # All of them, or only the ones asked for: npm run strokes -- 水火
    characters = sorted(set(''.join(sys.argv[1:]))) or written_characters()
    # The same source, revision and checksum as the font of the site.
    sys.dont_write_bytecode = True
    spec = importlib.util.spec_from_file_location('subset_fonts', ROOT / 'scripts' / 'subset-fonts.py')
    fonts = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(fonts)
    _, path, sha256, *_ = next(entry for entry in fonts.FONTS if entry[0] == 'noto-serif-jp.woff2')
    font = TTFont(fonts.source(path, sha256))
    subsetter = subset.Subsetter(subset.Options())
    subsetter.populate(text=''.join(characters))
    subsetter.subset(font)
    font = instantiateVariableFont(font, {'wght': 500})
    glyphs, names, written = font.getGlyphSet(), font.getBestCmap(), kanjivg()
    jobs = [(character, contours_of(glyphs, names[ord(character)]),
             [path.get('d') for path in written[f'kvg:kanji_{ord(character):05x}'].iter('path')]) for character in characters]
    with Pool(max(1, (os.cpu_count() or 2) - 4)) as pool:
        result = pool.map(write, jobs, chunksize=1)
    OUT.mkdir(exist_ok=True)
    if len(sys.argv) == 1:
        for old in OUT.glob('*.json'):
            old.unlink()
    for character, data in result:
        (OUT / f'{ord(character):x}.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n', 'utf-8')
    print(f'{len(result)} characters written to public/strokes/, {sum(len(data["strokes"]) for _, data in result)} strokes.')


if __name__ == '__main__':
    main()
