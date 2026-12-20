#!/usr/bin/env bash
# Deploys the audio transcription server (Demucs + Basic Pitch) to Google Cloud Run.
# Run it in Google Cloud Shell from the repository root:
#     bash server/audio/deploy-cloud-run.sh
# It uses the same Google Cloud project as the sheet-music (OMR) server.
# Cloud Run bills only while a request is running and scales to zero when idle.
# Safe to run again to update the server.
set -euo pipefail

REGION="${REGION:-us-central1}"
SERVICE="${SERVICE:-hoa-am-phoi-khi-audio}"
say() { printf '\n\033[1;33m==> %s\033[0m\n' "$*"; }

cd "$(dirname "$0")"

PROJECT="$(gcloud config get-value project 2>/dev/null || true)"
if [ -z "$PROJECT" ] || [ "$PROJECT" = "(unset)" ]; then
  # reuse the project of the OMR server if there is exactly one project
  PROJECT="$(gcloud projects list --format='value(projectId)' --limit=1)"
  [ -n "$PROJECT" ] || { echo "Chưa có dự án Google Cloud. Hãy chạy server/omr/deploy-cloud-run.sh trước."; exit 1; }
  gcloud config set project "$PROJECT"
fi
say "Dự án: $PROJECT"

if [ "$(gcloud billing projects describe "$PROJECT" --format='value(billingEnabled)' 2>/dev/null)" != "True" ]; then
  echo "Dự án chưa gắn tài khoản thanh toán (Billing). Mở https://console.cloud.google.com/billing rồi chạy lại lệnh này."
  exit 1
fi

say "Bật các dịch vụ cần thiết"
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com

NUM="$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')"
SA="${NUM}-compute@developer.gserviceaccount.com"
say "Kiểm tra quyền dựng máy chủ cho $SA"
for ROLE in roles/run.builder roles/cloudbuild.builds.builder roles/storage.objectViewer \
            roles/logging.logWriter roles/artifactregistry.writer; do
  gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$SA" \
    --role="$ROLE" --condition=None --quiet >/dev/null
done

# 4 CPUs / 8 GB: separating a 4-minute song takes about 2–4 minutes.
say "Dựng và cài máy chủ chép nhạc từ âm thanh (khoảng 10–15 phút)"
gcloud run deploy "$SERVICE" \
  --source . \
  --region "$REGION" \
  --allow-unauthenticated \
  --cpu 4 --memory 8Gi \
  --no-cpu-throttling \
  --timeout 1800 \
  --concurrency 1 \
  --min-instances 0 --max-instances 2 \
  --quiet

URL="$(gcloud run services describe "$SERVICE" --region "$REGION" --format='value(status.url)')"
say "XONG. Địa chỉ máy chủ chép nhạc từ âm thanh:"
echo "    $URL"
echo
echo "Sao chép địa chỉ trên, dán vào ứng dụng: Cài đặt → Chép nhạc từ âm thanh (MP3) → Lưu và kiểm tra."
