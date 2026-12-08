set -euo pipefail

: > .env.local

for var in DATABASE_URL SESSION_SECRET ENCRYPTION_KEY NEON_API_KEY NEON_PROJECT_ID; do
  if [ -n "${!var:-}" ]; then
    printf '%s=%s\n' "$var" "${!var}" >> .env.local
  fi
done

echo ".env.local gerado com as variáveis presentes no ambiente."
