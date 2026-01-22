import { useEffect, useRef, useState } from 'react'
import { Download, Upload } from 'lucide-react'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Switch } from './ui/switch'
import { Separator } from './ui/separator'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs'
import { useSettingsStore } from '../stores/settingsStore'

interface SettingsPanelProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function SettingsPanel({ open, onOpenChange }: SettingsPanelProps) {
  const { settings, loadSettings, updateSettings, exportSettings, importSettings } =
    useSettingsStore()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [importError, setImportError] = useState<string | null>(null)

  useEffect(() => {
    loadSettings()
  }, [loadSettings])

  const handleExport = async () => {
    const data = await exportSettings()
    const blob = new Blob([data], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'claude-code-manager-settings.json'
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    try {
      const text = await file.text()
      const success = await importSettings(text)
      if (success) {
        setImportError(null)
      } else {
        setImportError('Invalid settings file format')
      }
    } catch {
      setImportError('Failed to read settings file')
    }

    // Reset file input
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Settings</DialogTitle>
          <DialogDescription>Configure your Claude Code Manager preferences.</DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="general" className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="general">General</TabsTrigger>
            <TabsTrigger value="notifications">Notifications</TabsTrigger>
            <TabsTrigger value="data">Data</TabsTrigger>
          </TabsList>

          <TabsContent value="general" className="space-y-4 pt-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Default Model</label>
              <Input
                value={settings.defaultModel}
                onChange={(e) => updateSettings({ defaultModel: e.target.value })}
                placeholder="claude-sonnet-4-20250514"
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Theme</label>
              <div className="flex gap-2">
                {(['dark', 'light', 'system'] as const).map((theme) => (
                  <Button
                    key={theme}
                    variant={settings.theme === theme ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => updateSettings({ theme })}
                    className="capitalize"
                  >
                    {theme}
                  </Button>
                ))}
              </div>
            </div>
          </TabsContent>

          <TabsContent value="notifications" className="space-y-4 pt-4">
            <div className="flex items-center justify-between">
              <div>
                <label className="text-sm font-medium">Desktop Notifications</label>
                <p className="text-sm text-muted-foreground">
                  Show notifications for task completion and errors
                </p>
              </div>
              <Switch
                checked={settings.notificationsEnabled}
                onCheckedChange={(checked) => updateSettings({ notificationsEnabled: checked })}
              />
            </div>

            <Separator />

            <div className="flex items-center justify-between">
              <div>
                <label className="text-sm font-medium">Notification Sound</label>
                <p className="text-sm text-muted-foreground">Play sound with notifications</p>
              </div>
              <Switch
                checked={settings.notificationSound}
                onCheckedChange={(checked) => updateSettings({ notificationSound: checked })}
                disabled={!settings.notificationsEnabled}
              />
            </div>
          </TabsContent>

          <TabsContent value="data" className="space-y-4 pt-4">
            <div className="flex items-center justify-between">
              <div>
                <label className="text-sm font-medium">Auto-save History</label>
                <p className="text-sm text-muted-foreground">
                  Automatically save session output history
                </p>
              </div>
              <Switch
                checked={settings.autoSaveHistory}
                onCheckedChange={(checked) => updateSettings({ autoSaveHistory: checked })}
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Max History Items</label>
              <Input
                type="number"
                value={settings.maxHistoryItems}
                onChange={(e) =>
                  updateSettings({
                    maxHistoryItems: parseInt(e.target.value) || 10000
                  })
                }
                min={100}
                max={100000}
              />
            </div>

            <Separator />

            <div className="space-y-2">
              <label className="text-sm font-medium">Import/Export Settings</label>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={handleExport}>
                  <Download className="w-4 h-4 mr-2" />
                  Export
                </Button>
                <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
                  <Upload className="w-4 h-4 mr-2" />
                  Import
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json"
                  onChange={handleImport}
                  className="hidden"
                />
              </div>
              {importError && <p className="text-sm text-destructive">{importError}</p>}
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
