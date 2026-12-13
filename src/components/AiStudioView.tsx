import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Download,
  Film as FilmIcon,
  Image as ImageIcon,
  Loader2,
  Send,
  Sparkles,
  Upload,
  Video as VideoIcon,
  X,
} from 'lucide-react';

interface AiStudioViewProps {
  onShareImageToFeed: (payload: {
    dataUrl: string;
    prompt: string;
    caption: string;
    filmTitle?: string;
  }) => Promise<void> | void;
  onShareVideoToReels: (payload: {
    dataUrl: string;
    prompt: string;
    title: string;
    caption: string;
  }) => Promise<void> | void;
}

export function AiStudioView({
  onShareImageToFeed,
  onShareVideoToReels,
}: AiStudioViewProps) {
  const [mode, setMode] = useState<'image' | 'video'>('image');
  const [prompt, setPrompt] = useState('');
  const [imageRatio, setImageRatio] = useState('1:1');
  const [imageQuality, setImageQuality] = useState<'standard' | 'hd'>('standard');
  const [videoRatio, setVideoRatio] = useState<'16:9' | '9:16'>('9:16');
  const [videoDuration, setVideoDuration] = useState<'4s' | '6s' | '10s'>('6s');

  const [refBase64, setRefBase64] = useState('');
  const [refMime, setRefMime] = useState('');
  const [refPreview, setRefPreview] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [resultImageUrl, setResultImageUrl] = useState('');
  const [resultVideoUrl, setResultVideoUrl] = useState('');
  const [lastPrompt, setLastPrompt] = useState('');
  const [shareCaption, setShareCaption] = useState('');
  const [publishing, setPublishing] = useState(false);

  const handleReferenceFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please pick a PNG, JPG, or WebP reference image.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const [, base64] = dataUrl.split(',');
      setRefBase64(base64 || '');
      setRefMime(file.type || 'image/png');
      setRefPreview(dataUrl);
      setError('');
    };
    reader.readAsDataURL(file);
  };

  const clearReference = () => {
    setRefBase64('');
    setRefMime('');
    setRefPreview('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed || generating) return;

    setGenerating(true);
    setError('');
    setLastPrompt(trimmed);

    try {
      if (mode === 'image') {
        const res = await fetch('/api/ai/generate-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: trimmed,
            aspectRatio: imageRatio,
            quality: imageQuality,
            referenceImageBase64: refBase64 || undefined,
            referenceMimeType: refMime || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Image generation failed.');
        }
        setResultImageUrl(data.imageDataUrl);
        setResultVideoUrl('');
        setShareCaption(`${trimmed} #aistudio #magicblue`);
      } else {
        const res = await fetch('/api/ai/generate-video', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: trimmed,
            aspectRatio: videoRatio,
            duration: videoDuration,
            referenceImageBase64: refBase64 || undefined,
            referenceMimeType: refMime || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Video generation failed.');
        }
        setResultVideoUrl(data.videoDataUrl || data.videoUri || '');
        setResultImageUrl('');
        setShareCaption(`${trimmed} #aivideo #aistudio #magicblue`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  const handleShareToCommunity = async () => {
    if (publishing) return;
    setPublishing(true);
    try {
      if (resultImageUrl) {
        await onShareImageToFeed({
          dataUrl: resultImageUrl,
          prompt: lastPrompt || prompt,
          caption: shareCaption.trim() || `${lastPrompt} #aistudio`,
          filmTitle: 'AI Studio Creation',
        });
      } else if (resultVideoUrl) {
        await onShareVideoToReels({
          dataUrl: resultVideoUrl,
          prompt: lastPrompt || prompt,
          title: (lastPrompt || 'AI Cinema Clip').slice(0, 80),
          caption: shareCaption.trim() || `${lastPrompt} #aistudio #reels`,
        });
      }
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Studio Header Card */}
      <div className="bobble-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold text-white flex items-center gap-2.5">
              <Sparkles className="w-5 h-5 text-sky-400" />
              AI Studio
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Generate cinema stills, posters, and short motion clips, then publish directly to Feed or Reels.
            </p>
          </div>

          <div className="inline-flex p-1 rounded-2xl bg-[#050914] border border-[#1C2B4F]">
            <button
              type="button"
              onClick={() => setMode('image')}
              className={`bobble-btn px-4 py-2 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap ${
                mode === 'image'
                  ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              Generate Image
            </button>
            <button
              type="button"
              onClick={() => setMode('video')}
              className={`bobble-btn px-4 py-2 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap ${
                mode === 'video'
                  ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <VideoIcon className="w-3.5 h-3.5" />
              Generate Video
            </button>
          </div>
        </div>

        <form onSubmit={handleGenerate} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300">
              {mode === 'image' ? 'Image Prompt' : 'Video Scene Prompt'}
            </label>
            <textarea
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={
                mode === 'image'
                  ? 'e.g., Moody 35mm film still of a rain-soaked neon Tokyo alley in cobalt blue light, anamorphic lens flare...'
                  : 'e.g., Slow tracking shot through a misty sapphire bamboo forest at dusk, soft volumetric moonlight...'
              }
              className="w-full bg-[#050914]/90 border border-[#1C2B4F] focus:border-sky-400 focus:outline-none rounded-2xl p-3.5 text-sm text-white placeholder-slate-500 resize-none"
            />
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center gap-3 justify-between">
            {mode === 'image' ? (
              <div className="flex flex-wrap items-center gap-2">
                {(['1:1', '16:9', '9:16', '4:3', '3:4'] as const).map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => setImageRatio(ratio)}
                    className={`bobble-btn px-3 py-1.5 text-xs font-mono border whitespace-nowrap ${
                      imageRatio === ratio
                        ? 'bg-blue-600/25 border-sky-400 text-sky-300'
                        : 'bg-[#050914] border-[#1C2B4F] text-slate-400 hover:text-white'
                    }`}
                  >
                    {ratio}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setImageQuality((q) => (q === 'standard' ? 'hd' : 'standard'))
                  }
                  className={`bobble-btn px-3 py-1.5 text-xs font-semibold border whitespace-nowrap ${
                    imageQuality === 'hd'
                      ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                      : 'bg-[#050914] border-[#1C2B4F] text-slate-400 hover:text-white'
                  }`}
                >
                  {imageQuality === 'hd' ? 'HD 1K Pro' : 'Fast Flash'}
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                {(['9:16', '16:9'] as const).map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => setVideoRatio(ratio)}
                    className={`bobble-btn px-3 py-1.5 text-xs font-mono border whitespace-nowrap ${
                      videoRatio === ratio
                        ? 'bg-blue-600/25 border-sky-400 text-sky-300'
                        : 'bg-[#050914] border-[#1C2B4F] text-slate-400 hover:text-white'
                    }`}
                  >
                    {ratio === '9:16' ? '9:16 Vertical Reel' : '16:9 Widescreen'}
                  </button>
                ))}
                {(['4s', '6s', '10s'] as const).map((dur) => (
                  <button
                    key={dur}
                    type="button"
                    onClick={() => setVideoDuration(dur)}
                    className={`bobble-btn px-3 py-1.5 text-xs font-mono border whitespace-nowrap ${
                      videoDuration === dur
                        ? 'bg-blue-600/25 border-sky-400 text-sky-300'
                        : 'bg-[#050914] border-[#1C2B4F] text-slate-400 hover:text-white'
                    }`}
                  >
                    {dur}
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleReferenceFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="bobble-btn px-3 py-2 text-xs font-semibold bg-[#050914] border border-[#1C2B4F] hover:border-sky-400/50 text-slate-300 hover:text-white flex items-center gap-1.5 whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5 text-sky-400" />
                {refPreview ? 'Change Ref Image' : 'Reference Frame'}
              </button>
            </div>
          </div>

          {refPreview && (
            <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-[#050914]/80 border border-[#1C2B4F]">
              <img
                src={refPreview}
                alt="Reference frame"
                className="w-12 h-12 rounded-xl object-cover border border-[#1C2B4F]"
              />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-white">
                  Reference image attached
                </p>
                <p className="text-[11px] text-slate-400">
                  {mode === 'image'
                    ? 'Will guide image style or edit'
                    : 'Will animate as starting motion frame'}
                </p>
              </div>
              <button
                type="button"
                onClick={clearReference}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#111C38]"
                aria-label="Remove reference image"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/35 text-xs text-red-200 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={!prompt.trim() || generating}
            className="bobble-btn w-full py-3 px-5 bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 disabled:opacity-45 disabled:cursor-not-allowed text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg shadow-blue-900/50"
          >
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                {mode === 'image'
                  ? 'Rendering AI Image...'
                  : 'Generating 720p AI Video (may take ~1–2 mins)...'}
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                {mode === 'image' ? 'Generate Image' : 'Generate Video'}
              </>
            )}
          </button>
        </form>
      </div>

      {/* Output Stage */}
      {(resultImageUrl || resultVideoUrl) && (
        <div className="bobble-surface p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-semibold text-white">
              Generated Output
            </h2>
            <a
              href={resultImageUrl || resultVideoUrl}
              download={resultImageUrl ? 'magic-blue-ai.png' : 'magic-blue-ai.mp4'}
              className="bobble-btn px-3 py-1.5 bg-[#050914] border border-[#1C2B4F] hover:border-sky-400/50 text-xs font-semibold text-sky-300 flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Download
            </a>
          </div>

          <div className="rounded-2xl overflow-hidden border border-[#1C2B4F] bg-black flex items-center justify-center">
            {resultImageUrl ? (
              <img
                src={resultImageUrl}
                alt={lastPrompt || 'AI generated visual'}
                className="max-h-[500px] w-auto object-contain"
              />
            ) : (
              <video
                src={resultVideoUrl}
                controls
                autoPlay
                loop
                playsInline
                className="max-h-[500px] w-full object-contain bg-black"
              />
            )}
          </div>

          <div className="space-y-3 pt-1">
            <input
              type="text"
              value={shareCaption}
              onChange={(e) => setShareCaption(e.target.value)}
              maxLength={600}
              placeholder="Write a caption before sharing to Magic Blue..."
              className="w-full bg-[#050914] border border-[#1C2B4F] focus:border-sky-400 focus:outline-none rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500"
            />
            <button
              type="button"
              onClick={handleShareToCommunity}
              disabled={publishing}
              className="bobble-btn w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2"
            >
              {resultImageUrl ? (
                <>
                  <Send className="w-4 h-4" />
                  {publishing ? 'Publishing...' : 'Share Image to Home Feed'}
                </>
              ) : (
                <>
                  <FilmIcon className="w-4 h-4" />
                  {publishing ? 'Publishing...' : 'Publish Video to Reels & Feed'}
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
