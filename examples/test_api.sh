#!/usr/bin/env bash
# Quick test for a local FreeLLMAPI gateway (curl).
#
# Usage:
#   FREELLMAPI_API_KEY="freellmapi-your-unified-key" bash examples/test_api.sh

set -euo pipefail

BASE_URL="${FREELLMAPI_URL:-http://localhost:3001/v1}"
API_KEY="${FREELLMAPI_API_KEY:-freellmapi-your-unified-key}"

echo "Testing gateway at ${BASE_URL} ..."
curl -s "${BASE_URL}/chat/completions" \
  -H "Authorization: Bearer ${API_KEY}" \
  -H "Content-Type: application/json" \
  -d '{"model": "auto", "messages": [{"role": "user", "content": "Say hello in one short sentence."}]}' \
  | python3 -m json.tool
echo "OK"
