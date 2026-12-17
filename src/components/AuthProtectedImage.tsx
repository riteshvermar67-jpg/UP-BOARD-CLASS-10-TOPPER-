import { useEffect, useState } from 'react';
import { ImageIcon } from 'lucide-react';
import { getAuthToken } from '../lib/api.ts';

interface Props {
  src: string;
  alt: string;
  className?: string;
}

export function AuthProtectedImage({ src, alt, className = '' }: Props) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!src) {
      setObjectUrl(null);
      setFailed(true);
      return;
    }

    let cancelled = false;
    let activeBlobUrl: string | null = null;
    setFailed(false);

    const loadImage = async () => {
      try {
        // Direct HTTPS URLs (e.g. Firebase Storage) don't need our local Bearer header
        if (src.startsWith('https://')) {
          if (!cancelled) setObjectUrl(src);
          return;
        }
        const headers = new Headers();
        const token = getAuthToken();
        if (token) {
          headers.set('Authorization', `Bearer ${token}`);
        }
        const res = await fetch(src, {
          credentials: 'same-origin',
          headers,
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const blob = await res.blob();
        activeBlobUrl = URL.createObjectURL(blob);
        if (cancelled) {
          URL.revokeObjectURL(activeBlobUrl);
          return;
        }
        setObjectUrl(activeBlobUrl);
      } catch {
        if (!cancelled) {
          setObjectUrl(null);
          setFailed(true);
        }
      }
    };

    void loadImage();

    return () => {
      cancelled = true;
      if (activeBlobUrl) {
        URL.revokeObjectURL(activeBlobUrl);
      }
    };
  }, [src]);

  if (failed) {
    return (
      <div
        className={`flex items-center justify-center rounded-lg border border-[#1E3766] bg-[#071124] text-[#959BB0] ${className}`}
      >
        <ImageIcon className="h-5 w-5" />
      </div>
    );
  }

  if (!objectUrl) {
    return (
      <div
        className={`animate-pulse rounded-lg border border-[#1E3766] bg-[#13264B]/60 ${className}`}
      />
    );
  }

  return <img src={objectUrl} alt={alt} className={className} />;
}
