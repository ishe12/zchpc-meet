#!/bin/bash
# Run from a writable installation directory with Python 3.12 and python3-venv.
set -eu
python3 -m venv env
env/bin/pip install -r shona-requirements.txt
mkdir -p whisper tts
for name in config.json generation_config.json preprocessor_config.json processor_config.json tokenizer.json tokenizer_config.json model.safetensors; do
    curl --retry 3 -fsSL "https://huggingface.co/waxal-benchmarking/whisper-small-waxal-sna/resolve/46f25ce94e5b138d79519f8be15751942b43c042/$name" -o "whisper/$name"
done
for name in config.json model_last.pth speakers.pth; do
    curl --retry 3 -fsSL "https://huggingface.co/multilingual-tts/VITS-OpenBible-Shona/resolve/3636d541a3ba8c2d9636c163d639b3a7780a30cf/$name" -o "tts/$name"
done
sha256sum -c <<'SUMS'
28e27d400c3815aeadc4d197be5958078908fc4e77cf994b83a69233eedcde05  whisper/model.safetensors
b2523b270bd44428624dd575d39b2b7c9c4f8faa3cb85614a683fb5f720f7149  tts/model_last.pth
646cf92ba6bf066a9d77ca850a1bafd00eb90a04d87805f3c3aa3f08118e1c44  tts/speakers.pth
SUMS
env/bin/ct2-transformers-converter --model whisper --output_dir int8 --quantization int8
