import { useState, type CSSProperties } from 'react';
import { list, put, remove, useStore, type Profile } from '../data/store';
import { Art, Avatar, COLORS, GRAPHICS, paint } from './look';
import { Page } from './Page';
import { Sheet } from './Sheet';

/** Squares and shrinks a photo on the device, so it is only a few KB to store and sync. */
export async function shrinkPhoto(file: Blob, size = 256): Promise<string> {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const side = Math.min(img.width, img.height);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d')!;
  x.fillStyle = '#fff';
  x.fillRect(0, 0, size, size);
  x.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
  img.close();
  return c.toDataURL('image/jpeg', 0.8);
}

/** Players in the order they were added. */
export const profiles = () => list('profile').sort((a, b) => a.id.localeCompare(b.id));
/** Ids start with the time, so they sort by age. */
export const newId = () => Date.now().toString(36).padStart(9, '0') + '-' + crypto.randomUUID().slice(0, 8);

export function ProfileSheet({ id, onClose, onSaved }: { id: string | null; onClose: () => void; onSaved?: (id: string) => void }) {
  const old = id ? profiles().find((p) => p.id === id)?.data : null;
  const taken = profiles().filter((p) => p.id !== id).map((p) => p.data.color);
  const [p, setP] = useState<Profile>(old ?? { name: '', photo: null, color: Object.keys(COLORS).find((c) => !taken.includes(c)) ?? 'blue', graphic: Object.keys(GRAPHICS)[taken.length % 7] });
  const [error, setError] = useState('');
  const [sure, setSure] = useState(false);
  const pick = async (f: File | undefined) => {
    if (!f) return;
    try { setP({ ...p, photo: await shrinkPhoto(f) }); setError(''); } catch { setError('That file could not be read as a photo.'); }
  };
  const save = () => { const key = id ?? newId(); put('profile', key, { ...p, name: p.name.trim() }); onSaved?.(key); onClose(); };
  return (
    <Sheet title={id ? 'Edit player' : 'New player'} onClose={onClose}>
      <div className="preview" style={paint(p.color)}><Art id={p.graphic} />
        {p.photo ? <img className="av" src={p.photo} alt="" /> : <Avatar profileId={null} name={p.name || '?'} colorId={p.color} />}
        <b>{p.name || 'Name'}</b></div>
      <label htmlFor="player-name">Name</label>
      <input id="player-name" value={p.name} maxLength={20} autoComplete="off" onChange={(e) => setP({ ...p, name: e.target.value })} />
      <div className="pair">
        <label className="file" htmlFor="player-photo">{p.photo ? 'Change photo' : 'Add a photo'}<input id="player-photo" type="file" accept="image/*" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} /></label>
        {p.photo && <button className="sub" onClick={() => setP({ ...p, photo: null })}>Remove photo</button>}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <h3>Color</h3>
      <div className="swatches">{Object.entries(COLORS).map(([k, c]) => <button key={k} style={{ background: c.bg }} aria-label={c.name} aria-pressed={p.color === k} onClick={() => setP({ ...p, color: k })} />)}</div>
      <h3>Background</h3>
      <div className="swatches">{Object.entries(GRAPHICS).map(([k, a]) => <button key={k} style={paint(p.color) as CSSProperties} className="g-swatch" aria-label={a.name} aria-pressed={p.graphic === k} onClick={() => setP({ ...p, graphic: k })}><Art id={k} /></button>)}</div>
      <button className="main" disabled={!p.name.trim()} onClick={save}>Save player</button>
      {id && <button className="sub danger" onClick={() => { if (!sure) return setSure(true); remove('profile', id); onClose(); }}>{sure ? 'Tap again to remove. Past games are kept.' : 'Remove player'}</button>}
    </Sheet>
  );
}

export function Players() {
  useStore();
  const [edit, setEdit] = useState<string | null | undefined>(undefined);
  return (
    <Page title="Players">
      <div className="tiles">
        {profiles().map(({ id, data }) => (
          <button key={id} className="ptile" style={paint(data.color)} onClick={() => setEdit(id)}><Art id={data.graphic} /><Avatar profileId={id} name={data.name} colorId={data.color} /><b>{data.name}</b></button>
        ))}
        <button className="ptile add" onClick={() => setEdit(null)}><span className="num">+</span><b>Add a player</b></button>
      </div>
      {edit !== undefined && <ProfileSheet id={edit} onClose={() => setEdit(undefined)} />}
    </Page>
  );
}
