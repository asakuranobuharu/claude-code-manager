import * as http from 'http'
import { EventEmitter } from 'events'
import { ClaudeState } from './ExternalSessionDetector'

export interface StateNotification {
  pid: number
  workingDirectory: string
  state: ClaudeState
  matcher: string
  message?: string
  timestamp: string
}

export class StateNotificationServer extends EventEmitter {
  private server: http.Server | null = null
  private port: number = 23847 // Fixed port for hooks to connect to

  constructor() {
    super()
  }

  start(): Promise<number> {
    return new Promise((resolve, reject) => {
      this.server = http.createServer((req, res) => {
        // CORS headers
        res.setHeader('Access-Control-Allow-Origin', '*')
        res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type')

        if (req.method === 'OPTIONS') {
          res.writeHead(200)
          res.end()
          return
        }

        if (req.method === 'POST' && req.url === '/api/state') {
          let body = ''
          req.on('data', (chunk) => {
            body += chunk.toString()
          })
          req.on('end', () => {
            try {
              const notification = JSON.parse(body) as StateNotification
              this.emit('state-change', notification)
              res.writeHead(200, { 'Content-Type': 'application/json' })
              res.end(JSON.stringify({ success: true }))
            } catch (error) {
              console.error('Failed to parse state notification:', error)
              res.writeHead(400, { 'Content-Type': 'application/json' })
              res.end(JSON.stringify({ error: 'Invalid JSON' }))
            }
          })
        } else if (req.method === 'GET' && req.url === '/health') {
          res.writeHead(200, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ status: 'ok' }))
        } else {
          res.writeHead(404)
          res.end()
        }
      })

      this.server.on('error', (error: NodeJS.ErrnoException) => {
        if (error.code === 'EADDRINUSE') {
          console.log(`Port ${this.port} is in use, Admin App might already be running`)
          // Still resolve - another instance might be handling notifications
          resolve(this.port)
        } else {
          reject(error)
        }
      })

      this.server.listen(this.port, '127.0.0.1', () => {
        console.log(`State notification server listening on port ${this.port}`)
        resolve(this.port)
      })
    })
  }

  stop(): void {
    if (this.server) {
      this.server.close()
      this.server = null
    }
  }

  getPort(): number {
    return this.port
  }
}
