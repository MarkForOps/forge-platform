#!/bin/bash
GAME_NAME="${1:-my-game}"
SLUG=$(echo "$GAME_NAME" | tr '[:upper:]' '[:lower:]' | sed 's/ /-/g' | sed 's/[^a-z0-9-]//g')
TIMESTAMP=$(date +%Y%m%d-%H%M%S)
PROJECT_ID="${SLUG}-${TIMESTAMP}"
mkdir -p "projects/${PROJECT_ID}"
cat > "projects/${PROJECT_ID}/project.json" << EOF
{
  "projectId": "${PROJECT_ID}",
  "gameName": "${GAME_NAME}",
  "createdAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "status": "pending",
  "currentStage": 0,
  "completedAgents": []
}
EOF
echo ""
echo "✓ Project created: ${PROJECT_ID}"
echo "  Folder: projects/${PROJECT_ID}"
echo ""
echo "Tell your agent:"
echo "  The project ID is: ${PROJECT_ID}"
echo "  Read platform-specs/00-MASTER.md then execute platform-specs/01-game-design.md"
