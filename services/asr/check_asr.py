
"""Send a synthetic WAV sample through the gateway protocol and validate the transcript."""
import asyncio
import json
import sys
import wave

from websockets.asyncio.client import connect


async def test(sample, port):
    results = []
    async with connect(f'ws://127.0.0.1:{port}') as ws:
        with wave.open(sample, 'rb') as pcm:
            assert pcm.getsampwidth() == 2 and pcm.getnchannels() == 1
            await ws.send(json.dumps({'config': {'sample_rate': pcm.getframerate()}}))
            frame = pcm.readframes(pcm.getframerate() // 5)
            while frame:
                await ws.send(frame)
                result = json.loads(await ws.recv())
                if result.get('text'):
                    results.append(result['text'])
                frame = pcm.readframes(pcm.getframerate() // 5)
        await ws.send('{"eof": 1}')
        result = json.loads(await ws.recv())
        if result.get('text'):
            results.append(result['text'])
    transcript = ' '.join(results)
    assert 'meeting' in transcript, transcript
    print(transcript)


asyncio.run(test(sys.argv[1], int(sys.argv[2])))
