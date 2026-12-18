'use client';

import { useActionState } from 'react';
import {
  removeBranding,
  saveGameSettingsAction,
  saveSecretsAction,
  saveSystemSettingsAction,
  uploadBranding,
} from '@/app/[locale]/admin/actions';
import type { Messages } from '@/lib/i18n';
import type { GameSettings, SystemSettings } from '@/lib/server/settings';
import { ConfirmButton } from './ConfirmButton';

function Saved({ state, text }: { state: { ok: boolean; error?: string } | null; text: string }) {
  if (!state) return null;
  return state.ok ? <p className="notice">{text}</p> : <p className="form-error">{state.error}</p>;
}

export function GameSettingsForm({ m, settings }: { m: Messages; settings: GameSettings }) {
  const [state, action, pending] = useActionState(saveGameSettingsAction, null);
  const t = m.admin.settings;
  const num = (k: keyof GameSettings, min: number, max: number) => (
    <label>
      {t[k as keyof typeof t]}
      <input type="number" name={k} min={min} max={max} defaultValue={settings[k] as number} required />
    </label>
  );
  const check = (k: keyof GameSettings) => (
    <label className="check">
      <input type="checkbox" name={k} defaultChecked={settings[k] as boolean} /> {t[k as keyof typeof t]}
    </label>
  );
  return (
    <form action={action} className="form panel admin-form">
      <div className="grid-2">
        {num('minPlayers', 2, 10)}
        {num('maxPlayers', 2, 10)}
        {num('initialHandSize', 1, 15)}
        {num('turnSeconds', 10, 300)}
        {num('unoPenalty', 0, 6)}
      </div>
      <p className="hint">{t.limitsHint}</p>
      {check('allowPublicRooms')}
      {check('allowPrivateRooms')}
      {check('soundsEnabled')}
      {check('animationsEnabled')}
      {check('maintenance')}
      <p className="hint">{t.maintenanceHint}</p>
      <h3>{t.houseRules}</h3>
      <p className="hint">{t.houseRulesHint}</p>
      <Saved state={state} text={t.saved} />
      <button className="btn btn-primary" disabled={pending}>
        {t.save}
      </button>
    </form>
  );
}

export function SystemSettingsForm({ m, settings }: { m: Messages; settings: SystemSettings }) {
  const [state, action, pending] = useActionState(saveSystemSettingsAction, null);
  const t = m.admin.system;
  const pair = (key: 'rulesText' | 'announcement' | 'maintenanceMessage', rows: number) => (
    <fieldset className="pair">
      <legend>{t[key]}</legend>
      <label>
        {t.uk}
        <textarea name={`${key}.uk`} rows={rows} defaultValue={settings[key].uk} />
      </label>
      <label>
        {t.en}
        <textarea name={`${key}.en`} rows={rows} defaultValue={settings[key].en} />
      </label>
    </fieldset>
  );
  return (
    <form action={action} className="form panel admin-form">
      <h2>{t.general}</h2>
      <label>
        {t.projectName}
        <input name="projectName" defaultValue={settings.projectName} maxLength={60} required />
      </label>
      <h2>{t.texts}</h2>
      {pair('announcement', 2)}
      {pair('maintenanceMessage', 2)}
      {pair('rulesText', 8)}
      <h2>{t.auth}</h2>
      <label className="check">
        <input type="checkbox" name="emailSignupEnabled" defaultChecked={settings.emailSignupEnabled} /> {t.emailSignup}
      </label>
      <label className="check">
        <input type="checkbox" name="googleEnabled" defaultChecked={settings.googleEnabled} /> {t.google}
      </label>
      <label className="check">
        <input type="checkbox" name="twitchEnabled" defaultChecked={settings.twitchEnabled} /> {t.twitch}
      </label>
      <Saved state={state} text={m.admin.settings.saved} />
      <button className="btn btn-primary" disabled={pending}>
        {m.admin.settings.save}
      </button>
    </form>
  );
}

export function BrandingForm({ m, kind, url }: { m: Messages; kind: 'logo' | 'favicon'; url: string | null }) {
  const [state, action, pending] = useActionState(uploadBranding.bind(null, kind), null);
  const t = m.admin.system;
  return (
    <div className="panel">
      <h2>{t[kind]}</h2>
      <div className="avatar-row">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {url && <img src={url} alt="" className="brand-preview" />}
        <form action={action} className="avatar-form">
          <input type="file" name="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" required />
          <button className="btn btn-small" disabled={pending}>
            {t.upload}
          </button>
        </form>
        {url && <ConfirmButton action={() => removeBranding(kind)} label={t.remove} />}
      </div>
      <p className="hint">{t.imageHint}</p>
      {state && !state.ok && <p className="form-error">{t.imageHint}</p>}
    </div>
  );
}

export interface SecretField {
  key: string;
  label: string;
  current: string;
  secret: boolean;
}

export function SecretsForm({ m, groups, callbacks }: { m: Messages; groups: { title: string; fields: SecretField[] }[]; callbacks: string[] }) {
  const [state, action, pending] = useActionState(saveSecretsAction, null);
  const t = m.admin.system;
  return (
    <form action={action} className="form panel admin-form" autoComplete="off">
      <h2>{t.secrets}</h2>
      <p className="hint">{t.secretsHint}</p>
      {callbacks.map((c) => (
        <p key={c} className="small">
          {t.callback}: <code>{c}</code>
        </p>
      ))}
      {groups.map((g) => (
        <fieldset key={g.title} className="pair">
          <legend>{g.title}</legend>
          {g.fields.map((f) => (
            <label key={f.key}>
              {f.label}{' '}
              <span className="hint">
                ({t.current}: {f.current || t.notSet})
              </span>
              <input name={f.key} type={f.secret ? 'password' : 'text'} autoComplete="new-password" />
            </label>
          ))}
        </fieldset>
      ))}
      <Saved state={state} text={m.admin.settings.saved} />
      <button className="btn btn-primary" disabled={pending}>
        {t.saveSecrets}
      </button>
    </form>
  );
}
