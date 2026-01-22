#!/bin/bash
# Claude Code Manager - State Notification Hook
# This script sends state notifications to the Claude Code Manager app
# when Claude's state changes (idle, permission request, etc.)

MANAGER_SERVER_PORT=${CLAUDE_MANAGER_PORT:-23847}
MANAGER_SERVER_URL="http://127.0.0.1:${MANAGER_SERVER_PORT}/api/state"

# Debug log file
DEBUG_LOG="/tmp/claude-manager-hook.log"

# Read JSON input from stdin
read -r hook_input

# Log raw input for debugging
echo "$(date): Raw hook input: $hook_input" >> "$DEBUG_LOG"

# Extract information from the hook input
# Claude hook input contains: session_id, cwd, notification_type, hook_event_name, etc.
# Field names from actual Claude output:
#   hook_event_name: "Notification" | "PreToolUse" | "PostToolUse" | etc.
#   notification_type: "idle_prompt" | "permission_prompt" | etc. (for Notification events)
#   tool_name: tool name (for PreToolUse/PostToolUse events)
#   cwd: working directory
#   message: notification message
hook_event=$(echo "$hook_input" | jq -r '.hook_event_name // "unknown"' 2>/dev/null)
matcher=$(echo "$hook_input" | jq -r '.notification_type // .tool_name // .hook_type // .type // .matcher // "unknown"' 2>/dev/null)
working_directory=$(echo "$hook_input" | jq -r '.cwd // .working_directory // .workingDirectory // ""' 2>/dev/null)
message=$(echo "$hook_input" | jq -r '.message // .matched_message // ""' 2>/dev/null)

# Get the Claude process PID
# The hook runs in the context of the Claude process
# Try to find the actual claude process PID
claude_pid=$PPID

# If PPID doesn't seem right, try to find claude process
if [ "$claude_pid" -lt 100 ] || ! ps -p "$claude_pid" -o comm= 2>/dev/null | grep -q "claude"; then
  # Try to find claude process by name
  claude_pid=$(pgrep -f "claude$" | head -1)
  if [ -z "$claude_pid" ]; then
    claude_pid=$PPID
  fi
fi

# Log extracted values for debugging
echo "$(date): Extracted - hook_event: $hook_event, matcher: $matcher, cwd: $working_directory, pid: $claude_pid" >> "$DEBUG_LOG"

# Determine state based on hook_event and matcher
# PreToolUse/PostToolUse events mean Claude is working
if [ "$hook_event" = "PreToolUse" ] || [ "$hook_event" = "PostToolUse" ]; then
  state="working"
else
  # For Notification events, check the notification_type
  case "$matcher" in
    "idle_prompt")
      state="idle"
      ;;
    "permission_prompt"|"tool_permission_prompt"|"user_question_prompt")
      state="awaiting_confirmation"
      ;;
    *)
      state="working"
      ;;
  esac
fi

# Build JSON payload
timestamp=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
payload=$(jq -n \
  --argjson pid "$claude_pid" \
  --arg workingDirectory "$working_directory" \
  --arg state "$state" \
  --arg matcher "$matcher" \
  --arg message "$message" \
  --arg timestamp "$timestamp" \
  '{
    pid: $pid,
    workingDirectory: $workingDirectory,
    state: $state,
    matcher: $matcher,
    message: $message,
    timestamp: $timestamp
  }')

# Log payload for debugging
echo "$(date): Sending payload: $payload" >> "$DEBUG_LOG"

# Send notification to Manager App (ignore errors if not running)
response=$(curl -s -X POST \
  -H "Content-Type: application/json" \
  -d "$payload" \
  "$MANAGER_SERVER_URL" \
  --connect-timeout 1 \
  --max-time 2 \
  2>&1)

# Log response for debugging
echo "$(date): Response: $response" >> "$DEBUG_LOG"

exit 0
