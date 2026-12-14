"""On-premise Shona audio. No persistence or external inference."""
import asyncio
import io
import json
import re

import numpy as np
import torch
from aiohttp import web, WSMsgType
from scipy.io import wavfile
import ctranslate2
from transformers import WhisperFeatureExtractor
from tokenizers import Tokenizer
from TTS.config import load_config
from TTS.tts.models.vits import Vits

torch.set_num_threads(2)
config = load_config('tts/config.json')
config.speakers_file = config.model_args.speakers_file = None
voice = Vits(config)
voice.load_checkpoint(config, 'tts/model_last.pth', eval=True)
extractor = WhisperFeatureExtractor.from_pretrained('whisper', local_files_only=True)
tokenizer = Tokenizer.from_file('whisper/tokenizer.json')
recognizer = ctranslate2.models.Whisper('int8', device='cpu', compute_type='int8', intra_threads=2)
worker = asyncio.Lock()
playback = asyncio.Lock()
streams = asyncio.Semaphore(3)


@torch.inference_mode()
def speak(text):
    text = text.strip(' .!?') + '.'
    tokens = voice.tokenizer.text_to_ids(text)
    if not tokens:
        raise web.HTTPBadRequest()
    ids = torch.LongTensor(tokens).unsqueeze(0)
    audio = voice.inference(ids)['model_outputs'].flatten().numpy()
    buf = io.BytesIO()
    wavfile.write(buf, config.audio.sample_rate, (np.clip(audio, -1, 1) * 32767).astype('<i2'))
    return buf.getvalue()


@torch.inference_mode()
def transcribe(raw):
    samples = np.frombuffer(raw, dtype='<i2').astype(np.float32) / 32768
    if len(samples) < 12000 or np.max(np.abs(samples)) < .004:
        return ''
    batch = extractor(samples, sampling_rate=16000, return_tensors='np')
    features = ctranslate2.StorageView.from_array(np.ascontiguousarray(batch.input_features))
    # This fine-tune uses a task prompt without a language token.
    result = recognizer.generate(features, [[50258, 50359, 50363]], beam_size=1,
                                 max_length=min(240, 10 + len(samples) // 1600),
                                 no_repeat_ngram_size=4, return_scores=True, return_no_speech_prob=True)[0]
    if result.no_speech_prob > .6 or result.scores[0] < -1.1:
        return ''
    return tokenizer.decode(result.sequences_ids[0], skip_special_tokens=True).strip()


async def tts(request):
    text = ' '.join((await request.text()).lower().split())
    if not 1 <= len(text) <= 260 or not re.search('[a-z]', text):
        raise web.HTTPBadRequest()
    if playback.locked():
        raise web.HTTPServiceUnavailable()
    async with playback:
        data = await asyncio.to_thread(speak, text)
    return web.Response(body=data, content_type='audio/wav', headers={'Cache-Control': 'no-store'})


async def asr(request):
    if streams.locked():
        raise web.HTTPServiceUnavailable()
    async with streams:
        ws = web.WebSocketResponse(max_msg_size=6400, receive_timeout=120, heartbeat=15)
        await ws.prepare(request)
        chunk = bytearray()
        quiet = 0
        configured = False

        async def flush():
            async with worker:
                text = await asyncio.to_thread(transcribe, bytes(chunk))
            chunk.clear()
            if text:
                await ws.send_json({'text': text})

        try:
            async for msg in ws:
                if msg.type == WSMsgType.TEXT:
                    packet = json.loads(msg.data)
                    if packet == {'eof': 1} and configured:
                        await flush()
                        break
                    if configured or packet != {'config': {'sample_rate': 16000}}:
                        return await reject(ws)
                    configured = True
                elif msg.type == WSMsgType.BINARY:
                    if not configured or not 0 < len(msg.data) <= 3200 or len(msg.data) % 2:
                        return await reject(ws)
                    frame = np.frombuffer(msg.data, dtype='<i2').astype(np.float32)
                    quiet = quiet + 1 if np.mean(frame * frame) < 180 ** 2 else 0
                    if quiet and not chunk:
                        continue
                    chunk.extend(msg.data)
                    if (quiet >= 15 and len(chunk) >= 64000) or len(chunk) >= 800000:
                        await flush()
                else:
                    break
        except (ValueError, asyncio.TimeoutError):
            return await reject(ws)
        await ws.close()
        return ws


async def reject(ws):
    await ws.close(code=1003)
    return ws


if __name__ == '__main__':
    app = web.Application(client_max_size=2048)
    app.router.add_post('/zmeet-sn/tts', tts)
    app.router.add_get('/zmeet-sn/asr', asr)
    web.run_app(app, host='127.0.0.1', port=2701, access_log=None)
