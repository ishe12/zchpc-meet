"""Evaluate the deployed WebSocket with the first 10 WAXAL clips of a local test shard."""
import asyncio
import io
import re
import sys
import time

from aiohttp import ClientSession
import pyarrow.parquet as pq
from scipy.signal import resample_poly
import soundfile as sf


def edits(reference, prediction):
    row = list(range(len(prediction) + 1))
    for i, word in enumerate(reference, 1):
        current = [i]
        for j, other in enumerate(prediction, 1):
            current.append(min(current[-1] + 1, row[j] + 1, row[j - 1] + (word != other)))
        row = current
    return row[-1]


def words(text):
    return re.findall('[a-z]+', text.lower())


async def evaluate(path):
    errors = count = 0
    async with ClientSession('http://127.0.0.1:2701') as client:
        for row in next(pq.ParquetFile(path).iter_batches(10)).to_pylist():
            audio, rate = sf.read(io.BytesIO(row['audio']['bytes']))
            if audio.ndim > 1:
                audio = audio.mean(axis=1)
            pcm = (resample_poly(audio, 16000, rate).clip(-1, 1) * 32767).astype('<i2').tobytes()
            start = time.monotonic()
            async with client.ws_connect('/zmeet-sn/asr') as ws:
                await ws.send_json({'config': {'sample_rate': 16000}})
                for pos in range(0, len(pcm), 3200):
                    await ws.send_bytes(pcm[pos:pos + 3200].ljust(3200, b'\0'))
                await ws.send_str('{"eof":1}')
                text = ' '.join([msg.json()['text'] async for msg in ws])
            ref = words(row['transcription'])
            errors += edits(ref, words(text))
            count += len(ref)
            print(row['id'], round(len(audio) / rate, 2), round(time.monotonic() - start, 2))
    print(f'{errors} errors / {count} words = {errors / count:.1%} WER')


if __name__ == '__main__':
    asyncio.run(evaluate(sys.argv[1]))
