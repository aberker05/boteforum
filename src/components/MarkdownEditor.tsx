'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Bold,
  Italic,
  Heading2,
  Code,
  Quote,
  List,
  Link as LinkIcon,
  Image as ImageIcon,
  ImagePlus,
  Terminal,
  Eye,
  Edit3,
  Loader2,
  Trash2,
  Film,
  Plus,
  AtSign,
  Award,
} from 'lucide-react';
import { MarkdownRenderer } from './MarkdownRenderer';
import { UserAvatar } from './UserAvatar';
import { matchesSearch } from '@/lib/utils';
import {
  parseVideoSource,
  formatVideoMarkdown,
  extractVideosFromMarkdown,
} from '@/lib/videoUtils';

interface MentionUserOption {
  id: string;
  username: string;
  displayName: string;
  avatarColor: string;
  reputation: number;
  role: string;
}

let cachedMentionUsers: MentionUserOption[] | null = null;
let mentionUsersFetchPromise: Promise<MentionUserOption[]> | null = null;

async function loadInitialMentionUsers(): Promise<MentionUserOption[]> {
  if (cachedMentionUsers) return cachedMentionUsers;
  if (mentionUsersFetchPromise) return mentionUsersFetchPromise;

  mentionUsersFetchPromise = fetch('/api/search')
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      const list: MentionUserOption[] = Array.isArray(data?.users) ? data.users : [];
      if (list.length > 0) {
        cachedMentionUsers = list;
      }
      return list;
    })
    .catch(() => [])
    .finally(() => {
      mentionUsersFetchPromise = null;
    });

  return mentionUsersFetchPromise;
}

const ALLOWED_IMAGE_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
];
const MAX_RAW_FILE_BYTES = 8 * 1024 * 1024; // 8 MB
const MAX_EMBEDDED_IMAGES = 4;
const MAX_IMAGE_DIMENSION = 1200;

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Görsel dosyası okunamadı.'));
    reader.onload = () => {
      const dataUrl = reader.result as string;
      if (file.type === 'image/gif' && file.size <= 350 * 1024) {
        resolve(dataUrl);
        return;
      }

      const img = new window.Image();
      img.onerror = () => reject(new Error('Görsel biçimi doğrulanamadı.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > MAX_IMAGE_DIMENSION || height > MAX_IMAGE_DIMENSION) {
          const ratio = Math.min(
            MAX_IMAGE_DIMENSION / width,
            MAX_IMAGE_DIMENSION / height
          );
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Görsel işleme motoru başlatılamadı.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);

        let compressed = canvas.toDataURL('image/webp', 0.8);
        if (!compressed.startsWith('data:image/webp')) {
          compressed = canvas.toDataURL('image/jpeg', 0.8);
        }
        resolve(compressed);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, b64] = dataUrl.split(',');
  const mimeMatch = header.match(/data:([^;]+);base64/i);
  const mime = mimeMatch ? mimeMatch[1] : 'image/webp';
  const binary = atob(b64 || '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

async function uploadImageOrFallback(
  compressedDataUrl: string,
  originalName: string
): Promise<string> {
  try {
    const blob = dataUrlToBlob(compressedDataUrl);
    const ext = blob.type.split('/')[1]?.replace('jpeg', 'jpg') || 'webp';
    const formData = new FormData();
    formData.append(
      'file',
      blob,
      `${originalName.replace(/\.[^/.]+$/, '').slice(0, 32) || 'image'}.${ext}`
    );
    formData.append('scope', 'content');

    const res = await fetch('/api/upload', {
      method: 'POST',
      body: formData,
    });

    if (res.status === 429 || res.status === 400) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'Görsel yükleme sınırı aşıldı.');
    }

    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      if (data?.storage === 'supabase' && typeof data.url === 'string' && data.url) {
        return data.url;
      }
    }
  } catch (err) {
    if (err instanceof Error && /sınır|fazla|geçersiz|yalnızca/i.test(err.message)) {
      throw err;
    }
  }
  return compressedDataUrl;
}

interface MarkdownEditorProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
}

export function MarkdownEditor({
  value,
  onChange,
  placeholder = 'Düşüncelerinizi, kod örneklerinizi veya sorunuzu Markdown formatında yazabilirsiniz...',
  rows = 8,
}: MarkdownEditorProps) {
  const [tab, setTab] = useState<'write' | 'preview'>('write');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [videoBarOpen, setVideoBarOpen] = useState(false);
  const [quickVideoUrl, setQuickVideoUrl] = useState('');
  const [quickVideoTitle, setQuickVideoTitle] = useState('');
  const [quickVideoSource, setQuickVideoSource] = useState('');
  const [mentionState, setMentionState] = useState<{
    query: string;
    startIndex: number;
    endIndex: number;
  } | null>(null);
  const [mentionPool, setMentionPool] = useState<MentionUserOption[]>(
    cachedMentionUsers || []
  );
  const [mentionActiveIdx, setMentionActiveIdx] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const detectMentionTrigger = (text: string, caretPos: number) => {
    const before = text.slice(0, caretPos);
    const match = /(?:^|\s)@([a-zA-Z0-9_]{0,24})$/.exec(before);
    if (!match) {
      setMentionState(null);
      return;
    }
    const query = match[1];
    const startIndex = caretPos - query.length - 1;
    setMentionState({ query, startIndex, endIndex: caretPos });
    setMentionActiveIdx(0);
    if (!cachedMentionUsers) {
      loadInitialMentionUsers().then((users) => {
        if (users.length > 0) setMentionPool(users);
      });
    } else if (mentionPool.length === 0) {
      setMentionPool(cachedMentionUsers);
    }
  };

  useEffect(() => {
    if (!mentionState || mentionState.query.length < 2) return;
    const q = mentionState.query;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = await res.json();
        const remoteUsers: MentionUserOption[] = Array.isArray(data?.users)
          ? data.users
          : [];
        if (remoteUsers.length > 0) {
          setMentionPool((prev) => {
            const map = new Map<string, MentionUserOption>();
            for (const u of prev) map.set(u.id, u);
            for (const u of remoteUsers) map.set(u.id, u);
            const merged = Array.from(map.values());
            cachedMentionUsers = merged;
            return merged;
          });
        }
      } catch {
        // İptal edilen ara isteği sessizce geç
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [mentionState]);

  const mentionCandidates = useMemo(() => {
    if (!mentionState) return [];
    const q = mentionState.query.trim();
    if (!q) return mentionPool.slice(0, 5);
    return mentionPool
      .filter(
        (u) => matchesSearch(u.username, q) || matchesSearch(u.displayName, q)
      )
      .slice(0, 6);
  }, [mentionState, mentionPool]);

  const insertMentionUser = (selected: MentionUserOption) => {
    if (!mentionState) return;
    const insertion = `@${selected.username} `;
    const nextValue =
      value.slice(0, mentionState.startIndex) +
      insertion +
      value.slice(mentionState.endIndex);
    onChange(nextValue);
    setMentionState(null);
    const nextPos = mentionState.startIndex + insertion.length;
    setTimeout(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(nextPos, nextPos);
      }
    }, 0);
  };

  const embeddedImageMatches =
    value.match(/data:image\/(?:png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=]+/gi) || [];
  const plainTextLength = value
    .replace(/data:image\/(?:png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=]+/gi, '')
    .replace(/data:video\/(?:mp4|webm);base64,[a-zA-Z0-9+/=]+/gi, '').length;

  const attachedVideos = React.useMemo(
    () => extractVideosFromMarkdown(value),
    [value]
  );

  const handleInsertQuickVideo = () => {
    setUploadError('');
    const parsed = parseVideoSource(quickVideoUrl);
    if (!parsed) {
      setUploadError(
        'Lütfen geçerli bir YouTube, YouTube Shorts, Vimeo, Loom veya .mp4 / .webm video bağlantısı girin.'
      );
      return;
    }
    const md = `\n${formatVideoMarkdown(
      quickVideoUrl.trim(),
      quickVideoTitle.trim() || 'Video İncelemesi',
      quickVideoSource.trim() || parsed.sourceName
    )}\n`;
    const el = textareaRef.current;
    const start = el ? el.selectionStart : value.length;
    const end = el ? el.selectionEnd : value.length;
    const nextValue = value.substring(0, start) + md + value.substring(end);
    onChange(nextValue);
    setQuickVideoUrl('');
    setQuickVideoTitle('');
    setQuickVideoSource('');
    setVideoBarOpen(false);
  };

  const handleRemoveAttachedVideo = (targetMatch: string, targetIndex: number) => {
    const before = value.slice(0, targetIndex);
    const after = value.slice(targetIndex + targetMatch.length);
    const nextValue = (
      before.replace(/\n$/, '') +
      '\n' +
      after.replace(/^\n/, '')
    ).trim();
    onChange(nextValue);
  };

  const attachedImages = React.useMemo(() => {
    const list: Array<{
      fullMatch: string;
      alt: string;
      url: string;
      index: number;
    }> = [];
    const regex = /!\[([^\]]*)\]\((data:image\/[^)\s]+|https?:\/\/[^)\s]+)\)/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(value)) !== null) {
      list.push({
        fullMatch: match[0],
        alt: match[1] || `Görsel ${list.length + 1}`,
        url: match[2],
        index: match.index,
      });
    }
    return list;
  }, [value]);

  const handleRemoveAttachedImage = (targetMatch: string, targetIndex: number) => {
    const before = value.slice(0, targetIndex);
    const after = value.slice(targetIndex + targetMatch.length);
    const nextValue = (before.replace(/\n$/, '') + '\n' + after.replace(/^\n/, '')).trim();
    onChange(nextValue);
  };

  const handleRemoveAllImages = () => {
    const cleaned = value
      .replace(/!\[([^\]]*)\]\((data:image\/[^)\s]+|https?:\/\/[^)\s]+)\)/g, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    onChange(cleaned);
  };

  const insertFormat = (prefix: string, suffix: string = '', defaultText: string = 'metin') => {
    const el = textareaRef.current;
    if (!el) return;

    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = value.substring(start, end) || defaultText;
    const replacement = `${prefix}${selected}${suffix}`;

    const nextValue = value.substring(0, start) + replacement + value.substring(end);
    onChange(nextValue);

    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
    }, 10);
  };

  // Editör içi geliştirici klavye kısayolları (Ctrl+Enter gönder, Ctrl+B kalın, Ctrl+I italik, Ctrl+E kod, Tab girinti)
  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const mod = e.ctrlKey || e.metaKey;

    if (mentionState && mentionCandidates.length > 0 && !mod && !e.altKey) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setMentionActiveIdx((prev) => (prev + 1) % mentionCandidates.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setMentionActiveIdx((prev) =>
          prev <= 0 ? mentionCandidates.length - 1 : prev - 1
        );
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const chosen =
          mentionCandidates[mentionActiveIdx] || mentionCandidates[0];
        if (chosen) insertMentionUser(chosen);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setMentionState(null);
        return;
      }
    }

    if (mod && e.key === 'Enter') {
      e.preventDefault();
      e.currentTarget.form?.requestSubmit();
      return;
    }

    if (e.altKey && e.key.toLowerCase() === 'p') {
      e.preventDefault();
      setTab((prev) => (prev === 'write' ? 'preview' : 'write'));
      return;
    }

    if (mod && !e.shiftKey && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      insertFormat('**', '**', 'kalın metin');
      return;
    }

    if (mod && !e.shiftKey && e.key.toLowerCase() === 'i') {
      e.preventDefault();
      insertFormat('*', '*', 'italik metin');
      return;
    }

    if (mod && !e.shiftKey && e.key.toLowerCase() === 'e') {
      e.preventDefault();
      insertFormat('`', '`', 'kod');
      return;
    }

    if (mod && e.shiftKey && e.key.toLowerCase() === 'c') {
      e.preventDefault();
      insertFormat('\n```typescript\n', '\n```\n', '// kodunuzu buraya yazın');
      return;
    }

    if (mod && !e.shiftKey && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      insertFormat('[', '](https://ornek.com)', 'bağlantı metni');
      return;
    }

    if (e.key === 'Tab' && !mod && !e.altKey) {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const nextValue = value.substring(0, start) + '  ' + value.substring(end);
      onChange(nextValue);
      setTimeout(() => {
        el.setSelectionRange(start + 2, start + 2);
      }, 0);
    }
  };

  const processAndInsertImageFile = async (file: File) => {
    setUploadError('');

    if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type)) {
      setUploadError(
        'Güvenlik nedeniyle yalnızca PNG, JPG, WEBP veya GIF formatında görsel yükleyebilirsiniz (SVG desteklenmez).'
      );
      return;
    }

    if (file.size > MAX_RAW_FILE_BYTES) {
      setUploadError('Görsel boyutu en fazla 8 MB olabilir.');
      return;
    }

    if (
      embeddedImageMatches.length >= MAX_EMBEDDED_IMAGES ||
      attachedImages.length >= MAX_EMBEDDED_IMAGES
    ) {
      setUploadError(`Bir içeriğe en fazla ${MAX_EMBEDDED_IMAGES} adet görsel ekleyebilirsiniz.`);
      return;
    }

    setUploadingImage(true);
    try {
      const compressedDataUrl = await compressImageToDataUrl(file);
      const finalImageUrl = await uploadImageOrFallback(
        compressedDataUrl,
        file.name
      );
      const cleanAlt =
        file.name
          .replace(/\.[^/.]+$/, '')
          .replace(/[\[\]()]/g, '')
          .slice(0, 40) || 'Ekran Görüntüsü';
      const imageMarkdown = `\n![${cleanAlt}](${finalImageUrl})\n`;

      const el = textareaRef.current;
      const start = el ? el.selectionStart : value.length;
      const end = el ? el.selectionEnd : value.length;
      const nextValue = value.substring(0, start) + imageMarkdown + value.substring(end);
      onChange(nextValue);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : 'Görsel yüklenirken bir hata oluştu.'
      );
    } finally {
      setUploadingImage(false);
    }
  };

  const handleFileInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await processAndInsertImageFile(file);
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        e.preventDefault();
        const file = item.getAsFile();
        if (file) {
          await processAndInsertImageFile(file);
        }
        return;
      }
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLTextAreaElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer?.files?.[0];
    if (file && file.type.startsWith('image/')) {
      await processAndInsertImageFile(file);
    }
  };

  return (
    <div
      className={`rounded-md border transition-colors overflow-hidden ${
        dragActive
          ? 'border-[#10B981] bg-[#10B981]/5'
          : 'border-[#232730] bg-[#0D0F12] focus-within:border-[#10B981]'
      }`}
    >
      {/* Araç Çubuğu */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-[#232730] bg-[#15181E]">
        <div className="flex items-center gap-1 font-mono">
          <button
            type="button"
            onClick={() => setTab('write')}
            title="Yazma Modu (Alt+P)"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              tab === 'write'
                ? 'bg-[#10B981] text-[#0D0F12]'
                : 'text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#0D0F12]'
            }`}
          >
            <Edit3 className="w-3.5 h-3.5" />
            Düzenle
          </button>
          <button
            type="button"
            onClick={() => setTab('preview')}
            title="Önizleme Modu (Alt+P)"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              tab === 'preview'
                ? 'bg-[#10B981] text-[#0D0F12]'
                : 'text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#0D0F12]'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            Önizleme
          </button>
        </div>

        {tab === 'write' && (
          <div className="flex flex-wrap items-center gap-0.5">
            <button
              type="button"
              title="Kalın (Ctrl+B)"
              onClick={() => insertFormat('**', '**', 'kalın metin')}
              className="p-1.5 rounded-md text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#0D0F12] transition-colors cursor-pointer"
            >
              <Bold className="w-4 h-4" />
            </button>
            <button
              type="button"
              title="İtalik (Ctrl+I)"
              onClick={() => insertFormat('*', '*', 'italik metin')}
              className="p-1.5 rounded-md text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#0D0F12] transition-colors cursor-pointer"
            >
              <Italic className="w-4 h-4" />
            </button>
            <button
              type="button"
              title="Alt Başlık"
              onClick={() => insertFormat('\n### ', '\n', 'Alt Başlık')}
              className="p-1.5 rounded-md text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#0D0F12] transition-colors cursor-pointer"
            >
              <Heading2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              title="Satır İçi Kod (Ctrl+E)"
              onClick={() => insertFormat('`', '`', 'kod')}
              className="p-1.5 rounded-md text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#0D0F12] transition-colors cursor-pointer"
            >
              <Code className="w-4 h-4" />
            </button>
            <button
              type="button"
              title="Kod Bloğu (Ctrl+Shift+C)"
              onClick={() => insertFormat('\n```typescript\n', '\n```\n', '// kodunuzu buraya yazın')}
              className="p-1.5 rounded-md text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#0D0F12] transition-colors cursor-pointer"
            >
              <Terminal className="w-4 h-4" />
            </button>
            <button
              type="button"
              title="Alıntı"
              onClick={() => insertFormat('\n> ', '\n', 'Alıntı metni')}
              className="p-1.5 rounded-md text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#0D0F12] transition-colors cursor-pointer"
            >
              <Quote className="w-4 h-4" />
            </button>
            <button
              type="button"
              title="Liste"
              onClick={() => insertFormat('\n- ', '\n', 'Liste öğesi')}
              className="p-1.5 rounded-md text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#0D0F12] transition-colors cursor-pointer"
            >
              <List className="w-4 h-4" />
            </button>
            <button
              type="button"
              title="Bağlantı Ekle (Ctrl+L)"
              onClick={() => insertFormat('[', '](https://ornek.com)', 'bağlantı metni')}
              className="p-1.5 rounded-md text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#0D0F12] transition-colors cursor-pointer"
            >
              <LinkIcon className="w-4 h-4" />
            </button>
            <button
              type="button"
              title="Görsel URL Bağlantısı Ekle"
              onClick={() => insertFormat('![', '](https://ornek.com/gorsel.png)', 'Görsel açıklaması')}
              className="p-1.5 rounded-md text-[#8B949E] hover:text-[#E6EDF3] hover:bg-[#0D0F12] transition-colors cursor-pointer"
            >
              <ImageIcon className="w-4 h-4" />
            </button>
            <button
              type="button"
              title="Üye Etiketle (@kullanici)"
              onClick={() => {
                const el = textareaRef.current;
                const pos = el ? el.selectionStart : value.length;
                const needSpace = pos > 0 && !/\s/.test(value[pos - 1]);
                const insertStr = needSpace ? ' @' : '@';
                const nextVal = value.slice(0, pos) + insertStr + value.slice(pos);
                const nextCaret = pos + insertStr.length;
                onChange(nextVal);
                detectMentionTrigger(nextVal, nextCaret);
                setTimeout(() => {
                  if (el) {
                    el.focus();
                    el.setSelectionRange(nextCaret, nextCaret);
                  }
                }, 0);
              }}
              className="p-1.5 rounded-md text-[#8B949E] hover:text-[#10B981] hover:bg-[#0D0F12] transition-colors cursor-pointer"
            >
              <AtSign className="w-4 h-4" />
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={handleFileInputChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploadingImage}
              title="Bilgisayardan Görsel Yükle veya Ctrl+V ile Yapıştır"
              onClick={() => fileInputRef.current?.click()}
              className="ml-1 inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-mono font-semibold bg-[#10B981]/15 hover:bg-[#10B981]/25 text-[#10B981] border border-[#10B981]/35 transition-colors disabled:opacity-50 cursor-pointer"
            >
              {uploadingImage ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ImagePlus className="w-3.5 h-3.5" />
              )}
              <span>{uploadingImage ? 'Yükleniyor...' : 'Görsel Yükle'}</span>
            </button>

            <button
              type="button"
              title="YouTube, Vimeo, Loom veya MP4 Video Ekle"
              onClick={() => setVideoBarOpen((v) => !v)}
              className={`ml-1 inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-mono font-semibold border transition-colors cursor-pointer ${
                videoBarOpen
                  ? 'bg-[#F59E0B] text-[#0D0F12] border-[#F59E0B]'
                  : 'bg-[#F59E0B]/15 hover:bg-[#F59E0B]/25 text-[#F59E0B] border-[#F59E0B]/35'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              <span>Video Ekle</span>
            </button>
          </div>
        )}
      </div>

      {videoBarOpen && tab === 'write' && (
        <div className="px-3.5 py-2.5 bg-[#15181E] border-b border-[#232730] space-y-2">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <input
              type="text"
              value={quickVideoUrl}
              onChange={(e) => setQuickVideoUrl(e.target.value)}
              placeholder="YouTube, Shorts, Vimeo, Loom veya .mp4 adresi..."
              className="flex-1 px-2.5 py-1.5 rounded-md text-xs font-mono bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981]"
            />
            <input
              type="text"
              value={quickVideoSource}
              onChange={(e) => setQuickVideoSource(e.target.value)}
              placeholder="Kaynak / Kanal Adı (Örn: Vercel)"
              className="sm:w-44 px-2.5 py-1.5 rounded-md text-xs font-mono bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981]"
            />
            <input
              type="text"
              value={quickVideoTitle}
              onChange={(e) => setQuickVideoTitle(e.target.value)}
              placeholder="Video başlığı (isteğe bağlı)"
              className="sm:w-44 px-2.5 py-1.5 rounded-md text-xs bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981]"
            />
            <button
              type="button"
              onClick={handleInsertQuickVideo}
              className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-md text-xs font-mono font-semibold bg-[#10B981] hover:bg-[#059669] text-[#0D0F12] cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Ekle
            </button>
          </div>
          <p className="text-[10px] font-mono text-[#8B949E]">
            Telif koruması: Eklenen videonun altında kaynak kanal adı ve orijinal yayıncı bağlantısı otomatik gösterilir.
          </p>
        </div>
      )}

      {uploadError && (
        <div className="px-4 py-2 bg-rose-500/10 border-b border-rose-500/25 text-xs text-rose-400 flex items-center justify-between">
          <span>{uploadError}</span>
          <button
            type="button"
            onClick={() => setUploadError('')}
            className="text-rose-400 hover:underline font-semibold ml-2"
          >
            Kapat
          </button>
        </div>
      )}

      {/* @kullanici Otomatik Tamamlama Menüsü */}
      {tab === 'write' && mentionState && mentionCandidates.length > 0 && (
        <div className="border-b border-[#232730] bg-[#15181E] px-2.5 py-2 space-y-1.5">
          <div className="flex items-center justify-between px-1 text-[10px] font-mono text-[#8B949E]">
            <span className="inline-flex items-center gap-1 font-semibold text-[#10B981]">
              <AtSign className="w-3 h-3" />
              ÜYE ETİKETLE ({mentionState.query ? `@${mentionState.query}` : 'önerilenler'})
            </span>
            <span>[↑↓ Seç • Tab/Enter Ekle • Esc Kapat]</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {mentionCandidates.map((u, idx) => {
              const isSelected = idx === mentionActiveIdx;
              return (
                <button
                  key={u.id}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    insertMentionUser(u);
                  }}
                  onMouseEnter={() => setMentionActiveIdx(idx)}
                  className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-md text-xs border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#10B981]/15 border-[#10B981] text-[#E6EDF3]'
                      : 'bg-[#0D0F12] border-[#232730] text-[#8B949E] hover:text-[#E6EDF3] hover:border-[#343B48]'
                  }`}
                >
                  <UserAvatar
                    name={u.displayName}
                    avatar={u.avatarColor}
                    className="w-5 h-5 rounded-sm text-[10px]"
                  />
                  <span className="font-semibold text-[#E6EDF3]">
                    {u.displayName}
                  </span>
                  <span className="font-mono text-[11px] text-[#10B981]">
                    @{u.username}
                  </span>
                  <span className="hidden sm:inline-flex items-center gap-0.5 font-mono text-[10px] text-[#F59E0B]">
                    <Award className="w-2.5 h-2.5" />
                    {u.reputation}p
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Editör / Önizleme Alanı */}
      {tab === 'write' ? (
        <textarea
          ref={textareaRef}
          rows={rows}
          value={value}
          onChange={(e) => {
            const nextText = e.target.value;
            const caret = e.target.selectionStart ?? nextText.length;
            onChange(nextText);
            detectMentionTrigger(nextText, caret);
          }}
          onClick={(e) => {
            const el = e.currentTarget;
            detectMentionTrigger(el.value, el.selectionStart ?? 0);
          }}
          onBlur={() => {
            setTimeout(() => setMentionState(null), 150);
          }}
          onKeyDown={handleEditorKeyDown}
          onPaste={handlePaste}
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          placeholder={placeholder}
          className="w-full p-4 bg-transparent text-sm text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none resize-y font-sans leading-relaxed"
        />
      ) : (
        <div className="p-4 min-h-[180px] bg-[#0D0F12]">
          {value.trim() ? (
            <MarkdownRenderer content={value} />
          ) : (
            <p className="text-sm text-[#8B949E] italic">Önizlenecek içerik henüz yazılmadı...</p>
          )}
        </div>
      )}

      {/* Eklenen Videoları Tek Tıkla Kaldırma Paneli */}
      {attachedVideos.length > 0 && (
        <div className="px-3.5 py-2.5 border-t border-[#232730] bg-[#15181E] space-y-2">
          <span className="text-xs font-bold text-[#E6EDF3] flex items-center gap-1.5">
            <Film className="w-3.5 h-3.5 text-[#F59E0B]" />
            İçeriğe Eklenen Videolar ({attachedVideos.length})
          </span>
          <div className="flex flex-wrap gap-2">
            {attachedVideos.map((vid, idx) => (
              <div
                key={`${vid.index}-${idx}`}
                className="flex items-center gap-2.5 p-1.5 pr-2.5 rounded-md border border-[#232730] bg-[#0D0F12]"
              >
                <div className="w-11 h-8 rounded-sm bg-[#15181E] border border-[#232730] flex items-center justify-center text-[#F59E0B] text-[10px] font-mono font-bold shrink-0">
                  {vid.info.provider === 'youtube' ? 'YT' : 'VİD'}
                </div>
                <div className="min-w-0 max-w-[170px]">
                  <p className="text-xs font-semibold text-[#E6EDF3] truncate">
                    {vid.title}
                  </p>
                  <p className="text-[10px] font-mono text-[#8B949E]">
                    {vid.info.providerLabel}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveAttachedVideo(vid.fullMatch, vid.index)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-semibold bg-rose-500/15 text-rose-400 hover:bg-rose-500 hover:text-white transition-colors cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Kaldır</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Eklenen Görselleri Tek Tıkla Kaldırma / Yönetim Paneli */}
      {attachedImages.length > 0 && (
        <div className="px-3.5 py-2.5 border-t border-[#232730] bg-[#15181E] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#E6EDF3] flex items-center gap-1.5">
              <ImageIcon className="w-3.5 h-3.5 text-[#10B981]" />
              İçeriğe Eklenen Görseller ({attachedImages.length})
            </span>
            {attachedImages.length > 1 && (
              <button
                type="button"
                onClick={handleRemoveAllImages}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold bg-rose-500/15 text-rose-400 hover:bg-rose-500/25 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                Tüm Görselleri Kaldır
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {attachedImages.map((img, idx) => (
              <div
                key={`${img.index}-${idx}`}
                className="flex items-center gap-2.5 p-1.5 pr-2.5 rounded-md border border-[#232730] bg-[#0D0F12]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img.url}
                  alt={img.alt}
                  className="w-11 h-11 rounded-sm object-cover border border-[#232730] shrink-0 bg-[#15181E]"
                />
                <div className="min-w-0 max-w-[130px]">
                  <p className="text-xs font-semibold text-[#E6EDF3] truncate">
                    {img.alt}
                  </p>
                  <p className="text-[10px] font-mono text-[#8B949E]">
                    {img.url.startsWith('data:image/')
                      ? 'Yüklenen Resim'
                      : 'Harici Görsel'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveAttachedImage(img.fullMatch, img.index)}
                  title="Bu resmi içerikten kaldır"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-semibold bg-rose-500/15 text-rose-400 hover:bg-rose-500 hover:text-white transition-colors cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Resmi Kaldır</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="px-3.5 py-2 border-t border-[#232730] bg-[#15181E] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#8B949E]">
        <span>
          <strong className="text-[#E6EDF3]">@</strong> üye etiketle •{' '}
          <strong className="text-[#E6EDF3]">Ctrl+Enter</strong> gönder •{' '}
          <strong className="text-[#E6EDF3]">Ctrl+B</strong> kalın •{' '}
          <strong className="text-[#E6EDF3]">Ctrl+E</strong> kod •{' '}
          <strong className="text-[#E6EDF3]">Ctrl+V</strong> görsel
        </span>
        <div className="flex items-center gap-2.5">
          {embeddedImageMatches.length > 0 && (
            <span className="px-2 py-0.5 rounded-sm bg-[#10B981]/15 text-[#10B981] font-semibold">
              {embeddedImageMatches.length}/{MAX_EMBEDDED_IMAGES} görsel
            </span>
          )}
          <span className="tabular-nums">{plainTextLength} krk</span>
        </div>
      </div>
    </div>
  );
}
