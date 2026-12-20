# Hòa Âm Phối Khí – audio transcription server (Demucs + Basic Pitch).
# Built and run by Google Cloud Run (see deploy-cloud-run.sh); any Docker host
# with 4 CPUs and 8 GB RAM works too.
FROM python:3.11-slim

ENV DEBIAN_FRONTEND=noninteractive PYTHONUNBUFFERED=1 \
    TORCH_HOME=/opt/models/torch HF_HOME=/opt/models/hf \
    OMP_NUM_THREADS=4 NUMBA_CACHE_DIR=/tmp/numba

RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg libsndfile1 \
    && rm -rf /var/lib/apt/lists/*

# CPU-only PyTorch (the default build bundles 2 GB of GPU libraries we do not use).
RUN pip install --no-cache-dir torch==2.5.1 --index-url https://download.pytorch.org/whl/cpu

# Basic Pitch is installed without its TensorFlow dependency: we run its ONNX model.
RUN pip install --no-cache-dir \
        demucs==4.1.0 \
        "librosa==0.10.2.post1" "numpy<2.1" scipy scikit-learn "resampy<0.4.3" mir_eval pretty_midi \
        "setuptools<81" onnxruntime==1.20.* soundfile \
        fastapi==0.115.* uvicorn==0.32.* python-multipart==0.0.* \
    && pip install --no-cache-dir --no-deps basic-pitch==0.4.0

# Download the separation model once, at build time, so requests never wait for it.
RUN python -c "from demucs.pretrained import get_model; get_model('htdemucs')" \
    && chmod -R a+rX /opt/models

RUN useradd -m -u 1000 worker
USER 1000
WORKDIR /home/worker/app
COPY --chown=1000 app.py transcribe.py ./
# warm the Basic Pitch model import (fails the build early if something is missing)
RUN python -c "import transcribe as t; t._bp_model(); print('ok', t.demucs_available())"

EXPOSE 8080
CMD ["sh", "-c", "uvicorn app:app --host 0.0.0.0 --port ${PORT:-8080}"]
