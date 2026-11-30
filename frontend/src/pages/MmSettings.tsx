import { useState, useEffect } from 'react';
import {
  Save,
  Moon,
  Sun,
  Lock,
  Database,
  FolderCog,
  Download,
  CheckCircle2,
  X,
  Shield,
  RotateCcw,
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { settingsApi } from '@/api/settings';
import { backupsApi } from '@/api/backups';
import { useToast } from '@/hooks/use-toast';
import { useTheme } from '@/hooks/use-theme';

export default function MmSettingsPage() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { theme, setTheme } = useTheme();

  const { data: settings } = useQuery({
    queryKey: ['settings'],
    queryFn: settingsApi.get,
  });

  // Security & Protection
  const [protectionEnabled, setProtectionEnabled] = useState(true);
  const [showChangePinModal, setShowChangePinModal] = useState(false);
  const [showDisablePinModal, setShowDisablePinModal] = useState(false);
  const [disablePinInput, setDisablePinInput] = useState('');
  const [disablePinError, setDisablePinError] = useState('');
  const [isVerifyingDisable, setIsVerifyingDisable] = useState(false);

  // Change PIN fields
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinChangeError, setPinChangeError] = useState('');
  const [isChangingPin, setIsChangingPin] = useState(false);

  // Restore Modal State
  const [showRestoreModal, setShowRestoreModal] = useState(false);
  const [restoreSelectedFile, setRestoreSelectedFile] = useState<string>('MM_Billing_Backup.db');
  const [restorePin, setRestorePin] = useState('');
  const [restoreError, setRestoreError] = useState('');
  const [isRestoring, setIsRestoring] = useState(false);

  useEffect(() => {
    if (settings?.security) {
      if (settings.security.bill_edit_protection_enabled !== undefined) {
        setProtectionEnabled(settings.security.bill_edit_protection_enabled !== 'false');
      }
    }
  }, [settings?.security]);

  const handleToggleProtection = (checked: boolean) => {
    if (!checked && protectionEnabled) {
      setDisablePinInput('');
      setDisablePinError('');
      setShowDisablePinModal(true);
    } else if (checked && !protectionEnabled) {
      settingsApi.bulkUpdate([{ key: 'bill_edit_protection_enabled', value: 'true', group: 'security' }]).then(() => {
        setProtectionEnabled(true);
        qc.invalidateQueries({ queryKey: ['settings'] });
        toast({ title: 'Bill Edit Protection Enabled', variant: 'success' });
      });
    }
  };

  const confirmDisableProtection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disablePinInput.trim()) {
      setDisablePinError('Please enter current Security PIN.');
      return;
    }
    setIsVerifyingDisable(true);
    setDisablePinError('');
    try {
      const res = await settingsApi.verifyPin(disablePinInput.trim());
      if (!res.valid && !res.data?.valid) {
        setDisablePinError('Incorrect Security PIN.');
        setIsVerifyingDisable(false);
        return;
      }
      await settingsApi.bulkUpdate(
        [{ key: 'bill_edit_protection_enabled', value: 'false', group: 'security' }],
        disablePinInput.trim()
      );
      setProtectionEnabled(false);
      setShowDisablePinModal(false);
      qc.invalidateQueries({ queryKey: ['settings'] });
      toast({ title: 'Bill Edit Protection Disabled', variant: 'default' });
    } catch (err: any) {
      setDisablePinError(err.message || 'Failed to disable protection.');
    } finally {
      setIsVerifyingDisable(false);
    }
  };

  const handleSaveNewPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPin.trim()) {
      setPinChangeError('Current Security PIN is required.');
      return;
    }
    if (!newPin.trim()) {
      setPinChangeError('New PIN cannot be empty.');
      return;
    }
    if (newPin.trim().length < 4) {
      setPinChangeError('New PIN must be at least 4 digits/characters.');
      return;
    }
    if (newPin !== confirmPin) {
      setPinChangeError('New PIN and Confirm PIN do not match.');
      return;
    }

    setIsChangingPin(true);
    setPinChangeError('');
    try {
      const verifyRes = await settingsApi.verifyPin(currentPin.trim());
      if (!verifyRes.valid && !verifyRes.data?.valid) {
        setPinChangeError('Current Security PIN is incorrect.');
        setIsChangingPin(false);
        return;
      }
      await settingsApi.bulkUpdate(
        [{ key: 'bill_edit_password', value: newPin.trim(), group: 'security' }],
        currentPin.trim()
      );
      setShowChangePinModal(false);
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      qc.invalidateQueries({ queryKey: ['settings'] });
      toast({ title: 'Security PIN updated successfully!', variant: 'success' });
    } catch (err: any) {
      setPinChangeError(err.message || 'Failed to update PIN.');
    } finally {
      setIsChangingPin(false);
    }
  };

  // Database Backup Management
  const [customBackupDir, setCustomBackupDir] = useState('');
  const [editingDir, setEditingDir] = useState(false);

  const { data: backupData, refetch: refetchBackupData } = useQuery({
    queryKey: ['backups', 'list'],
    queryFn: backupsApi.list,
  });

  useEffect(() => {
    if (backupData?.backupDir) {
      setCustomBackupDir(backupData.backupDir);
    }
  }, [backupData?.backupDir]);

  const createBackupMutation = useMutation({
    mutationFn: backupsApi.create,
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['backups'] });
      refetchBackupData();
      toast({
        title: 'Database backup created!',
        description: `Snapshot ${data?.name || 'MM_Billing_Backup.db'} saved.`,
        variant: 'success',
      });
    },
    onError: (err: Error) => {
      toast({ title: 'Backup failed', description: err.message, variant: 'destructive' });
    },
  });

  const updateDirMutation = useMutation({
    mutationFn: (dir: string) => backupsApi.setLocation(dir),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['backups'] });
      refetchBackupData();
      setEditingDir(false);
      toast({ title: 'Backup folder updated', variant: 'success' });
    },
    onError: (err: Error) => {
      toast({ title: 'Could not change folder', description: err.message, variant: 'destructive' });
    },
  });

  const handlePerformRestore = async () => {
    if (!restoreSelectedFile) return;
    setIsRestoring(true);
    setRestoreError('');
    try {
      await backupsApi.restore(restoreSelectedFile, restorePin.trim() || undefined);
      toast({
        title: 'Database restored successfully!',
        description: 'Reloading to reflect restored bills, products, and settings...',
        variant: 'success',
      });
      setShowRestoreModal(false);
      setTimeout(() => {
        window.location.reload();
      }, 1000);
    } catch (err: any) {
      setRestoreError(err?.message || 'Restore failed. Check security PIN if protection is enabled.');
    } finally {
      setIsRestoring(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl pb-12">
      {/* Page Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Shield className="h-6 w-6 text-brand-700" />
          MM Settings
        </h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Configure wholesale billing security, user protection PIN, and automated database backups.
        </p>
      </div>

      <div className="space-y-6">
        {/* Bill Edit Protection Card */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm flex items-center gap-2">
                <Lock className="h-4 w-4 text-brand-600" />
                Bill Edit &amp; Cancel Protection
              </CardTitle>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                  protectionEnabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {protectionEnabled ? 'Enabled' : 'Disabled'}
              </span>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <label className="flex items-center justify-between gap-3 text-xs cursor-pointer rounded-lg border border-slate-200 p-3 bg-slate-50/50 hover:bg-slate-50 transition-colors">
              <div>
                <span className="font-semibold text-slate-800 block">Require Security PIN for Edits &amp; Cancels</span>
                <span className="text-muted-foreground block text-[11px]">
                  Blocks editing or cancelling saved invoices until PIN is verified against the server.
                </span>
              </div>
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-slate-300 text-brand-600 accent-brand-600 shrink-0 cursor-pointer"
                checked={protectionEnabled}
                onChange={(e) => handleToggleProtection(e.target.checked)}
              />
            </label>

            <div className="flex items-center justify-between rounded-lg border border-slate-200 p-3 bg-white">
              <div>
                <p className="text-xs font-semibold text-slate-800">Security PIN / Password</p>
                <p className="text-[11px] text-muted-foreground">
                  {protectionEnabled ? 'PIN protection is active and securely gating bill changes.' : 'Protection is currently turned off.'}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-xs h-8"
                onClick={() => {
                  setPinChangeError('');
                  setCurrentPin('');
                  setNewPin('');
                  setConfirmPin('');
                  setShowChangePinModal(true);
                }}
              >
                Change PIN…
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Dedicated Database Backup & Storage Card */}
        <Card className="border-brand-200/80 bg-brand-50/20 shadow-xs">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm flex items-center gap-2">
                <Database className="h-4 w-4 text-brand-700" />
                Database Backup &amp; Storage
              </CardTitle>
              <CardDescription className="text-xs text-muted-foreground">
                Default location: C: drive User Documents. Safely stores live database snapshots.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setRestoreError('');
                  setRestorePin('');
                  setShowRestoreModal(true);
                }}
                className="h-8 text-xs font-medium"
              >
                <RotateCcw className="h-3.5 w-3.5 mr-1.5 text-slate-600" />
                Restore…
              </Button>
              <Button
                size="sm"
                onClick={() => createBackupMutation.mutate()}
                disabled={createBackupMutation.isPending}
                className="h-8 text-xs bg-brand-700 hover:bg-brand-800 text-white font-medium"
              >
                <Save className="h-3.5 w-3.5 mr-1.5" />
                {createBackupMutation.isPending ? 'Backing up…' : 'Backup Now'}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="rounded-lg border border-brand-200 bg-white p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                  <FolderCog className="h-3.5 w-3.5 text-brand-700" />
                  Active Backup Folder:
                </span>
                <div className="flex items-center gap-2">
                  {editingDir ? (
                    <>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 text-[11px] px-2 text-muted-foreground"
                        onClick={() => setEditingDir(false)}
                      >
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        className="h-6 text-[11px] px-2 bg-brand-700 text-white"
                        disabled={updateDirMutation.isPending}
                        onClick={() => customBackupDir.trim() && updateDirMutation.mutate(customBackupDir.trim())}
                      >
                        Save Folder
                      </Button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="text-[11px] text-brand-700 hover:underline font-medium"
                        onClick={() => setEditingDir(true)}
                      >
                        Change Location
                      </button>
                      {backupData?.isCustomBackupDir && (
                        <button
                          type="button"
                          className="text-[11px] text-slate-500 hover:text-slate-800 hover:underline"
                          onClick={() => updateDirMutation.mutate('')}
                          title="Revert to C:\Users\<User>\Documents\MM Billing Backups"
                        >
                          Use Default Documents
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>

              {editingDir ? (
                <div className="space-y-1">
                  <Input
                    value={customBackupDir}
                    onChange={(e) => setCustomBackupDir(e.target.value)}
                    placeholder="e.g. D:\My Backups or C:\Users\Username\Documents\MM Billing Backups"
                    className="text-xs h-8 font-mono"
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Enter any valid local drive directory. Folder will be created automatically if missing.
                  </p>
                </div>
              ) : (
                <div className="flex items-center justify-between bg-slate-50 px-2.5 py-1.5 rounded border border-slate-200 font-mono text-[11px] text-slate-700 select-all">
                  <span>{backupData?.backupDir || 'C:\\Users\\...\\Documents\\MM Billing Backups'}</span>
                  <span className="text-[10px] uppercase font-sans font-semibold px-1.5 py-0.5 rounded bg-brand-100 text-brand-800 shrink-0 ml-2">
                    {backupData?.isCustomBackupDir ? 'Custom' : 'Default Documents'}
                  </span>
                </div>
              )}
            </div>

            {backupData?.backups && backupData.backups.length > 0 ? (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-slate-700 flex items-center justify-between">
                  <span>Recent Snapshots</span>
                  <span className="text-[11px] font-normal text-muted-foreground">
                    Primary Snapshot: <code className="text-brand-800 font-bold">MM_Billing_Backup.db</code>
                  </span>
                </p>
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                  {backupData.backups.map((b: any) => (
                    <div
                      key={b.name}
                      className="flex items-center justify-between p-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs"
                    >
                      <div className="flex items-center gap-2 overflow-hidden mr-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                        <div className="truncate">
                          <p className="font-semibold text-slate-800 truncate">{b.name}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {new Date(b.createdAt).toLocaleString('en-IN', {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            })}{' '}
                            • {(b.size / 1024).toFixed(1)} KB
                          </p>
                        </div>
                      </div>
                      <a
                        onClick={() => backupsApi.download(b.name)}
                        className="shrink-0 inline-flex items-center gap-1 text-[11px] font-medium text-brand-700 hover:text-brand-900 bg-brand-50 hover:bg-brand-100 px-2.5 py-1 rounded border border-brand-200 cursor-pointer"
                      >
                        <Download className="h-3 w-3" />
                        Save As…
                      </a>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="text-xs text-muted-foreground bg-white border border-dashed rounded-lg p-3 text-center">
                No backup created yet. Click <strong>Backup Now</strong> to generate your first safety snapshot in Documents.
              </div>
            )}
          </CardContent>
        </Card>

        {/* Theme Switcher */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Appearance</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">Dark Mode</p>
                <p className="text-xs text-muted-foreground">Toggle dark or light theme</p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              >
                {theme === 'dark' ? (
                  <>
                    <Sun className="h-4 w-4 mr-1.5" /> Light
                  </>
                ) : (
                  <>
                    <Moon className="h-4 w-4 mr-1.5" /> Dark
                  </>
                )}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ── MODALS ──────────────────────────────────────────────────── */}
      {/* Modal: Restore Database from Backup */}
      {showRestoreModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-sm font-semibold flex items-center gap-2 text-slate-900">
                <RotateCcw className="h-4 w-4 text-brand-700" />
                Restore Database from Backup
              </h3>
              <button
                type="button"
                className="text-slate-400 hover:text-slate-600"
                onClick={() => setShowRestoreModal(false)}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="text-xs text-slate-600 space-y-2 bg-amber-50 p-3 rounded-lg border border-amber-200">
              <p className="font-semibold text-amber-900">⚠️ Warning: Complete Database Replacement</p>
              <p>
                Restoring will replace the live database with the selected backup snapshot.
                A safety copy of today's database will be saved next to it first.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <Label className="text-xs font-medium">Select Backup File to Restore</Label>
                <select
                  value={restoreSelectedFile}
                  onChange={(e) => setRestoreSelectedFile(e.target.value)}
                  className="w-full mt-1 text-xs font-mono p-2 rounded-md border border-slate-200 bg-white"
                >
                  <option value="MM_Billing_Backup.db">MM_Billing_Backup.db (Latest Snapshot)</option>
                  {backupData?.backups?.filter(b => b.name !== 'MM_Billing_Backup.db').map((b) => (
                    <option key={b.name} value={b.name}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              {protectionEnabled && (
                <div>
                  <Label className="text-xs font-medium">Security PIN Required</Label>
                  <Input
                    type="password"
                    value={restorePin}
                    onChange={(e) => setRestorePin(e.target.value)}
                    placeholder="Enter Security PIN"
                    className="text-xs mt-1"
                  />
                </div>
              )}

              {restoreError && (
                <p className="text-xs text-destructive font-medium">{restoreError}</p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="text-xs"
                onClick={() => setShowRestoreModal(false)}
                disabled={isRestoring}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handlePerformRestore}
                disabled={isRestoring || !restoreSelectedFile}
                className="bg-brand-700 hover:bg-brand-800 text-white text-xs font-medium"
              >
                {isRestoring ? 'Restoring…' : 'Confirm & Restore'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Change Security PIN */}
      {showChangePinModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveNewPin}
            className="bg-card text-card-foreground rounded-xl shadow-soft-lg w-full max-w-sm p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base flex items-center gap-2">
                <Lock className="h-4 w-4 text-brand-600" />
                Change Security PIN
              </h3>
              <Button type="button" variant="ghost" size="icon" onClick={() => setShowChangePinModal(false)} disabled={isChangingPin}>
                <X className="h-4 w-4" />
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Enter your current PIN to verify your authority, then choose a new Security PIN.
            </p>

            <div className="space-y-3">
              <div>
                <Label className="text-xs font-semibold block mb-1">Current PIN</Label>
                <Input
                  type="password"
                  value={currentPin}
                  onChange={(e) => setCurrentPin(e.target.value)}
                  placeholder="Enter current PIN"
                  autoFocus
                  disabled={isChangingPin}
                />
              </div>
              <div>
                <Label className="text-xs font-semibold block mb-1">New PIN</Label>
                <Input
                  type="password"
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value)}
                  placeholder="Enter new PIN"
                  disabled={isChangingPin}
                />
              </div>
              <div>
                <Label className="text-xs font-semibold block mb-1">Confirm New PIN</Label>
                <Input
                  type="password"
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value)}
                  placeholder="Re-enter new PIN"
                  disabled={isChangingPin}
                />
              </div>
            </div>

            {pinChangeError && <p className="text-xs text-destructive font-medium">{pinChangeError}</p>}

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setShowChangePinModal(false)} disabled={isChangingPin}>
                Cancel
              </Button>
              <Button type="submit" disabled={isChangingPin}>
                {isChangingPin ? 'Updating…' : 'Update PIN'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Confirm Disable Protection */}
      {showDisablePinModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form
            onSubmit={confirmDisableProtection}
            className="bg-card text-card-foreground rounded-xl shadow-soft-lg w-full max-w-sm p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base flex items-center gap-2">
                <Lock className="h-4 w-4 text-destructive" />
                Disable Protection
              </h3>
              <Button type="button" variant="ghost" size="icon" onClick={() => setShowDisablePinModal(false)} disabled={isVerifyingDisable}>
                <X className="h-4 w-4" />
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Disabling edit protection allows anyone to edit or cancel saved invoices without entering a PIN. Enter current PIN to confirm.
            </p>

            <div>
              <Label className="text-xs font-semibold block mb-1">Current Security PIN</Label>
              <Input
                type="password"
                value={disablePinInput}
                onChange={(e) => setDisablePinInput(e.target.value)}
                placeholder="Enter current PIN"
                autoFocus
                disabled={isVerifyingDisable}
              />
            </div>

            {disablePinError && <p className="text-xs text-destructive font-medium">{disablePinError}</p>}

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setShowDisablePinModal(false)} disabled={isVerifyingDisable}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive" disabled={isVerifyingDisable}>
                {isVerifyingDisable ? 'Verifying…' : 'Disable Protection'}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
