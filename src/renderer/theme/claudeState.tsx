import React from 'react'
import { Loader2, AlertCircle, Coffee, Square } from 'lucide-react'
import type { ClaudeState } from '../../shared/types'

export interface ClaudeStateConfig {
  label: string
  icon: React.ReactNode
  color: string
}

/**
 * Configuration for Claude state display
 */
export const claudeStateConfig: Record<ClaudeState, ClaudeStateConfig> = {
  working: {
    label: '作業中',
    icon: <Loader2 className="w-3 h-3 animate-spin" />,
    color: 'text-blue-500'
  },
  awaiting_confirmation: {
    label: '確認待ち',
    icon: <AlertCircle className="w-3 h-3" />,
    color: 'text-yellow-500'
  },
  idle: {
    label: '待機中',
    icon: <Coffee className="w-3 h-3" />,
    color: 'text-green-500'
  },
  stopped: {
    label: '終了',
    icon: <Square className="w-3 h-3" />,
    color: 'text-gray-500'
  }
}
