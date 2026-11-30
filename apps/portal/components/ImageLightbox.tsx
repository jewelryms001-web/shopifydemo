'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import styles from './portal.module.css';

type Props = {
  open: boolean;
  src: string;
  alt?: string;
  caption?: string;
  onClose: () => void;
};

export function ImageLightbox({ open, src, alt = '', caption, onClose }: Props) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const [portalReady, setPortalReady] = useState(false);

  useEffect(() => {
    setPortalReady(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open || !src || !portalReady) return null;

  const overlay = (
    <div className={styles.imageLightboxBackdrop} onClick={onClose} role="presentation">
      <div
        className={styles.imageLightboxDialog}
        role="dialog"
        aria-modal="true"
        aria-label={caption ? undefined : alt || 'Full-size product image'}
        aria-labelledby={caption ? titleId : undefined}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          ref={closeRef}
          type="button"
          className={styles.imageLightboxClose}
          onClick={onClose}
          aria-label="Close image"
        >
          <X size={22} aria-hidden />
        </button>
        {caption && (
          <p id={titleId} className={styles.imageLightboxCaption}>
            {caption}
          </p>
        )}
        <img
          src={src}
          alt={alt}
          className={styles.imageLightboxImg}
          decoding="async"
          fetchPriority="high"
        />
      </div>
    </div>
  );

  return createPortal(overlay, document.body);
}