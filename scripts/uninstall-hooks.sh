#!/bin/bash
# Claude Code Manager - Hooks Uninstall Script
# This script removes the Claude Code Manager hooks

set -e

CLAUDE_SETTINGS="$HOME/.claude/settings.json"
CLAUDE_HOOKS_DIR="$HOME/.claude/hooks"

echo "Claude Code Manager - Hooks Uninstall"
echo "======================================"
echo ""

# Check if jq is installed
if ! command -v jq &> /dev/null; then
    echo "Error: jq is required but not installed."
    echo "Install it with: brew install jq"
    exit 1
fi

# Remove hook script
if [ -f "$CLAUDE_HOOKS_DIR/claude-manager-hook.sh" ]; then
    echo "Removing hook script..."
    rm "$CLAUDE_HOOKS_DIR/claude-manager-hook.sh"
fi

# Remove ClaudeManager hooks from settings
if [ -f "$CLAUDE_SETTINGS" ]; then
    if jq -e '.hooks.ClaudeManager' "$CLAUDE_SETTINGS" > /dev/null 2>&1; then
        echo "Removing ClaudeManager hooks from settings..."
        new_settings=$(jq 'del(.hooks.ClaudeManager)' "$CLAUDE_SETTINGS")

        # Remove empty hooks object if it's now empty
        if echo "$new_settings" | jq -e '.hooks == {}' > /dev/null 2>&1; then
            new_settings=$(echo "$new_settings" | jq 'del(.hooks)')
        fi

        echo "$new_settings" | jq '.' > "$CLAUDE_SETTINGS"
    fi
fi

echo ""
echo "Uninstall complete!"
echo "Claude Code Manager hooks have been removed."
echo ""
