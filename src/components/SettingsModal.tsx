import { X } from 'lucide-react';
import { CameraMode, GameSettings } from '../game/types';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
}

export function SettingsModal({ settings, onChange, onClose }: SettingsModalProps) {
  const update = <K extends keyof GameSettings>(key: K, value: GameSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-3 sm:p-4">
      <div className="mobile-scroll w-full max-w-lg rounded-2xl bg-slate-900 border border-white/15 p-5 sm:p-6 shadow-2xl text-slate-100 max-h-[88dvh] overflow-y-auto">
        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <h2 className="font-display text-xl font-bold tracking-tight">Settings &amp; Camera</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Close Settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-5 pt-5 text-sm">
          {/* Camera Look Mode (Crucial for Laptop Touchpads) */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="font-semibold text-slate-200">Camera Control Mode</span>
              <span className="text-xs text-slate-400">Fixes touchpad issues</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-950 border border-white/10">
              {(
                [
                  ['auto', 'Smart Auto'],
                  ['drag', 'Touchpad Drag'],
                  ['pointerlock', 'Mouse Lock'],
                ] as [CameraMode, string][]
              ).map(([modeId, label]) => (
                <button
                  key={modeId}
                  type="button"
                  onClick={() => update('cameraMode', modeId)}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    settings.cameraMode === modeId
                      ? 'bg-sky-500 text-slate-950'
                      : 'text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-xs text-slate-400">
              Tip: Arrow keys or I/J/K/L also rotate the camera smoothly anytime.
            </p>
          </div>

          {/* Horizontal & Vertical Sensitivity */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <div className="flex justify-between text-xs font-medium text-slate-300 mb-1.5">
                <span>Horizontal Sensitivity</span>
                <span className="font-mono-tabular">{settings.sensitivityX.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={0.3}
                max={2.5}
                step={0.05}
                value={settings.sensitivityX}
                onChange={(e) => update('sensitivityX', parseFloat(e.target.value))}
                className="w-full accent-sky-400 cursor-pointer"
              />
            </label>

            <label className="block">
              <div className="flex justify-between text-xs font-medium text-slate-300 mb-1.5">
                <span>Vertical Sensitivity</span>
                <span className="font-mono-tabular">{settings.sensitivityY.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={0.3}
                max={2.5}
                step={0.05}
                value={settings.sensitivityY}
                onChange={(e) => update('sensitivityY', parseFloat(e.target.value))}
                className="w-full accent-sky-400 cursor-pointer"
              />
            </label>
          </div>

          {/* Invert Y & Shadows */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex items-center justify-between rounded-xl bg-slate-950/70 border border-white/10 px-4 py-3 cursor-pointer">
              <span className="text-xs font-semibold text-slate-200">Invert Camera Y-Axis</span>
              <input
                type="checkbox"
                checked={settings.invertY}
                onChange={(e) => update('invertY', e.target.checked)}
                className="w-4 h-4 accent-sky-400"
              />
            </label>

            <label className="flex items-center justify-between rounded-xl bg-slate-950/70 border border-white/10 px-4 py-3 cursor-pointer">
              <span className="text-xs font-semibold text-slate-200">Dynamic Shadows</span>
              <input
                type="checkbox"
                checked={settings.shadows}
                onChange={(e) => update('shadows', e.target.checked)}
                className="w-4 h-4 accent-sky-400"
              />
            </label>
          </div>

          {/* Audio Sliders */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <div className="flex justify-between text-xs font-medium text-slate-300 mb-1.5">
                <span>Master Volume</span>
                <span className="font-mono-tabular">{Math.round(settings.masterVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.masterVolume}
                onChange={(e) => update('masterVolume', parseFloat(e.target.value))}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </label>

            <label className="block">
              <div className="flex justify-between text-xs font-medium text-slate-300 mb-1.5">
                <span>SFX Volume</span>
                <span className="font-mono-tabular">{Math.round(settings.sfxVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.sfxVolume}
                onChange={(e) => update('sfxVolume', parseFloat(e.target.value))}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </label>
          </div>

          {/* Touch Controls Override */}
          <div>
            <span className="block font-semibold text-slate-200 mb-2">On-Screen Touch Controls</span>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-950 border border-white/10">
              {(['auto', 'on', 'off'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => update('touchMode', t)}
                  className={`py-2 px-3 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer ${
                    settings.touchMode === t
                      ? 'bg-sky-500 text-slate-950'
                      : 'text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-white/10 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-sm transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
