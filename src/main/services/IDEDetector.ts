import { exec } from 'child_process'
import { promisify } from 'util'

const execAsync = promisify(exec)

// Known IDEs and their process names
const IDE_PATTERNS: Record<string, string> = {
  'GoLand.app': 'GoLand',
  'IntelliJ IDEA.app': 'IntelliJ IDEA',
  'WebStorm.app': 'WebStorm',
  'PyCharm.app': 'PyCharm',
  'CLion.app': 'CLion',
  'Rider.app': 'Rider',
  'PhpStorm.app': 'PhpStorm',
  'RubyMine.app': 'RubyMine',
  'DataGrip.app': 'DataGrip',
  'Visual Studio Code.app': 'Visual Studio Code',
  'Code.app': 'Visual Studio Code',
  'Cursor.app': 'Cursor'
}

/**
 * Detects the parent IDE/application for a given process
 */
export class IDEDetector {
  /**
   * Walk up the process tree to find if the process is running in a known IDE
   * @param pid Process ID to check
   * @returns The IDE name if found, null otherwise
   */
  async getParentIDE(pid: number): Promise<string | null> {
    try {
      let currentPid = pid
      const maxDepth = 5

      for (let i = 0; i < maxDepth; i++) {
        const { stdout } = await execAsync(`ps -p ${currentPid} -o ppid=,command=`)
        const parts = stdout.trim().split(/\s+/)
        const ppid = parseInt(parts[0], 10)
        const command = parts.slice(1).join(' ')

        // Check against known IDE patterns
        for (const [pattern, ideName] of Object.entries(IDE_PATTERNS)) {
          if (command.includes(pattern)) {
            return ideName
          }
        }

        currentPid = ppid
        if (ppid <= 1) break
      }
    } catch (error) {
      console.debug('Failed to detect parent IDE:', error)
    }
    return null
  }

  /**
   * Activate (bring to front) an application by name
   * @param appName The application name
   * @returns true if successful
   */
  async activateApp(appName: string): Promise<boolean> {
    try {
      const appleScript = `tell application "${appName}" to activate`
      await execAsync(`osascript -e '${appleScript}'`)
      return true
    } catch (error) {
      console.error(`Failed to activate ${appName}:`, error)
      return false
    }
  }

  /**
   * Check if a process is running in any known IDE
   * @param pid Process ID to check
   * @returns true if running in a known IDE
   */
  async isRunningInIDE(pid: number): Promise<boolean> {
    const ide = await this.getParentIDE(pid)
    return ide !== null
  }
}

// Singleton instance for convenience
export const ideDetector = new IDEDetector()
