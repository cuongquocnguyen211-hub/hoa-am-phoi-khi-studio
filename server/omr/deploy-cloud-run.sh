#!/usr/bin/env bash
# Deploys the OMR server (Audiveris) to Google Cloud Run.
# Run it in Google Cloud Shell from the repository root:
#     bash server/omr/deploy-cloud-run.sh
# Cloud Run bills only while a request is running; light use stays inside the
# monthly free tier. The script is safe to run again to update the server.
set -euo pipefail

REGION="${REGION:-us-central1}"
SERVICE="${SERVICE:-hoa-am-phoi-khi-omr}"
say() { printf '\n\033[1;33m==> %s\033[0m\n' "$*"; }

cd "$(dirname "$0")"

# 1. Project: use the one Cloud Shell is set to, else create one.
PROJECT="$(gcloud config get-value project 2>/dev/null || true)"
if [ -z "$PROJECT" ] || [ "$PROJECT" = "(unset)" ]; then
  PROJECT="hoa-am-omr-$(date +%s | tail -c 7)"
  say "Tạo dự án Google Cloud mới: $PROJECT"
  gcloud projects create "$PROJECT" --name="Hoa Am OMR"
  gcloud config set project "$PROJECT"
fi
say "Dự án: $PROJECT"

# 2. Billing must be linked (Cloud Run requires it even for free-tier use).
if [ "$(gcloud billing projects describe "$PROJECT" --format='value(billingEnabled)' 2>/dev/null)" != "True" ]; then
  BA="$(gcloud billing accounts list --filter=open=true --format='value(name)' | head -n1)"
  if [ -z "$BA" ]; then
    echo "Chưa có tài khoản thanh toán (Billing). Mở https://console.cloud.google.com/billing , tạo tài khoản thanh toán rồi chạy lại lệnh này."
    exit 1
  fi
  say "Gắn tài khoản thanh toán $BA vào dự án"
  gcloud billing projects link "$PROJECT" --billing-account "$BA"
fi

# 3. Services used: Cloud Run, Cloud Build (builds the Docker image), Artifact Registry (stores it).
say "Bật các dịch vụ cần thiết (1–2 phút)"
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com

# Builds run as the Compute Engine default service account. In new projects it
# has no build permissions, so grant what `gcloud run deploy --source` needs.
NUM="$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')"
SA="${NUM}-compute@developer.gserviceaccount.com"
say "Cấp quyền dựng máy chủ cho $SA"
for ROLE in roles/run.builder roles/cloudbuild.builds.builder roles/storage.objectViewer \
            roles/logging.logWriter roles/artifactregistry.writer; do
  gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$SA" \
    --role="$ROLE" --condition=None --quiet >/dev/null
done
# New permissions take a little while to reach Cloud Build.
sleep 60

# 4. Build and deploy. One recognition at a time per instance; scale to zero when idle.
say "Dựng và cài máy chủ (khoảng 5–10 phút)"
gcloud run deploy "$SERVICE" \
  --source . \
  --region "$REGION" \
  --allow-unauthenticated \
  --port 7860 \
  --cpu 2 --memory 4Gi \
  --timeout 900 \
  --concurrency 1 \
  --min-instances 0 --max-instances 2 \
  --quiet

URL="$(gcloud run services describe "$SERVICE" --region "$REGION" --format='value(status.url)')"
say "XONG. Địa chỉ máy chủ:"
echo "    $URL"
echo
echo "Sao chép địa chỉ trên, dán vào ứng dụng: Cài đặt → Đọc bản nhạc (PDF và ảnh) → Lưu và kiểm tra."
