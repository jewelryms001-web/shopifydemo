'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  MODEL_FACE_AUDIENCE_LABELS,
  type ModelFaceAudience,
} from '@/lib/model-face-audience';
import type { ModelFaceRow } from '@/lib/model-faces-pg';
import styles from './portal.module.css';

type AudienceBlock = {
  id: ModelFaceAudience;
  label: string;
  faces: ModelFaceRow[];
};

export function ModelFacesSection() {
  const [audiences, setAudiences] = useState<AudienceBlock[]>([]);
  const [imgbbOk, setImgbbOk] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState<ModelFaceAudience | null>(null);

  const load = useCallback(async () => {
    setError('');
    const res = await fetch('/api/model-faces');
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Could not load model faces');
      setLoading(false);
      return;
    }
    setAudiences(data.audiences ?? []);
    setImgbbOk(Boolean(data.imgbbConfigured));
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function onUpload(audience: ModelFaceAudience, form: HTMLFormElement) {
    setUploading(audience);
    setError('');
    const fd = new FormData(form);
    fd.set('audience', audience);
    fd.set(
      'rightsConfirmed',
      form.querySelector<HTMLInputElement>('input[name="rightsConfirm"]')?.checked
        ? 'true'
        : 'false',
    );
    const res = await fetch('/api/model-faces', { method: 'POST', body: fd });
    let data: { error?: string; code?: string } = {};
    try {
      data = await res.json();
    } catch {
      data = { error: `Upload failed (HTTP ${res.status})` };
    }
    setUploading(null);
    if (!res.ok) {
      const hint = data.code ? ` [${data.code}]` : '';
      setError((data.error || 'Upload failed') + hint);
      return;
    }
    form.reset();
    await load();
  }

  async function setDefault(id: string) {
    await fetch(`/api/model-faces/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isDefault: true }),
    });
    await load();
  }

  async function removeFace(id: string, name: string) {
    if (!window.confirm(`Delete model face "${name}"?`)) return;
    await fetch(`/api/model-faces/${id}`, { method: 'DELETE' });
    await load();
  }

  if (loading) {
    return <p className={styles.lookupHint}>Loading model faces…</p>;
  }

  return (
    <section className={styles.lookupHelp} style={{ marginTop: '1.5rem' }}>
      <h2 className={styles.lookupHeading}>Model faces (AI views)</h2>
      <p className={styles.lookupHelpText}>
        Upload reference faces by section — Men, Women, Kids, Unisex. The portal uploads to{' '}
        <strong>ImgBB</strong> using <code className={styles.lookupCode}>IMGBB_API_KEY</code> on
        Render and stores the URL in Postgres. Runs write <strong>Model face ID</strong> on the sheet
        (not the image bytes). Image generation (A2+) reads the face from the portal by ID.
      </p>
      {!imgbbOk && (
        <p className={styles.lookupWarn}>
          Add <code className={styles.lookupCode}>IMGBB_API_KEY</code> to portal env before
          uploading.
        </p>
      )}
      {error && <p className={styles.lookupWarn}>{error}</p>}

      {audiences.map((block) => (
        <div key={block.id} className={styles.lookupPreview} style={{ marginTop: '1rem' }}>
          <h3 className={styles.lookupSubheading}>{block.label}</h3>
          {block.faces.length === 0 ? (
            <p className={styles.lookupHint}>No faces yet — add one below.</p>
          ) : (
            <ul className={styles.lookupHelpList}>
              {block.faces.map((f) => (
                <li key={f.id}>
                  <img
                    src={f.imgbbDisplayUrl}
                    alt=""
                    width={48}
                    height={48}
                    style={{ objectFit: 'cover', borderRadius: 6, verticalAlign: 'middle' }}
                  />{' '}
                  <strong>{f.name}</strong>{' '}
                  <span className={styles.lookupPill}>{f.id}</span>
                  {f.isDefault && <span className={styles.lookupPill}>default</span>}
                  {!f.isDefault && (
                    <button
                      type="button"
                      className={styles.lookupGhostBtn}
                      onClick={() => setDefault(f.id)}
                    >
                      Set default
                    </button>
                  )}
                  <button
                    type="button"
                    className={styles.lookupGhostBtn}
                    onClick={() => removeFace(f.id, f.name)}
                  >
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          )}

          <form
            className={styles.lookupPreviewFields}
            onSubmit={(e) => {
              e.preventDefault();
              onUpload(block.id, e.currentTarget);
            }}
          >
            <input
              className={styles.lookupInput}
              name="name"
              placeholder="Display name"
              required
              disabled={!imgbbOk || uploading === block.id}
            />
            <input
              type="file"
              name="file"
              accept="image/jpeg,image/png,image/webp"
              required
              disabled={!imgbbOk || uploading === block.id}
            />
            <label className={styles.lookupHint}>
              <input type="checkbox" name="rightsConfirm" required defaultChecked /> I have
              rights to use this face in generated product images
            </label>
            <label className={styles.lookupHint}>
              <input type="checkbox" name="isDefault" value="true" /> Default for{' '}
              {MODEL_FACE_AUDIENCE_LABELS[block.id]}
            </label>
            <button
              type="submit"
              className={styles.lookupPrimaryBtn}
              disabled={!imgbbOk || uploading === block.id}
            >
              {uploading === block.id ? 'Uploading…' : 'Upload face'}
            </button>
          </form>
        </div>
      ))}
    </section>
  );
}
