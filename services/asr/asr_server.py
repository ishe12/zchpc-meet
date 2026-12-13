
"""Loopback Vosk endpoint for the Jitsi transcription gateway."""
import asyncio
import json
import os
import sys

from vosk import KaldiRecognizer, Model, SetLogLevel
from websockets.asyncio.server import serve
from websockets.exceptions import ConnectionClosed

VALID_RATES = (8000, 16000, 32000, 44100, 48000)
MAX_FRAME_BYTES = 262144
MAX_STREAMS = int(os.environ.get('ZMEET_ASR_MAX_STREAMS', '12'))


def recognize(recognizer, frame):
    if recognizer.AcceptWaveform(frame):
        return recognizer.Result()
    return recognizer.PartialResult()


async def run(model_path, port):
    SetLogLevel(-1)
    model = Model(model_path)
    slots = asyncio.Semaphore(MAX_STREAMS)

    async def handler(ws):
        if slots.locked():
            await ws.close(1013, 'Recognizer capacity reached')
            return
        async with slots:
            recognizer = None
            sample_rate = 16000
            try:
                async for message in ws:
                    if isinstance(message, str):
                        try:
                            packet = json.loads(message)
                            if not isinstance(packet, dict):
                                raise ValueError
                            if packet.get('eof') == 1:
                                result = await asyncio.to_thread(recognizer.FinalResult) if recognizer else '{}'
                                await ws.send(result)
                                return
                            config = packet.get('config')
                            if not isinstance(config, dict) or recognizer is not None:
                                raise ValueError
                            rate = config.get('sample_rate', sample_rate)
                            if isinstance(rate, bool) or rate not in VALID_RATES:
                                raise ValueError
                            sample_rate = int(rate)
                        except (ValueError, TypeError):
                            await ws.close(1003, 'Invalid recognition configuration')
                            return
                        continue

                    if not message or len(message) % 2:
                        await ws.close(1003, 'Expected 16-bit mono PCM')
                        return
                    if recognizer is None:
                        recognizer = KaldiRecognizer(model, sample_rate)
                        recognizer.SetWords(True)
                    await ws.send(await asyncio.to_thread(recognize, recognizer, message))
            except ConnectionClosed:
                return

    async with serve(handler, '127.0.0.1', port, max_size=MAX_FRAME_BYTES, max_queue=4):
        print(f'Recognizer listening on loopback port {port}', flush=True)
        await asyncio.Future()


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit('Usage: asr_server.py MODEL_DIRECTORY PORT')
    asyncio.run(run(sys.argv[1], int(sys.argv[2])))
