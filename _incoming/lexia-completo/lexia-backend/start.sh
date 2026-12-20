#!/usr/bin/env bash
export PORT="${PORT:-8787}"
cd "$(dirname "$0")"
echo "LexIA API puerto $PORT"
echo "Opcional: XAI_API_KEY para Grok LLM"
exec node src/server-native.mjs
