import React, { useEffect, useState } from 'react';
import { Scissors } from 'lucide-react';

interface Props {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export const ImageWithFallback: React.FC<Props> = ({
  src,
  alt,
  className = '',
  fallbackLabel,
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#F0EDE7] text-[#5B616E] p-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <Scissors className="w-6 h-6 mb-2 opacity-60" strokeWidth={1.5} />
        {fallbackLabel && (
          <span className="text-xs font-medium text-[#5B616E]">{fallbackLabel}</span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
