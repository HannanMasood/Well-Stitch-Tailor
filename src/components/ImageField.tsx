import { useRef, useState } from 'react';
import { Camera, Upload, X, Image as ImageIcon, CheckCircle2 } from 'lucide-react';
import { uploadShopAssetWithMeta, formatReadableError } from '../lib/firebase';
import { formatBytesCompact } from '../lib/media';
import { useToast } from '../context/ToastContext';

interface ImageFieldProps {
  label: string;
  folder: string;
  value: string;
  onChange: (url: string) => void;
}

export function ImageField({ label, folder, value, onChange }: ImageFieldProps) {
  const galleryRef = useRef<HTMLInputElement | null>(null);
  const cameraRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [metaNote, setMetaNote] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const { showToast } = useToast();

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setMetaNote(null);
    setImgFailed(false);
    try {
      const res = await uploadShopAssetWithMeta(folder, file);
      onChange(res.url);
      if (res.didCompress) {
        const note = `Compressed ${formatBytesCompact(res.originalBytes)} → ${formatBytesCompact(res.uploadedBytes)}`;
        setMetaNote(note);
        showToast(`Photo uploaded (${note}).`, 'success');
      } else {
        setMetaNote(`Uploaded ${formatBytesCompact(res.uploadedBytes)}`);
        showToast('Photo uploaded to Firebase Storage.', 'success');
      }
    } catch (error) {
      showToast(formatReadableError(error), 'error');
    } finally {
      setUploading(false);
      if (galleryRef.current) galleryRef.current.value = '';
      if (cameraRef.current) cameraRef.current.value = '';
    }
  };

  return (
    <div className="space-y-2">
      <label className="block text-xs font-medium text-[#6B655B]">{label}</label>

      {/* Camera & Gallery touch-friendly buttons */}
      <div className="flex flex-wrap gap-2">
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFile}
          className="hidden"
        />
        <input
          ref={galleryRef}
          type="file"
          accept="image/*"
          onChange={handleFile}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => cameraRef.current?.click()}
          disabled={uploading}
          className="flex-1 sm:flex-none min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-[#FAF8F4] bg-[#1C1B19] hover:bg-[#2B2926] rounded-md transition-colors whitespace-nowrap disabled:opacity-60"
        >
          <Camera className="w-4 h-4 text-[#C6A969]" />
          {uploading ? 'Compressing...' : 'Camera'}
        </button>
        <button
          type="button"
          onClick={() => galleryRef.current?.click()}
          disabled={uploading}
          className="flex-1 sm:flex-none min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-[#1C1B19] bg-[#F2EDE4] hover:bg-[#E7E0D3] rounded-md transition-colors whitespace-nowrap disabled:opacity-60"
        >
          <Upload className="w-4 h-4" />
          Gallery
        </button>
      </div>

      {/* Optional direct URL paste */}
      <input
        type="text"
        value={value}
        onChange={(e) => {
          setImgFailed(false);
          setMetaNote(null);
          onChange(e.target.value);
        }}
        placeholder="Or paste an image URL..."
        className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-[#E7E0D3] rounded-md text-[#1C1B19] placeholder:text-[#948C7F] focus:border-[#9A7B3E] focus:outline-none"
      />

      {metaNote && (
        <div className="inline-flex items-center gap-1.5 text-xs text-[#2E5A44]">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{metaNote}</span>
        </div>
      )}

      {value && (
        <div className="flex items-center gap-3 p-2 bg-[#FAF8F4] border border-[#E7E0D3] rounded-md">
          <div className="w-14 h-14 rounded overflow-hidden bg-[#F2EDE4] flex items-center justify-center shrink-0">
            {!imgFailed ? (
              <img
                src={value}
                alt={label}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
                onError={() => setImgFailed(true)}
              />
            ) : (
              <ImageIcon className="w-5 h-5 text-[#948C7F]" />
            )}
          </div>
          <span className="text-xs text-[#6B655B] flex-1 min-w-0 truncate">{value}</span>
          <button
            type="button"
            onClick={() => {
              onChange('');
              setMetaNote(null);
              setImgFailed(false);
            }}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#6B655B] hover:text-[#943232] transition-colors shrink-0"
            aria-label="Remove image"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
