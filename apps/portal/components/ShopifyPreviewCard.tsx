'use client';

import { Copy, ExternalLink, Tag } from 'lucide-react';
import type { ProductRecord } from '@/lib/product-types';
import { resolveVariantBuildPlan, variantBuildSourceLabel } from '@/lib/variant-source';
import { pipelineIcon } from '@/lib/pipeline-icons';
import styles from './portal.module.css';

type Props = {
  product: ProductRecord | null;
  live?: boolean;
  /** Bumps image cache when user clicks Refresh preview. */
  refreshKey?: number;
  onCopy?: (label: string, text: string) => void;
};

export function ShopifyPreviewCard({ product, live, refreshKey = 0, onCopy }: Props) {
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

  const rawImage =
    product.shopifyImageUrl || product.generatedImageUrl || product.productImageUrl;
  const previewImage =
    rawImage && refreshKey > 0
      ? `${rawImage}${rawImage.includes('?') ? '&' : '?'}portalRefresh=${refreshKey}`
      : rawImage;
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
        <div className={styles.shopifyMediaTall}>
          {previewImage ? (
            <img src={previewImage} alt={product.imageAlt || product.title} className={styles.shopifyImg} />
          ) : (
            <div className={styles.shopifyMediaPlaceholder}>No image</div>
          )}
        </div>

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
