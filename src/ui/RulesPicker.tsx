import { useState } from 'react';
import { list, put, remove } from '../data/store';
import { OFFICIAL, RULE_FIELDS, withDefaults } from '../rules/rules';
import type { Rules } from '../rules/types';
import { newId } from './Players';
import { Stepper } from './Sheet';

export type RulesSetup = { name: string; rules: Rules };
export const officialRules = (): RulesSetup => ({ name: 'Official', rules: OFFICIAL });

export function RulesPicker({ value, onChange }: { value: RulesSetup; onChange: (v: RulesSetup) => void }) {
  const [open, setOpen] = useState(false);
  const [saveAs, setSaveAs] = useState<string | null>(null);
  const saved = list('rules').sort((a, b) => a.data.name.localeCompare(b.data.name));
  const reserved = /^(official|house)$/i.test(saveAs?.trim() ?? '');
  const set = (c: Partial<Rules>) => {
    const rules = { ...value.rules, ...c };
    const known = [{ name: 'Official', rules: OFFICIAL }, ...saved.map((s) => s.data)].find((s) => JSON.stringify(withDefaults(s.rules)) === JSON.stringify(rules));
    onChange({ name: known?.name ?? 'House', rules });
  };
  return (
    <>
      <div className="chips" role="group" aria-label="Rule sets">
        <button className="chip" aria-pressed={value.name === 'Official'} onClick={() => onChange(officialRules())}>Official</button>
        {saved.map(({ id, data }) => (
          <span className="chip saved" key={id} data-on={value.name === data.name || undefined}>
            <button onClick={() => onChange({ name: data.name, rules: withDefaults(data.rules) })}>★ {data.name}</button>
            <button aria-label={`Delete ${data.name}`} onClick={() => { if (confirm(`Delete the saved rules "${data.name}"?`)) remove('rules', id); }}>×</button>
          </span>
        ))}
        {value.name === 'House' && <button className="chip" aria-pressed>Changed, not saved</button>}
      </div>
      <button className="sub" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? 'Hide the settings' : 'Change the rules'}</button>
      {open && (
        <div className="rules-form">
          {RULE_FIELDS.map((f) => (
            <div className="row" key={f.key}>
              <h3>{f.label}</h3>
              {f.kind === 'pick'
                ? <div className="tabs">{f.options.map(([v, l]) => <button key={v} aria-pressed={value.rules[f.key] === v} onClick={() => set({ [f.key]: v })}>{l}</button>)}</div>
                : <Stepper label={f.label} value={value.rules[f.key]} min={f.min} max={f.max} step={f.step} show={f.zero ? (n) => (n ? String(n) : f.zero!) : undefined} onChange={(n) => set({ [f.key]: n })} />}
            </div>
          ))}
          <label htmlFor="rules-notes">Our own rules, shown during the game</label>
          <textarea id="rules-notes" rows={3} maxLength={1000} placeholder="Wilds can be played as Skips" value={value.rules.notes} onChange={(e) => set({ notes: e.target.value })} />
          {value.name === 'House' && (saveAs === null
            ? <button className="sub" onClick={() => setSaveAs('')}>★ Save these rules</button>
            : <form className="save-as" onSubmit={(e) => { e.preventDefault(); const name = saveAs.trim(); const old = saved.find((s) => s.data.name === name); if (!name || reserved || (old && !confirm(`Replace the saved rules "${name}"?`))) return; put('rules', old?.id ?? newId(), { name, rules: value.rules }); onChange({ ...value, name }); setSaveAs(null); }}>
                <input id="rules-name" autoFocus aria-label="Name for these rules" placeholder="Name these rules" maxLength={30} value={saveAs} onChange={(e) => setSaveAs(e.target.value)} /><button className="main" disabled={!saveAs.trim() || reserved}>Save</button>{reserved && <span className="warn">That name is taken</span>}</form>)}
        </div>
      )}
    </>
  );
}
