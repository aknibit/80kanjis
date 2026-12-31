#!/usr/bin/env python3
"""Escucha los audios con un reconocedor de voz y repite los que no se entienden.

    python3.11 -m pip install lameenc mlx-whisper fugashi unidic-lite   # una vez
    npm run audio:listen                # escucha lo nuevo o cambiado y dice qué no entiende
    npm run audio:listen -- --fix       # además prueba otras tomas y se queda con la que se entiende
    npm run audio:listen -- verbs/      # solo los audios cuyo nombre contiene ese texto

La voz no es determinista: con el mismo texto y el mismo acento, una toma puede salir poco clara (いす suena a リス) y
la siguiente, bien. generate-audio.py comprueba lo que el motor va a decir; este script, lo que se oye. Usa Whisper
(large-v3-turbo) en este ordenador, sin enviar nada fuera; la primera vez lo descarga (1,6 GB) en tmp/whisper/.
Necesita un Mac con Apple Silicon y, con --fix, lo mismo que generate-audio.py.

Una grabación se da por entendida si lo que oye el reconocedor se lee como la frase. Lo que ya se ha entendido no se
vuelve a escuchar, salvo que cambie: se apunta en tmp/whisper/heard.json, por la huella del archivo.

Tres límites. Reconoce palabras, no acentos ni pausas: de eso se ocupan los tests (src/lib/accents.test.ts) y el oído de
una persona. Con las palabras sueltas, sin contexto, se equivoca a menudo: que no entienda una no quiere decir que esté
mal. Y a veces oye bien, pero escribe otro kanji que se lee de otra forma (生もの como 生物).
"""
from __future__ import annotations

import argparse
import difflib
import importlib.util
import json
import os
import re
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

HERE = Path(__file__).resolve().parent
WORK = HERE.parent / 'tmp/whisper'
MODEL = 'mlx-community/whisper-large-v3-turbo'
CACHE = WORK / 'heard.json'
RATE = 16000
BATCH = 24
# Rounds of new takes with --fix, and how many in each: the first ones are usually enough.
ROUNDS = (3, 5)

os.environ.setdefault('HF_HOME', str(WORK / 'model'))
os.environ.setdefault('HF_HUB_DISABLE_TELEMETRY', '1')
sys.dont_write_bytecode = True
_spec = importlib.util.spec_from_file_location('generate_audio', HERE / 'generate-audio.py')
audio = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(audio)

# The analyser reads some words in their formal way, which nobody says in these sentences.
FORMAL = {'わたくし': 'わたし', 'あす': 'あした', 'にっぽん': 'にほん', 'たんじょうひ': 'たんじょうび', 'おははさん': 'おかあさん',
          'おちちさん': 'おとうさん', 'さんどう': 'やまみち', 'そうげん': 'くさはら', 'にちようひ': 'にちようび', 'えがき': 'かき'}
FIGURES = '〇一二三四五六七八九'


def kanji_number(number: int) -> str:
    if number >= 10000:
        return kanji_number(number // 10000) + '万' + (kanji_number(number % 10000) if number % 10000 else '')
    text = ''
    for value, name in ((1000, '千'), (100, '百'), (10, '十')):
        times, number = divmod(number, value)
        if times:
            text += ('' if times == 1 else FIGURES[times]) + name
    return text + (FIGURES[number] if number else '') or FIGURES[0]


def solid(text: str) -> str:
    """Without punctuation, and with its numbers in kanji: 3つ is 三つ."""
    text = re.sub(r'[、。？！?!\s「」・,.]', '', text)
    return re.sub(r'[0-9０-９]+', lambda match: kanji_number(int(match.group())), text)


def once(text: str) -> str:
    """The recognizer can say the same sentence again and again until its time is over."""
    loop = re.match(r'(.{4,}?[。？！?!])\1+', text)
    return loop.group(1) if loop else text


class Listener:
    def __init__(self) -> None:
        import mlx.core as mx
        from fugashi import Tagger
        from huggingface_hub import snapshot_download
        from mlx_whisper import load_models
        self.mx = mx
        self.tagger = Tagger()
        self.model = load_models.load_model(snapshot_download(MODEL), mx.float16)

    def samples(self, sound: bytes):
        """An MP3 as the recognizer wants it, with a moment of silence before, or it misses how it starts."""
        import numpy as np
        with tempfile.TemporaryDirectory() as folder:
            source, target = Path(folder, 'a.mp3'), Path(folder, 'a.wav')
            source.write_bytes(sound)
            subprocess.run(['afconvert', '-f', 'WAVE', '-d', f'LEI16@{RATE}', '-c', '1', source, target], check=True)
            with wave.open(str(target)) as file:
                data = np.frombuffer(file.readframes(file.getnframes()), np.int16)
        return np.concatenate([np.zeros(RATE * 2 // 5, np.float32), data.astype(np.float32) / 32768])

    def hear(self, sounds: list[bytes]) -> list[str]:
        from mlx_whisper.audio import N_SAMPLES, log_mel_spectrogram, pad_or_trim
        from mlx_whisper.decoding import DecodingOptions, decode
        heard: list[str] = []
        for start in range(0, len(sounds), BATCH):
            mel = self.mx.stack([log_mel_spectrogram(pad_or_trim(self.mx.array(self.samples(sound)), N_SAMPLES), n_mels=self.model.dims.n_mels)
                                 for sound in sounds[start:start + BATCH]]).astype(self.mx.float16)
            heard += [once(result.text.strip()) for result in decode(self.model, mel, DecodingOptions(language='ja', without_timestamps=True, temperature=0.0))]
            if start and start % (BATCH * 10) == 0:
                print(f'  {start} de {len(sounds)}…', flush=True)
        return heard

    def reading(self, text: str) -> str:
        words = self.tagger(solid(text))
        return ''.join(kana if (kana := getattr(word.feature, 'kana', None)) and kana != '*' else word.surface for word in words)

    def likeness(self, item: dict, heard: str) -> float:
        """From 0 to 1: how close what was heard is to the sentence. 1 is understood."""
        if solid(heard) in (solid(item['written']), solid(item['text'])):
            return 1
        wanted = audio.sounds(item['reading'].replace(' ', '').strip('。？！'))
        hiragana = ''.join(chr(ord(c) - 0x60) if 'ァ' <= c <= 'ヶ' else c for c in self.reading(heard))
        for formal, usual in FORMAL.items():
            if formal not in item['reading'].replace(' ', ''):
                hiragana = hiragana.replace(formal, usual)
        # The analyser, on the same words as they are written, makes the same mistakes.
        options = {audio.sounds(hiragana), audio.sounds(self.reading(heard))}
        targets = {wanted, audio.sounds(self.reading(item['written'])), audio.sounds(self.reading(item['text']))}
        if options & targets:
            return 1
        return max(difflib.SequenceMatcher(None, one, other).ratio() for one in options for other in targets)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('names', nargs='*', help='solo los audios cuyo nombre contiene uno de estos textos: verbs/, 4e00')
    parser.add_argument('--fix', action='store_true', help='prueba otras tomas de lo que no se entiende')
    arguments = parser.parse_args()
    WORK.mkdir(parents=True, exist_ok=True)
    understood = set(json.loads(CACHE.read_text())) if CACHE.exists() else set()

    items = {f'{kind}/{item["file"]}': item for kind, listed in audio.KINDS.items() for item in listed()}
    if arguments.names:
        items = {name: item for name, item in items.items() if any(part in name for part in arguments.names)}
    sounds = {name: (audio.AUDIO / name).read_bytes() for name in items}
    waiting = [name for name in items if audio.sha256(sounds[name]) not in understood]
    print(f'{len(items)} audios, {len(items) - len(waiting)} ya entendidos. Escucho {len(waiting)}.', flush=True)
    if not waiting:
        return
    listener = Listener()
    heard = dict(zip(waiting, listener.hear([sounds[name] for name in waiting])))
    score = {name: listener.likeness(items[name], heard[name]) for name in waiting}

    def save() -> None:
        CACHE.write_text(json.dumps(sorted(understood | {audio.sha256(sounds[name]) for name in waiting if score[name] == 1})))
    save()
    unclear = [name for name in waiting if score[name] < 1]
    print(f'No entiendo {len(unclear)}.', flush=True)

    changed: set[str] = set()
    if arguments.fix and unclear:
        with audio.Engine() as engine:
            queries = {name: engine.query(items[name]['text']) for name in unclear}
            for takes in ROUNDS:
                left = [name for name in unclear if score[name] < 1]
                new = [(name, audio.encode_mp3(engine.synthesize(queries[name]))) for name in left for _ in range(takes)]
                for (name, sound), text in zip(new, listener.hear([sound for _, sound in new])):
                    # Only for one that is understood: another one that is not would be no better.
                    if score[name] < 1 and listener.likeness(items[name], text) == 1:
                        score[name], sounds[name] = 1, sound
                        changed.add(name)
                print(f'{takes} tomas de {len(left)}: entiendo {sum(score[name] == 1 for name in left)} más.', flush=True)
        for kind in audio.KINDS:
            own = {name.split('/', 1)[1]: sounds[name] for name in changed if name.startswith(f'{kind}/')}
            if not own:
                continue
            path = audio.AUDIO / kind / 'generation.json'
            generation = json.loads(path.read_text(encoding='utf-8'))
            for entry in generation['entries']:
                if entry['file'] in own:
                    (path.parent / entry['file']).write_bytes(own[entry['file']])
                    entry['sha256'] = audio.sha256(own[entry['file']])
            path.write_text(json.dumps(generation, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        save()
        print(f'He cambiado {len(changed)} audios.')

    for name in sorted((name for name in unclear if score[name] < 1), key=lambda name: (name.startswith('words/'), score[name])):
        print(f'  {name}: {items[name]["written"]} — oigo: {heard[name]}')


if __name__ == '__main__':
    main()
