import React, { useState, useEffect } from 'react';
import { useSearchParams, useParams, Link } from 'react-router-dom';
import { toKhmerNum } from '@/lib/khmerNumerals';
import {
  GalleryPhoto,
  getGalleryPhotos,
  getGalleryCategories,
  getGoogleDriveConfig,
  syncFromGoogleDrive,
} from '@/lib/googleDriveService';
import { DriveImage } from '@/components/common/DriveImage';
import {
  FolderOpen,
  ArrowLeft,
  CalendarDays,
  Eye,
  X,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
} from 'lucide-react';

export function PublicGalleryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { category: paramCategory } = useParams<{ category?: string }>();

  const [photos, setPhotos] = useState<GalleryPhoto[]>(getGalleryPhotos);

  // Active Category selection
  const rawCat = paramCategory || searchParams.get('category') || 'all';
  const decodedCat = decodeURIComponent(rawCat);
  const [selectedCategory, setSelectedCategory] = useState<string>(decodedCat);

  // Lightbox Modal state
  const [previewPhotoIndex, setPreviewPhotoIndex] = useState<number | null>(null);

  // Sync state if URL param changes
  useEffect(() => {
    const currentParam = paramCategory || searchParams.get('category') || 'all';
    setSelectedCategory(decodeURIComponent(currentParam));
  }, [paramCategory, searchParams]);

  const categories = getGalleryCategories(photos);

  const filteredPhotos = selectedCategory === 'all'
    ? photos
    : photos.filter((p) => p.category === selectedCategory);

  const handleSelectCategory = (cat: string) => {
    setSelectedCategory(cat);
    if (cat === 'all') {
      setSearchParams({});
    } else {
      setSearchParams({ category: cat });
    }
  };

  // Keep the gallery up to date silently in the background
  useEffect(() => {
    const cfg = getGoogleDriveConfig();
    if (!cfg.folderId || !cfg.apiKey) return;
    syncFromGoogleDrive(cfg.folderId, cfg.apiKey).then((r) => {
      if (r.success && r.photos) setPhotos(r.photos);
    });
  }, []);

  // Lightbox navigation
  const activePreviewPhoto = previewPhotoIndex !== null ? filteredPhotos[previewPhotoIndex] : null;

  const handleNextPhoto = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (previewPhotoIndex === null) return;
    setPreviewPhotoIndex((prev) => (prev! + 1) % filteredPhotos.length);
  };

  const handlePrevPhoto = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (previewPhotoIndex === null) return;
    setPreviewPhotoIndex((prev) => (prev! - 1 + filteredPhotos.length) % filteredPhotos.length);
  };

  // Keyboard navigation for Lightbox
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (previewPhotoIndex === null) return;
      if (e.key === 'ArrowRight') handleNextPhoto();
      if (e.key === 'ArrowLeft') handlePrevPhoto();
      if (e.key === 'Escape') setPreviewPhotoIndex(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [previewPhotoIndex, filteredPhotos.length]);

  return (
    <div className="space-y-8 max-w-6xl mx-auto px-4 py-6">
      {/* ── Breadcrumb & Back Navigation ──────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
        <div className="flex items-center gap-2">
          <Link
            to="/public"
            className="inline-flex items-center gap-1.5 text-blue-700 hover:text-blue-900 font-semibold bg-white px-3 py-1.5 rounded-xl border border-slate-200 shadow-2xs hover:shadow-xs transition-all"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>ត្រឡប់ទៅទំព័រដើម</span>
          </Link>
          <span className="text-slate-300">/</span>
          <span className="font-medium text-slate-700">កម្រងរូបភាព & សេចក្តីប្រកាស</span>
          {selectedCategory !== 'all' && (
            <>
              <span className="text-slate-300">/</span>
              <span className="font-bold text-blue-800">{selectedCategory}</span>
            </>
          )}
        </div>

      </div>

      {/* ── Category Banner Header ───────────────────────────────────── */}
      <div className="rounded-3xl bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white p-6 sm:p-8 shadow-lg relative overflow-hidden">
        <div className="relative z-10 space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-[11px] text-amber-300 font-semibold">
            <FolderOpen className="h-3.5 w-3.5 text-amber-300" />
            <span>ប្រភេទសកម្មភាព</span>
          </div>

          <h1 className="text-xl sm:text-3xl font-bold font-moul text-white">
            {selectedCategory === 'all' ? 'កម្រងរូបភាព និងសេចក្តីប្រកាសទាំងអស់' : selectedCategory}
          </h1>

          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
            {selectedCategory === 'all'
              ? 'រូបភាពសកម្មភាពទូទៅ ពិធីផ្លូវការ និងសេចក្តីប្រកាសព័ត៌មានទាំងអស់របស់សាលា។'
              : `រូបភាពសកម្មភាព និងឯកសារក្នុងប្រភេទ «${selectedCategory}»។`}
          </p>

          <div className="pt-2 flex items-center gap-4 text-xs text-amber-200">
            <span>
              មានចំនួនសរុប៖ <strong className="font-sans text-white text-sm">{toKhmerNum(filteredPhotos.length)}</strong> សន្លឹក
            </span>
          </div>
        </div>
      </div>

      {/* ── Category Switcher Tabs (All Subfolders) ───────────────────── */}
      <div className="space-y-2">
        <label className="block text-xs font-semibold text-slate-600">
          ជ្រើសរើស Category (Sub-folder) ផ្សេងទៀត៖
        </label>
        <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-thin">
          <button
            type="button"
            onClick={() => handleSelectCategory('all')}
            className={`px-4 py-2 rounded-2xl text-xs font-semibold whitespace-nowrap transition-all ${
              selectedCategory === 'all'
                ? 'bg-blue-700 text-white shadow-sm'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            ទាំងអស់ ({toKhmerNum(photos.length)})
          </button>

          {categories.map((cat) => {
            const count = photos.filter((p) => p.category === cat).length;
            const isSelected = selectedCategory === cat;

            return (
              <button
                key={cat}
                type="button"
                onClick={() => handleSelectCategory(cat)}
                className={`px-4 py-2 rounded-2xl text-xs font-semibold whitespace-nowrap transition-all flex items-center gap-2 ${
                  isSelected
                    ? 'bg-blue-700 text-white shadow-sm'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span>{cat}</span>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full ${
                    isSelected ? 'bg-white/20 text-white font-bold' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {toKhmerNum(count)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Detailed Photo Cards Grid ─────────────────────────────────── */}
      {filteredPhotos.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-3xl border border-slate-200 text-slate-500 space-y-3">
          <FolderOpen className="h-12 w-12 text-slate-300 mx-auto" />
          <h3 className="font-bold text-slate-700 text-sm">មិនទាន់មានរូបភាពក្នុងប្រភេទនេះទេ</h3>
          <p className="text-xs text-slate-400">
            សូមត្រឡប់មកមើលម្ដងទៀតនៅពេលក្រោយ។
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredPhotos.map((photo, idx) => (
            <div
              key={photo.id}
              onClick={() => setPreviewPhotoIndex(idx)}
              className="group cursor-pointer rounded-2xl overflow-hidden bg-white border border-slate-200/90 shadow-2xs hover:shadow-lg transition-all duration-300 flex flex-col justify-between"
            >
              <div>
                {/* Photo Thumbnail */}
                <div className="relative aspect-16/10 overflow-hidden bg-slate-100">
                  <DriveImage
                    src={photo.imageUrl}
                    driveFileId={photo.driveFileId}
                    fallbackTitle={photo.title}
                    alt={photo.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    loading="lazy"
                  />
                  <div className="absolute top-3 left-3">
                    <span className="inline-block px-3 py-1 rounded-xl text-[10px] font-bold bg-slate-900/80 backdrop-blur-sm text-white shadow-sm">
                      {photo.category}
                    </span>
                  </div>

                  <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <div className="h-10 w-10 rounded-full bg-white/95 text-slate-900 flex items-center justify-center shadow-lg transform group-hover:scale-110 transition-transform">
                      <Eye className="h-5 w-5" />
                    </div>
                  </div>
                </div>

                {/* Details */}
                <div className="p-4 space-y-2">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-medium">
                    <CalendarDays className="h-3.5 w-3.5 text-slate-400" />
                    <span>{photo.date}</span>
                  </div>
                  <h3 className="font-bold text-slate-900 text-sm leading-snug group-hover:text-blue-700 transition-colors">
                    {photo.title}
                  </h3>
                  {photo.description && (
                    <p className="text-xs text-slate-500 leading-relaxed line-clamp-3">
                      {photo.description}
                    </p>
                  )}
                </div>
              </div>

              <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/60 flex items-center justify-between text-xs text-blue-700 font-semibold group-hover:text-blue-800">
                <span>ចុចដើម្បីពង្រីកមើលរូបភាពធំ</span>
                <Eye className="h-4 w-4" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── 5. FULL LIGHTBOX PREVIEW MODAL WITH NEXT / PREV ──────────── */}
      {previewPhotoIndex !== null && activePreviewPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-3 sm:p-6 no-print backdrop-blur-md animate-in fade-in duration-200"
          onClick={() => setPreviewPhotoIndex(null)}
        >
          {/* Previous Arrow Button */}
          {filteredPhotos.length > 1 && (
            <button
              type="button"
              onClick={handlePrevPhoto}
              className="absolute left-2 sm:left-6 top-1/2 -translate-y-1/2 h-12 w-12 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center backdrop-blur-md border border-white/20 transition-all z-60"
              title="រូបភាពមុន (Left Arrow)"
            >
              <ChevronLeft className="h-7 w-7" />
            </button>
          )}

          {/* Next Arrow Button */}
          {filteredPhotos.length > 1 && (
            <button
              type="button"
              onClick={handleNextPhoto}
              className="absolute right-2 sm:right-6 top-1/2 -translate-y-1/2 h-12 w-12 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center backdrop-blur-md border border-white/20 transition-all z-60"
              title="រូបភាពបន្ទាប់ (Right Arrow)"
            >
              <ChevronRight className="h-7 w-7" />
            </button>
          )}

          {/* Modal Container */}
          <div
            className="w-full max-w-5xl rounded-3xl bg-white overflow-hidden shadow-2xl animate-in zoom-in-95 duration-150 flex flex-col max-h-[92vh] relative z-50"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-4 px-6 border-b border-slate-100 flex items-center justify-between bg-white">
              <div className="flex items-center gap-2">
                <span className="inline-block px-3 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-800">
                  {activePreviewPhoto.category}
                </span>
                <span className="text-xs text-slate-400 font-sans">
                  ({toKhmerNum(previewPhotoIndex + 1)} / {toKhmerNum(filteredPhotos.length)})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewPhotoIndex(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors"
                title="បិទ (Esc)"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Image Viewport */}
            <div className="flex-1 overflow-auto bg-slate-950 flex items-center justify-center max-h-[65vh] p-2">
              <DriveImage
                src={activePreviewPhoto.imageUrl}
                driveFileId={activePreviewPhoto.driveFileId}
                fallbackTitle={activePreviewPhoto.title}
                alt={activePreviewPhoto.title}
                className="max-w-full max-h-[63vh] object-contain rounded-lg"
                containerClassName="flex items-center justify-center"
              />
            </div>

            {/* Modal Footer Description */}
            <div className="p-5 px-6 border-t border-slate-100 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
              <div className="space-y-1 max-w-3xl">
                <h4 className="font-bold text-slate-900 text-sm">
                  {activePreviewPhoto.title}
                </h4>
                {activePreviewPhoto.description && (
                  <p className="text-slate-600 leading-relaxed text-xs">
                    {activePreviewPhoto.description}
                  </p>
                )}
                <div className="text-[11px] text-slate-400 font-sans">
                  កាលបរិច្ឆេទផ្សាយ៖ {activePreviewPhoto.date}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={activePreviewPhoto.imageUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3.5 py-2 rounded-xl border border-slate-300 text-slate-700 hover:bg-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shadow-2xs"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>បើកមើលរូបដើម</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
