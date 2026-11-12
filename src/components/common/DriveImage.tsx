import React, { useState, useEffect } from 'react';
import { ImageOff, Loader2, ExternalLink } from 'lucide-react';

interface DriveImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  driveFileId?: string;
  fallbackTitle?: string;
  containerClassName?: string;
}

/**
 * Extracts Google Drive File ID from standard Drive or Googleusercontent URLs
 */
export function extractDriveFileId(url?: string): string | null {
  if (!url) return null;
  // Match /d/{fileId}
  const match1 = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (match1 && match1[1]) return match1[1];
  // Match id={fileId}
  const match2 = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (match2 && match2[1]) return match2[1];
  return null;
}

/**
 * Builds prioritized candidate URLs for a Google Drive image file.
 * If one endpoint gets rate-limited (HTTP 429) or blocked, the next is tried automatically.
 */
export function getDriveImageCandidates(fileId?: string | null, originalSrc?: string): string[] {
  const list: string[] = [];
  const id = fileId || extractDriveFileId(originalSrc);

  if (id) {
    // 1. Direct export view (most permissive for hotlinking)
    list.push(`https://drive.google.com/uc?export=view&id=${id}`);
    // 2. Direct thumbnail with large width (high availability)
    list.push(`https://drive.google.com/thumbnail?id=${id}&sz=w1200`);
    // 3. lh3 content domain
    list.push(`https://lh3.googleusercontent.com/d/${id}`);
    // 4. lh3 with sizing parameter
    list.push(`https://lh3.googleusercontent.com/d/${id}=w1000`);
  }

  if (originalSrc && !list.includes(originalSrc)) {
    list.push(originalSrc);
  }

  return list;
}

export function DriveImage({
  src,
  driveFileId,
  fallbackTitle,
  alt = 'Image',
  className = '',
  containerClassName = '',
  loading = 'lazy',
  ...rest
}: DriveImageProps) {
  const [candidateIndex, setCandidateIndex] = useState(0);
  const [candidates, setCandidates] = useState<string[]>(() =>
    getDriveImageCandidates(driveFileId, src)
  );
  const [hasError, setHasError] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Re-initialize candidates if src or driveFileId changes
  useEffect(() => {
    const list = getDriveImageCandidates(driveFileId, src);
    setCandidates(list);
    setCandidateIndex(0);
    setHasError(list.length === 0);
    setIsLoading(list.length > 0);
  }, [src, driveFileId]);

  const currentSrc = candidates[candidateIndex] || src;
  const fileId = driveFileId || extractDriveFileId(src);

  const handleError = () => {
    if (candidateIndex + 1 < candidates.length) {
      // Advance to next alternative URL
      setCandidateIndex((prev) => prev + 1);
      setIsLoading(true);
    } else {
      // All endpoints failed
      setHasError(true);
      setIsLoading(false);
    }
  };

  const handleLoad = () => {
    setIsLoading(false);
    setHasError(false);
  };

  if (hasError || !currentSrc) {
    return (
      <div
        className={`w-full h-full flex flex-col items-center justify-center p-4 bg-slate-100 text-slate-500 text-center select-none ${containerClassName}`}
      >
        <ImageOff className="h-8 w-8 text-slate-300 mb-1.5" />
        <span className="text-[11px] font-medium text-slate-600 line-clamp-2">
          {fallbackTitle || alt || 'មិនអាចទាញយករូបភាពបាន'}
        </span>
        {fileId && (
          <a
            href={`https://drive.google.com/file/d/${fileId}/view`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="mt-2 inline-flex items-center gap-1 text-[10px] text-blue-600 hover:text-blue-800 font-semibold bg-white px-2.5 py-1 rounded-md border border-slate-200 shadow-2xs hover:bg-slate-50"
          >
            <ExternalLink className="h-3 w-3" />
            <span>បើកលើ Google Drive</span>
          </a>
        )}
      </div>
    );
  }

  return (
    <div className={`relative w-full h-full overflow-hidden ${containerClassName}`}>
      {isLoading && (
        <div className="absolute inset-0 bg-slate-100 flex items-center justify-center z-1 animate-pulse">
          <Loader2 className="h-5 w-5 text-slate-300 animate-spin" />
        </div>
      )}
      <img
        src={currentSrc}
        alt={alt}
        loading={loading}
        referrerPolicy="no-referrer"
        onError={handleError}
        onLoad={handleLoad}
        className={`${className} ${isLoading ? 'opacity-0' : 'opacity-100 transition-opacity duration-300'}`}
        {...rest}
      />
    </div>
  );
}
