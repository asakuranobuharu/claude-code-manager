#!/bin/bash
# Claude Code Manager - Hooks Setup Script
# This script configures Claude Code hooks to send state notifications to the Manager app

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HOOK_SCRIPT="$SCRIPT_DIR/claude-manager-hook.sh"
CLAUDE_SETTINGS="$HOME/.claude/settings.json"
CLAUDE_HOOKS_DIR="$HOME/.claude/hooks"

echo "Claude Code Manager - Hooks Setup"
echo "=================================="
echo ""

# Check if jq is installed
if ! command -v jq &> /dev/null; then
    echo "Error: jq is required but not installed."
    echo "Install it with: brew install jq"
    exit 1
fi

# Check if curl is installed (usually available on macOS)
if ! command -v curl &> /dev/null; then
    echo "Error: curl is required but not installed."
    exit 1
fi

# Check if hook script exists
if [ ! -f "$HOOK_SCRIPT" ]; then
    echo "Error: Hook script not found at $HOOK_SCRIPT"
    exit 1
fi

# Make hook script executable
chmod +x "$HOOK_SCRIPT"

# Create Claude hooks directory if it doesn't exist
mkdir -p "$CLAUDE_HOOKS_DIR"

# Copy hook script to Claude hooks directory
echo "Copying hook script to $CLAUDE_HOOKS_DIR..."
cp "$HOOK_SCRIPT" "$CLAUDE_HOOKS_DIR/claude-manager-hook.sh"
chmod +x "$CLAUDE_HOOKS_DIR/claude-manager-hook.sh"

# Create or update Claude settings
echo "Updating Claude Code settings..."

# Create default settings if file doesn't exist
if [ ! -f "$CLAUDE_SETTINGS" ]; then
    echo '{}' > "$CLAUDE_SETTINGS"
fi

# Read current settings
current_settings=$(cat "$CLAUDE_SETTINGS")

# Check if hooks already exist
existing_hooks=$(echo "$current_settings" | jq '.hooks // {}')

# Define the new hook entry
manager_hook_entry='{
  "matcher": "idle_prompt|permission_prompt|tool_permission_prompt|user_question_prompt",
  "hooks": [
    {
      "type": "command",
      "command": "~/.claude/hooks/claude-manager-hook.sh"
    }
  ]
}'

# Check if claude-manager-hook.sh is already in Notification hooks
if echo "$existing_hooks" | jq -e '.Notification[]? | select(.hooks[]?.command | contains("claude-manager-hook.sh"))' > /dev/null 2>&1; then
    echo "Claude Manager hooks already configured in Notification."
    new_settings="$current_settings"
else
    echo "Adding Claude Manager hooks to Notification..."
    # Initialize Notification array if it doesn't exist, then append
    new_settings=$(echo "$current_settings" | jq --argjson hook "$manager_hook_entry" '
      .hooks.Notification = ((.hooks.Notification // []) + [$hook])
    ')
fi

# Write updated settings
echo "$new_settings" | jq '.' > "$CLAUDE_SETTINGS"

echo ""
echo "Setup complete!"
echo ""
echo "The following hooks have been configured:"
echo "  - idle_prompt: Notifies when Claude is idle and waiting for input"
echo "  - permission_prompt: Notifies when Claude needs permission"
echo "  - tool_permission_prompt: Notifies when Claude needs tool permission"
echo "  - user_question_prompt: Notifies when Claude is asking a question"
echo ""
echo "Note: The Manager app must be running to receive state notifications."
echo "      New Claude Code sessions will automatically send state updates."
echo ""
