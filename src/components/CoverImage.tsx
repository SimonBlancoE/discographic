import { useEffect, useState, type ImgHTMLAttributes } from 'react';

type CoverImageProps = Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> & {
  src: string | null | undefined;
  /** Tried once when `src` fails, e.g. the remote Discogs URL behind a local cover cache miss. */
  fallbackSrc?: string | null;
  placeholderClassName?: string;
};

/**
 * Cover art with a vinyl placeholder. Local cover URLs are always built for a release id even when
 * Discogs has no image (the endpoint then answers 404), so a failed load has to fall back visibly.
 */
function CoverImage({ src, fallbackSrc, alt = '', className, placeholderClassName, ...rest }: CoverImageProps) {
  const [currentSrc, setCurrentSrc] = useState(src || fallbackSrc || null);

  useEffect(() => {
    setCurrentSrc(src || fallbackSrc || null);
  }, [src, fallbackSrc]);

  if (!currentSrc) {
    return (
      <span
        role={alt ? 'img' : undefined}
        aria-hidden={!alt}
        aria-label={alt || undefined}
        className={`cover-placeholder ${placeholderClassName ?? className ?? ''}`}
      >
        <span className="cover-placeholder__vinyl" />
      </span>
    );
  }

  return (
    <img
      {...rest}
      src={currentSrc}
      alt={alt}
      className={className}
      onError={() => setCurrentSrc((failed) => (fallbackSrc && failed !== fallbackSrc ? fallbackSrc : null))}
    />
  );
}

export default CoverImage;
