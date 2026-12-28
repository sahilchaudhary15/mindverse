import { useState } from 'react';
import { Download, X, ZoomIn, ZoomOut } from 'lucide-react';

/** Full-screen photo viewer: tap the photo (or the button) to zoom in and out, scroll to move around. */
export default function ImageViewer({ src, onClose }) {
  const [zoom, setZoom] = useState(false);
  if (!src) return null;
  return (
    <div className="fixed inset-0 z-[80] bg-black/90 flex flex-col" role="dialog" aria-modal="true" aria-label="Photo viewer">
      <div className="flex items-center justify-end gap-2 p-3 text-white">
        <button type="button" onClick={() => setZoom((z) => !z)} aria-label={zoom ? 'Zoom out' : 'Zoom in'} className="p-2 rounded-full bg-white/10">
          {zoom ? <ZoomOut className="w-5 h-5" /> : <ZoomIn className="w-5 h-5" />}
        </button>
        <a href={src} download target="_blank" rel="noreferrer noopener" aria-label="Open or download" className="p-2 rounded-full bg-white/10">
          <Download className="w-5 h-5" />
        </a>
        <button type="button" onClick={onClose} aria-label="Close" className="p-2 rounded-full bg-white/10">
          <X className="w-5 h-5" />
        </button>
      </div>
      <div className="flex-1 overflow-auto grid place-items-center" onClick={() => setZoom((z) => !z)}>
        <img src={src} alt="Shared photo" className={zoom ? 'max-w-none w-[220%] cursor-zoom-out' : 'max-w-full max-h-full object-contain cursor-zoom-in'} draggable={false} />
      </div>
    </div>
  );
}
