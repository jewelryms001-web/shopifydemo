'use client';

import { useEffect, useState } from 'react';
import { Copy, ExternalLink, Tag } from 'lucide-react';
import type { ProductRecord } from '@/lib/product-types';
import { resolveVariantBuildPlan, variantBuildSourceLabel } from '@/lib/variant-source';
import { pipelineIcon } from '@/lib/pipeline-icons';
import {
  previewCardImageUrl,
  previewLightboxImageUrl,
  previewThumbImageUrl,
} from '@/lib/preview-image-url';
import { ImageLightbox } from './ImageLightbox';
import styles from './portal.module.css';

type Props = {
  product: ProductRecord | null;
  live?: boolean;
  /** Bumps image cache when user clicks Refresh preview. */
  refreshKey?: number;
  /** During a run, sync active tab (0 Front, 1 Side, 2 Material) with sticky stage copy. */
  preferredViewIndex?: number;
  onCopy?: (label: string, text: string) => void;
};

export function ShopifyPreviewCard({
  product,
  live,
  refreshKey = 0,
  preferredViewIndex,
  onCopy,
}: Props) {
  const [activeView, setActiveView] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  useEffect(() => {
    setActiveView(0);
    setLightboxOpen(false);
  }, [product?.sku, product?.generatedFrontUrl, product?.generatedBackUrl, product?.generatedMaterialUrl]);

  useEffect(() => {
    if (preferredViewIndex == null) return;
    const idx = Math.min(2, Math.max(0, preferredViewIndex));
    setActiveView(idx);
  }, [preferredViewIndex]);

  if (!product) {
    const Bag = pipelineIcon('bag');
    return (
      <section className={styles.shopifyCard} aria-label="Shopify preview">
        <div className={styles.shopifyEmpty}>
          <span className={styles.placeholderIcon}>
            <Bag size={28} strokeWidth={1.5} aria-hidden />
          </span>
          <span>Paste a product URL and run — preview appears here</span>
        </div>
      </section>
    );
  }

  const withRefresh = (url: string) =>
    url && refreshKey > 0 ? `${url}${url.includes('?') ? '&' : '?'}portalRefresh=${refreshKey}` : url;

  const viewSlots = [
    { label: 'Front', url: product.generatedFrontUrl || product.generatedImageUrl || '' },
    { label: 'Side', url: product.generatedBackUrl || '' },
    { label: 'Material', url: product.generatedMaterialUrl || '' },
  ];
  const multiView = Boolean(product.generatedBackUrl || product.generatedMaterialUrl);

  const selectedGenerated = viewSlots[activeView]?.url || viewSlots.find((slot) => slot.url)?.url || '';
  const rawImage = multiView
    ? selectedGenerated
    : product.shopifyImageUrl || product.generatedImageUrl || product.productImageUrl;
  const previewImage = withRefresh(rawImage);
  const cardImageSrc = previewCardImageUrl(previewImage);
  const lightboxSrc = previewLightboxImageUrl(previewImage);
  const previewCaption = multiView ? viewSlots[activeView]?.label || 'Generated view' : 'Product image';
  const imageAlt = product.imageAlt || product.title || 'Product preview';
  const sameGenerated =
    multiView &&
    viewSlots.every((slot) => slot.url) &&
    new Set(viewSlots.map((slot) => slot.url)).size === 1;
  const variantPlan = resolveVariantBuildPlan(product);
  const variantCount = product.variantBuildCount ?? variantPlan.shopifyVariantCount;
  const variantSourceLabel = variantBuildSourceLabel(
    product.variantBuildSource || variantPlan.source,
  );

  return (
    <section
      className={[styles.shopifyCard, styles.shopifyCardAdmin, live ? styles.shopifyCardLive : '']
        .filter(Boolean)
        .join(' ')}
      aria-label="Shopify product preview"
      aria-live="polite"
    >
      <header className={styles.shopifyAdminBar}>
        <span className={styles.shopifyAdminPill}>{product.status || 'Draft'}</span>
        {product.qaStatus && (
          <span
            className={
              product.qaStatus === 'PASS' ? styles.shopifyQaPass : styles.shopifyQaWarn
            }
          >
            QA {product.qaStatus}
            {product.aiScore != null ? ` · ${product.aiScore}` : ''}
          </span>
        )}
      </header>

      <div className={styles.shopifyAdminBody}>
        <div className={multiView ? styles.viewGallery : styles.shopifyMediaTall}>
          {previewImage ? (
            <button
              type="button"
              className={styles.shopifyImgOpenBtn}
              onClick={() => setLightboxOpen(true)}
              aria-label={`View full-size ${previewCaption.toLowerCase()}`}
            >
              <img
                src={cardImageSrc}
                srcSet={
                  cardImageSrc !== previewImage ? `${cardImageSrc} 1x, ${lightboxSrc} 2x` : undefined
                }
                sizes="(max-width: 900px) 42vw, 280px"
                alt={imageAlt}
                className={styles.shopifyImg}
                decoding="async"
              />
            </button>
          ) : (
            <div className={styles.shopifyMediaPlaceholder}>No image</div>
          )}
          {multiView && (
            <>
              <div className={styles.viewStrip} role="tablist" aria-label="Generated views">
                {viewSlots.map((slot, index) => (
                  <button
                    key={slot.label}
                    type="button"
                    role="tab"
                    aria-selected={index === activeView}
                    className={[
                      styles.viewThumb,
                      index === activeView ? styles.viewThumbActive : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    onClick={() => setActiveView(index)}
                    disabled={!slot.url}
                  >
                    {slot.url ? (
                      <img
                        src={previewThumbImageUrl(withRefresh(slot.url))}
                        alt=""
                        decoding="async"
                        loading="lazy"
                      />
                    ) : (
                      <span className={styles.viewThumbEmpty}>—</span>
                    )}
                    <span className={styles.viewThumbLabel}>{slot.label}</span>
                  </button>
                ))}
              </div>
              {sameGenerated && (
                <p className={styles.viewSameWarn}>
                  Front, side, and material URLs are the same image. Re-run after the Cloudinary upload fix.
                </p>
              )}
            </>
          )}
        </div>

        <ImageLightbox
          open={lightboxOpen && !!previewImage}
          src={lightboxSrc}
          alt={imageAlt}
          caption={previewCaption}
          onClose={() => setLightboxOpen(false)}
        />

        <div className={styles.shopifyAdminMeta}>
          <p className={styles.shopifyVendor}>{product.vendor || 'Vendor'}</p>
          <h2 className={styles.shopifyTitle}>{product.title}</h2>
          <p className={styles.shopifyPrice}>
            £{product.price || product.competitorPrice || '—'}
            {variantCount > 0 && (
              <span className={styles.variantCount}>
                {variantCount} variants · {variantSourceLabel}
              </span>
            )}
          </p>

          {product.tags && (
            <p className={styles.shopifyTags}>
              <Tag size={12} aria-hidden />
              {product.tags.split(',').slice(0, 4).join(' · ')}
            </p>
          )}

          {product.description && (
            <div
              className={styles.shopifyDescHtml}
              dangerouslySetInnerHTML={{ __html: product.description }}
            />
          )}

          <dl className={styles.shopifyMiniDl}>
            <div>
              <dt title="Same slug as Shopify admin → Product → Search engine listing → URL handle">
                Handle
              </dt>
              <dd className={styles.handleRow}>
                <span>{product.urlHandle || '—'}</span>
                {product.urlHandle && onCopy && (
                  <button
                    type="button"
                    className={styles.inlineCopyBtn}
                    onClick={() => onCopy('handle', product.urlHandle)}
                    title="Copy Shopify handle"
                    aria-label="Copy URL handle"
                  >
                    <Copy size={13} aria-hidden />
                  </button>
                )}
              </dd>
            </div>
            <div>
              <dt>Collection</dt>
              <dd>{product.collection || '—'}</dd>
            </div>
            <div>
              <dt>Category</dt>
              <dd>{product.shopifyCategory || product.productCategory || '—'}</dd>
            </div>
          </dl>

          {product.seoTitle && (
            <div className={styles.shopifySeoBlock}>
              <p className={styles.shopifySeoLabel}>Search listing</p>
              <p className={styles.shopifySeoTitle}>{product.seoTitle}</p>
              <p className={styles.shopifySeoDesc}>{product.seoDescription}</p>
            </div>
          )}

          {product.shopifyProductUrl && (
            <div className={styles.storefrontRow}>
              <a
                className={styles.draftLink}
                href={product.shopifyProductUrl}
                target="_blank"
                rel="noreferrer"
              >
                View on storefront
                <ExternalLink size={14} aria-hidden />
              </a>
              {onCopy && (
                <button
                  type="button"
                  className={styles.inlineCopyBtn}
                  onClick={() => onCopy('Shopify URL', product.shopifyProductUrl)}
                  title="Copy Shopify product URL"
                  aria-label="Copy Shopify product URL"
                >
                  <Copy size={13} aria-hidden />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
