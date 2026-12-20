# Hòa Âm Phối Khí – OMR server (Audiveris). Runs on a free Hugging Face Space
# (Docker SDK, port 7860) or any Docker host with ~2 GB RAM.
FROM ubuntu:24.04

ARG AUDIVERIS_VERSION=5.11.0
ENV DEBIAN_FRONTEND=noninteractive \
    TESSDATA_PREFIX=/opt/tessdata \
    PYTHONUNBUFFERED=1

RUN apt-get update && apt-get install -y --no-install-recommends \
        ca-certificates curl python3 python3-venv \
        libfreetype6 libfontconfig1 libxrender1 libxtst6 libxi6 libgl1 fontconfig libgtk-3-0t64 \
    && rm -rf /var/lib/apt/lists/*

# Audiveris ships an Ubuntu installer with its own Java runtime.
RUN curl -fsSL -o /tmp/audiveris.deb \
        "https://github.com/Audiveris/audiveris/releases/download/${AUDIVERIS_VERSION}/Audiveris-${AUDIVERIS_VERSION}-ubuntu24.04-x86_64.deb" \
    && apt-get update \
    # the installer's desktop-menu step fails in a container (no desktop); it is not needed for batch use
    && (apt-get install -y --no-install-recommends /tmp/audiveris.deb \
        || (rm -f /var/lib/dpkg/info/audiveris.postinst && dpkg --configure -a)) \
    && rm -rf /tmp/audiveris.deb /var/lib/apt/lists/* \
    && ls /opt/audiveris/bin

# OCR languages for titles and lyrics: English + Vietnamese.
# Audiveris needs the "legacy" Tesseract models from the 4.x tessdata repository.
RUN mkdir -p $TESSDATA_PREFIX && for l in eng vie; do \
        curl -fsSL -o $TESSDATA_PREFIX/$l.traineddata "https://github.com/tesseract-ocr/tessdata/raw/4.1.0/$l.traineddata"; \
    done

RUN python3 -m venv /opt/venv && /opt/venv/bin/pip install --no-cache-dir fastapi==0.115.* uvicorn==0.32.* python-multipart==0.0.*
ENV PATH=/opt/venv/bin:$PATH

# Hugging Face Spaces run the container as user 1000.
RUN useradd -m -u 1000 omr || true
USER 1000
ENV HOME=/home/omr
WORKDIR /home/omr/app
COPY --chown=1000 app.py .

EXPOSE 7860
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "7860"]
