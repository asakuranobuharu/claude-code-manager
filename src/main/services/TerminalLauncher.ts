import { exec } from 'child_process'
import { promisify } from 'util'
import * as fs from 'fs'
import { IDEDetector } from './IDEDetector'

const execAsync = promisify(exec)
const ideDetector = new IDEDetector()

export type TerminalApp = 'terminal' | 'iterm'

export class TerminalLauncher {
  private preferredTerminal: TerminalApp = 'terminal'

  constructor(preferredTerminal?: TerminalApp) {
    if (preferredTerminal) {
      this.preferredTerminal = preferredTerminal
    } else {
      // Auto-detect if iTerm is installed
      this.detectPreferredTerminal()
    }
  }

  private async detectPreferredTerminal(): Promise<void> {
    // Check if iTerm exists
    if (fs.existsSync('/Applications/iTerm.app')) {
      this.preferredTerminal = 'iterm'
    } else {
      this.preferredTerminal = 'terminal'
    }
  }

  async launchInTerminal(workingDirectory: string, command: string = 'claude'): Promise<boolean> {
    try {
      if (this.preferredTerminal === 'iterm') {
        return await this.launchInITerm(workingDirectory, command)
      } else {
        return await this.launchInTerminalApp(workingDirectory, command)
      }
    } catch (error) {
      console.error('Failed to launch terminal:', error)
      return false
    }
  }

  // Activate/show the terminal app (bring to front)
  async showTerminal(): Promise<boolean> {
    try {
      if (this.preferredTerminal === 'iterm') {
        await execAsync(`osascript -e 'tell application "iTerm" to activate'`)
      } else {
        await execAsync(`osascript -e 'tell application "Terminal" to activate'`)
      }
      return true
    } catch (error) {
      console.error('Failed to show terminal:', error)
      return false
    }
  }

  // Show terminal and focus on the tab with the specific PID
  async showTerminalWithPid(pid: number): Promise<boolean> {
    try {
      // First check if the process is running in a different app (JetBrains IDE, VS Code, etc.)
      const parentIDE = await ideDetector.getParentIDE(pid)
      if (parentIDE) {
        return await ideDetector.activateApp(parentIDE)
      }

      // Otherwise, use the preferred terminal
      if (this.preferredTerminal === 'iterm') {
        return await this.showITermTabByPid(pid)
      } else {
        return await this.showTerminalAppTabByPid(pid)
      }
    } catch (error) {
      console.error('Failed to show terminal with PID:', error)
      // Fallback to just showing the terminal
      return this.showTerminal()
    }
  }

  private async showITermTabByPid(pid: number): Promise<boolean> {
    // Get the TTY for the PID
    let tty = ''
    try {
      const { stdout } = await execAsync(`ps -p ${pid} -o tty=`)
      tty = stdout.trim()
    } catch {
      // Process might have ended, just show iTerm
      return this.showTerminal()
    }

    if (!tty || tty === '??') {
      return this.showTerminal()
    }

    // AppleScript to find and focus the iTerm tab with this TTY
    const appleScript = `
      tell application "iTerm"
        activate
        repeat with w in windows
          repeat with t in tabs of w
            repeat with s in sessions of t
              if tty of s contains "${tty}" then
                select t
                select w
                return true
              end if
            end repeat
          end repeat
        end repeat
      end tell
      return false
    `

    try {
      await execAsync(`osascript -e '${appleScript.replace(/'/g, "'\"'\"'")}'`)
      return true
    } catch {
      return this.showTerminal()
    }
  }

  private async showTerminalAppTabByPid(pid: number): Promise<boolean> {
    // Get the TTY for the PID
    let tty = ''
    try {
      const { stdout } = await execAsync(`ps -p ${pid} -o tty=`)
      tty = stdout.trim()
    } catch {
      return this.showTerminal()
    }

    if (!tty || tty === '??') {
      return this.showTerminal()
    }

    // AppleScript to find and focus the Terminal.app tab with this TTY
    const appleScript = `
      tell application "Terminal"
        activate
        repeat with w in windows
          repeat with t in tabs of w
            if tty of t contains "${tty}" then
              set selected of t to true
              set index of w to 1
              return true
            end if
          end repeat
        end repeat
      end tell
      return false
    `

    try {
      await execAsync(`osascript -e '${appleScript.replace(/'/g, "'\"'\"'")}'`)
      return true
    } catch {
      return this.showTerminal()
    }
  }

  private async launchInTerminalApp(workingDirectory: string, command: string): Promise<boolean> {
    // AppleScript to open Terminal.app and run command
    const escapedDir = workingDirectory.replace(/'/g, "'\\''")
    const escapedCmd = command.replace(/'/g, "'\\''")

    const appleScript = `
      tell application "Terminal"
        activate
        set newTab to do script "cd '${escapedDir}' && ${escapedCmd}"
      end tell
    `

    try {
      await execAsync(`osascript -e '${appleScript.replace(/'/g, "'\"'\"'")}'`)
      return true
    } catch (error) {
      // Fallback: try simpler approach
      try {
        await execAsync(`open -a Terminal "${workingDirectory}"`)
        // Give Terminal time to open, then send the command
        await new Promise((resolve) => setTimeout(resolve, 500))
        const sendCommandScript = `
          tell application "Terminal"
            do script "${escapedCmd}" in front window
          end tell
        `
        await execAsync(`osascript -e '${sendCommandScript.replace(/'/g, "'\"'\"'")}'`)
        return true
      } catch {
        console.error('Failed to launch in Terminal.app:', error)
        return false
      }
    }
  }

  private async launchInITerm(workingDirectory: string, command: string): Promise<boolean> {
    // AppleScript to open iTerm and run command
    const escapedDir = workingDirectory.replace(/"/g, '\\"')
    const escapedCmd = command.replace(/"/g, '\\"')

    const appleScript = `
      tell application "iTerm"
        activate

        -- Create a new window or use current one
        if (count of windows) = 0 then
          create window with default profile
        end if

        tell current window
          -- Create a new tab
          create tab with default profile

          tell current session
            write text "cd \\"${escapedDir}\\" && ${escapedCmd}"
          end tell
        end tell
      end tell
    `

    try {
      await execAsync(`osascript -e '${appleScript.replace(/'/g, "'\"'\"'")}'`)
      return true
    } catch (error) {
      console.error('Failed to launch in iTerm:', error)
      // Fallback to Terminal.app
      return this.launchInTerminalApp(workingDirectory, command)
    }
  }

  setPreferredTerminal(terminal: TerminalApp): void {
    this.preferredTerminal = terminal
  }

  getPreferredTerminal(): TerminalApp {
    return this.preferredTerminal
  }
}
