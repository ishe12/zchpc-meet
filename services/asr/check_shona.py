"""Smoke test the local TTS to ASR path without a meeting or private audio."""
import asyncio
import io
import numpy as np
from aiohttp import ClientSession
from scipy.io import wavfile
from scipy.signal import resample_poly


async def main():
    async with ClientSession('http://127.0.0.1:2701') as client:
        async with client.post('/zmeet-sn/tts', data='Tinotanga musangano wedu nhasi mangwanani') as response:
            response.raise_for_status()
            hz, audio = wavfile.read(io.BytesIO(await response.read()))
        assert len(audio) > hz and audio.ndim == 1 and np.max(audio) > 100
        pcm = resample_poly(audio.astype(float), 16000, hz).clip(-32768, 32767).astype('<i2').tobytes()
        async with client.ws_connect('/zmeet-sn/asr') as socket:
            await socket.send_json({'config': {'sample_rate': 16000}})
            for pos in range(0, len(pcm), 3200):
                await socket.send_bytes(pcm[pos:pos + 3200].ljust(3200, b'\0'))
            await socket.send_str('{"eof":1}')
            result = ' '.join([msg.json()['text'] async for msg in socket])
        print(result)
        assert result.strip(), 'No speech recognized'


asyncio.run(main())
