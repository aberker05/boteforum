'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Copy,
  Check,
  Terminal,
  Maximize2,
  X,
  WrapText,
} from 'lucide-react';
import { parseVideoSource } from '@/lib/videoUtils';
import { VideoPlayerCard } from './VideoEmbed';

interface MarkdownRendererProps {
  content: string;
  className?: string;
}

const SAFE_RASTER_DATA_IMAGE_REGEX =
  /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=\s]+$/i;
const SAFE_DATA_VIDEO_REGEX =
  /^data:video\/(?:mp4|webm);base64,[a-zA-Z0-9+/=\s]+$/i;

function isSafeLinkHref(href?: string): boolean {
  if (!href) return false;
  const trimmed = href.trim();
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('data:video/')) {
    return trimmed.length <= 3_600_000 && SAFE_DATA_VIDEO_REGEX.test(trimmed);
  }
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('file:')
  ) {
    return false;
  }
  return (
    lower.startsWith('http://') ||
    lower.startsWith('https://') ||
    lower.startsWith('mailto:') ||
    lower.startsWith('/') ||
    lower.startsWith('#')
  );
}

function isSafeImageSrc(src?: string): boolean {
  if (!src) return false;
  const trimmed = src.trim();
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('data:text/') ||
    lower.startsWith('data:image/svg') ||
    lower.startsWith('http://')
  ) {
    return false;
  }
  if (lower.startsWith('data:')) {
    return SAFE_RASTER_DATA_IMAGE_REGEX.test(trimmed);
  }
  if (lower.startsWith('/')) {
    return (
      !lower.startsWith('//') &&
      !lower.startsWith('/\\') &&
      !lower.startsWith('/api/') &&
      !lower.startsWith('/admin')
    );
  }
  return lower.startsWith('https://');
}

function safeMarkdownUrlTransform(url: string, key: string): string {
  if (!url) return '';
  if (key === 'src') {
    return isSafeImageSrc(url) ? url.trim() : '';
  }
  return isSafeLinkHref(url) ? url.trim() : '';
}

function extractTextFromChildren(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractTextFromChildren).join('');
  }
  if (React.isValidElement(node)) {
    const props = node.props as { children?: React.ReactNode };
    return extractTextFromChildren(props.children);
  }
  return '';
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
    } else {
      const textArea = document.createElement('textarea');
      textArea.value = text;
      textArea.style.position = 'fixed';
      textArea.style.left = '-9999px';
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
    }
    return true;
  } catch {
    return false;
  }
}

function InlineCodeCopy({ children }: { children: React.ReactNode }) {
  const [copied, setCopied] = useState(false);
  const text = extractTextFromChildren(children);

  const handleCopy = async () => {
    if (!text) return;
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  };

  return (
    <code
      onClick={handleCopy}
      title="Kopyalamak için tıklayın"
      className="inline-flex items-center gap-1 cursor-pointer hover:ring-1 hover:ring-[#10B981]/50 transition-all"
    >
      <span>{children}</span>
      {copied && (
        <span className="text-[10px] font-sans font-bold text-[#10B981] ml-0.5">
          ✓
        </span>
      )}
    </code>
  );
}

const CODE_KEYWORDS = new Set([
  'import', 'export', 'from', 'default', 'const', 'let', 'var', 'function',
  'async', 'await', 'return', 'if', 'else', 'elif', 'for', 'while', 'do',
  'switch', 'case', 'break', 'continue', 'try', 'catch', 'except', 'finally',
  'throw', 'raise', 'new', 'delete', 'typeof', 'instanceof', 'in', 'of',
  'class', 'extends', 'implements', 'interface', 'type', 'enum', 'namespace',
  'public', 'private', 'protected', 'readonly', 'static', 'abstract', 'override',
  'def', 'lambda', 'yield', 'with', 'as', 'pass', 'global', 'nonlocal',
  'package', 'using', 'struct', 'fn', 'mut', 'pub', 'impl', 'trait', 'match',
  'where', 'select', 'insert', 'into', 'values', 'update', 'set', 'join',
  'left', 'right', 'inner', 'outer', 'on', 'group', 'order', 'by', 'having',
  'limit', 'offset', 'create', 'alter', 'drop', 'table', 'index', 'view',
  'primary', 'key', 'foreign', 'references', 'cascade', 'distinct', 'union',
  'and', 'or', 'not', 'is', 'like', 'between', 'exists', 'void', 'int',
  'float', 'double', 'char', 'bool', 'boolean', 'string', 'number', 'any',
  'unknown', 'never', 'object', 'record',
]);

const CODE_LITERALS = new Set([
  'true', 'false', 'null', 'undefined', 'nan', 'infinity',
  'none', 'self', 'this', 'super', 'console', 'window', 'document', 'process',
]);

const TOKEN_MASTER_REGEX =
  /(\/\/.*$|#(?!!\[).*$|--\s.*$|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|@[a-zA-Z_]\w*|<\/?[a-zA-Z][\w.-]*|0x[0-9a-fA-F]+\b|\b\d+(?:\.\d+)?\b|\b[a-zA-Z_$][\w$]*(?=\s*\()|\b[a-zA-Z_$][\w$]*\b)/gm;

function renderHighlightedCodeLines(rawCode: string, language: string): React.ReactNode[] {
  const lines = rawCode ? rawCode.split('\n') : [''];
  const lang = language.toLowerCase();
  const isPlain = lang === 'text' || lang === 'txt' || lang === 'plaintext';
  let inBlockComment = false;

  return lines.map((line, lineIdx) => {
    if (isPlain || !line) {
      return (
        <div key={lineIdx} className="min-h-[1.35em]">
          {line || '\u00A0'}
        </div>
      );
    }

    const nodes: React.ReactNode[] = [];
    let cursor = 0;

    // Çok satırlı /* ... */ yorum desteği
    while (cursor < line.length) {
      if (inBlockComment) {
        const endIdx = line.indexOf('*/', cursor);
        if (endIdx === -1) {
          nodes.push(
            <span key={`${lineIdx}-bc-${cursor}`} className="text-[#8B949E] italic">
              {line.slice(cursor)}
            </span>
          );
          cursor = line.length;
          break;
        } else {
          nodes.push(
            <span key={`${lineIdx}-bc-${cursor}`} className="text-[#8B949E] italic">
              {line.slice(cursor, endIdx + 2)}
            </span>
          );
          cursor = endIdx + 2;
          inBlockComment = false;
          continue;
        }
      }

      const startBlockIdx = line.indexOf('/*', cursor);
      const segmentEnd = startBlockIdx === -1 ? line.length : startBlockIdx;
      const segment = line.slice(cursor, segmentEnd);

      if (segment) {
        TOKEN_MASTER_REGEX.lastIndex = 0;
        let lastIndex = 0;
        let match: RegExpExecArray | null;

        while ((match = TOKEN_MASTER_REGEX.exec(segment)) !== null) {
          if (match.index > lastIndex) {
            nodes.push(segment.slice(lastIndex, match.index));
          }
          const tok = match[0];
          const key = `${lineIdx}-${cursor}-${match.index}`;

          if (
            tok.startsWith('//') ||
            tok.startsWith('-- ') ||
            (tok.startsWith('#') &&
              (lang === 'py' ||
                lang === 'python' ||
                lang === 'sh' ||
                lang === 'bash' ||
                lang === 'shell' ||
                lang === 'yaml' ||
                lang === 'yml' ||
                lang === 'powershell' ||
                lang === 'ps1' ||
                match.index === 0))
          ) {
            nodes.push(
              <span key={key} className="text-[#8B949E] italic">
                {tok}
              </span>
            );
          } else if (
            tok.startsWith('"') ||
            tok.startsWith("'") ||
            tok.startsWith('`')
          ) {
            nodes.push(
              <span key={key} className="text-[#7EE787]">
                {tok}
              </span>
            );
          } else if (tok.startsWith('@') || tok.startsWith('<')) {
            nodes.push(
              <span key={key} className="text-[#79C0FF]">
                {tok}
              </span>
            );
          } else if (/^(?:0x[0-9a-fA-F]+|\d+(?:\.\d+)?)$/.test(tok)) {
            nodes.push(
              <span key={key} className="text-[#F59E0B]">
                {tok}
              </span>
            );
          } else {
            const lowerTok = tok.toLowerCase();
            const nextChar = segment[match.index + tok.length] || '';
            const isFnCall = /^\s*\(/.test(segment.slice(match.index + tok.length));

            if (CODE_KEYWORDS.has(lowerTok) && nextChar !== ':') {
              nodes.push(
                <span key={key} className="text-[#FF7B72] font-semibold">
                  {tok}
                </span>
              );
            } else if (CODE_LITERALS.has(lowerTok)) {
              nodes.push(
                <span key={key} className="text-[#F59E0B]">
                  {tok}
                </span>
              );
            } else if (isFnCall) {
              nodes.push(
                <span key={key} className="text-[#D2A8FF]">
                  {tok}
                </span>
              );
            } else if (/^[A-Z][A-Za-z0-9_]*$/.test(tok)) {
              nodes.push(
                <span key={key} className="text-[#79C0FF]">
                  {tok}
                </span>
              );
            } else {
              nodes.push(tok);
            }
          }

          lastIndex = match.index + tok.length;
        }

        if (lastIndex < segment.length) {
          nodes.push(segment.slice(lastIndex));
        }
      }

      if (startBlockIdx !== -1) {
        const closeIdx = line.indexOf('*/', startBlockIdx + 2);
        if (closeIdx === -1) {
          nodes.push(
            <span key={`${lineIdx}-bcs-${startBlockIdx}`} className="text-[#8B949E] italic">
              {line.slice(startBlockIdx)}
            </span>
          );
          inBlockComment = true;
          cursor = line.length;
        } else {
          nodes.push(
            <span key={`${lineIdx}-bcf-${startBlockIdx}`} className="text-[#8B949E] italic">
              {line.slice(startBlockIdx, closeIdx + 2)}
            </span>
          );
          cursor = closeIdx + 2;
        }
      } else {
        cursor = line.length;
      }
    }

    return (
      <div key={lineIdx} className="min-h-[1.35em]">
        {nodes}
      </div>
    );
  });
}

const MENTION_TEXT_REGEX = /(^|\s)(@([a-zA-Z0-9_]{3,24}))\b/g;

function linkifyMentionsInNodes(children: React.ReactNode): React.ReactNode {
  return React.Children.map(children, (child, idx) => {
    if (typeof child !== 'string') {
      return child;
    }
    if (!child.includes('@')) {
      return child;
    }

    MENTION_TEXT_REGEX.lastIndex = 0;
    const parts: React.ReactNode[] = [];
    let lastIdx = 0;
    let match: RegExpExecArray | null;

    while ((match = MENTION_TEXT_REGEX.exec(child)) !== null) {
      const leadSpace = match[1];
      const fullMention = match[2];
      const username = match[3].toLowerCase();
      const mentionStart = match.index + leadSpace.length;

      if (mentionStart > lastIdx) {
        parts.push(child.slice(lastIdx, mentionStart));
      }

      parts.push(
        <Link
          key={`mention-${idx}-${mentionStart}`}
          href={`/kullanici/${username}`}
          className="inline-flex items-center px-1 py-0.2 rounded-sm bg-[#10B981]/12 border border-[#10B981]/30 text-[#10B981] font-mono text-[0.9em] font-semibold no-underline hover:bg-[#10B981]/20 transition-colors"
        >
          {fullMention}
        </Link>
      );

      lastIdx = mentionStart + fullMention.length;
    }

    if (parts.length === 0) {
      return child;
    }
    if (lastIdx < child.length) {
      parts.push(child.slice(lastIdx));
    }
    return <>{parts}</>;
  });
}

function CodeBlockContainer({ children }: { children: React.ReactNode }) {
  const [copied, setCopied] = useState(false);
  const [wordWrap, setWordWrap] = useState(false);

  // Alt code elementinden dil bilgisini ve ham metni çıkar
  let language = 'kod';
  if (React.isValidElement(children)) {
    const childProps = children.props as { className?: string };
    const match = /language-([\w-]+)/.exec(childProps.className || '');
    if (match && match[1]) {
      language = match[1].toLowerCase();
    }
  }

  const rawCode = extractTextFromChildren(children).replace(/\n$/, '');
  const lines = rawCode ? rawCode.split('\n') : [''];
  const lineCount = lines.length;
  const highlightedLines = useMemo(
    () => renderHighlightedCodeLines(rawCode, language),
    [rawCode, language]
  );

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(rawCode);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="my-4 rounded-md overflow-hidden border border-[#232730] bg-[#0D0F12] group relative">
      {/* Üst Kod Başlık Çubuğu */}
      <div className="flex items-center justify-between px-3.5 py-2 bg-[#15181E] border-b border-[#232730] text-xs font-mono text-[#8B949E]">
        <div className="flex items-center gap-2">
          <Terminal className="w-3.5 h-3.5 text-[#10B981]" />
          <span className="font-bold uppercase tracking-wider text-[11px] text-[#E6EDF3]">
            {language}
          </span>
          <span className="text-[11px] text-[#8B949E]">• {lineCount} satır</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setWordWrap(!wordWrap)}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-sm text-[11px] font-medium transition-colors cursor-pointer border ${
              wordWrap
                ? 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/40'
                : 'bg-[#0D0F12] hover:border-[#343B48] text-[#8B949E] border-[#232730]'
            }`}
            title="Satır Kaydırmayı Aç/Kapat"
          >
            <WrapText className="w-3 h-3" />
            <span className="hidden sm:inline">Kaydır</span>
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-sm text-[11px] font-semibold transition-colors cursor-pointer border ${
              copied
                ? 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/40'
                : 'bg-[#10B981] hover:bg-[#059669] text-[#0D0F12] border-[#10B981]'
            }`}
            title="Kodu Panoya Kopyala"
          >
            {copied ? (
              <>
                <Check className="w-3 h-3" />
                <span>Kopyalandı</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" />
                <span>Kopyala</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Satır Numaralı Kod İçeriği */}
      <div className="flex overflow-x-auto text-xs sm:text-[13px] font-mono leading-relaxed custom-scrollbar">
        {lineCount > 1 && (
          <div
            aria-hidden="true"
            className="select-none py-3.5 pl-3 pr-2.5 text-right text-[#8B949E]/60 bg-[#0D0F12] border-r border-[#232730] shrink-0"
          >
            {lines.map((_, idx) => (
              <div key={idx}>{idx + 1}</div>
            ))}
          </div>
        )}
        <pre
          className={`!my-0 !rounded-none !border-0 !bg-transparent flex-1 p-3.5 text-[#E6EDF3] ${
            wordWrap ? 'whitespace-pre-wrap break-words' : 'overflow-x-auto'
          }`}
        >
          <code>{highlightedLines}</code>
        </pre>
      </div>
    </div>
  );
}

export const MarkdownRenderer = React.memo(function MarkdownRenderer({
  content,
  className = '',
}: MarkdownRendererProps) {
  const [lightboxImage, setLightboxImage] = useState<{ src: string; alt: string } | null>(null);

  React.useEffect(() => {
    if (!lightboxImage) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxImage(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxImage]);

  return (
    <>
      <div className={`markdown-body text-[#E6EDF3] ${className}`}>
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          urlTransform={safeMarkdownUrlTransform}
          components={{
            p: ({ children }) => {
              return (
                <div className="my-3 leading-relaxed">
                  {linkifyMentionsInNodes(children)}
                </div>
              );
            },
            li: ({ children }) => {
              return <li>{linkifyMentionsInNodes(children)}</li>;
            },
            pre: ({ children }) => <CodeBlockContainer>{children}</CodeBlockContainer>,
            code: ({ className: codeClass, children }) => {
              const isBlock = Boolean(codeClass && codeClass.includes('language-'));
              if (isBlock) {
                return <code className={codeClass}>{children}</code>;
              }
              return <InlineCodeCopy>{children}</InlineCodeCopy>;
            },
            a: ({ href, children }) => {
              if (!isSafeLinkHref(href)) {
                return <span className="text-slate-400 line-through">{children}</span>;
              }
              const labelText = extractTextFromChildren(children).trim();
              const videoInfo = href ? parseVideoSource(href) : null;
              const isExplicitVideoEmbed =
                Boolean(videoInfo) &&
                (labelText.startsWith('🎬') ||
                  /^video\b/i.test(labelText) ||
                  labelText === href ||
                  href?.startsWith('data:video/'));

              if (videoInfo && isExplicitVideoEmbed && href) {
                const rawLabel = labelText.replace(/^🎬\s*Video:\s*/i, '').trim();
                const sourceMatch = /\|\s*Kaynak:\s*(.+)$/i.exec(rawLabel);
                const explicitSource = sourceMatch ? sourceMatch[1].trim() : undefined;
                const cleanTitle = rawLabel
                  .replace(/\|\s*Kaynak:.*$/i, '')
                  .trim();
                return (
                  <div className="my-3.5">
                    <VideoPlayerCard
                      url={href}
                      title={
                        cleanTitle && cleanTitle !== href
                          ? cleanTitle
                          : 'Konu Video İncelemesi'
                      }
                      sourceCredit={explicitSource}
                    />
                  </div>
                );
              }

              const isExternal = href?.startsWith('http://') || href?.startsWith('https://');
              return (
                <a
                  href={href}
                  target={isExternal ? '_blank' : undefined}
                  rel={isExternal ? 'noopener noreferrer nofollow' : undefined}
                >
                  {children}
                </a>
              );
            },
            img: ({ src, alt }) => {
              const srcStr = typeof src === 'string' ? src : undefined;
              if (!isSafeImageSrc(srcStr) || !srcStr) return null;
              return (
                <span className="block my-3">
                  <button
                    type="button"
                    onClick={() => setLightboxImage({ src: srcStr, alt: alt || 'Görsel' })}
                    className="relative group inline-block max-w-full rounded-md overflow-hidden border border-[#232730] cursor-zoom-in"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={srcStr}
                      alt={alt || 'Forum görseli'}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="max-h-96 w-auto object-contain rounded-md transition-transform group-hover:scale-[1.01]"
                    />
                    <span className="absolute bottom-2 right-2 px-2 py-1 rounded-sm bg-[#0D0F12]/85 border border-[#232730] text-[#E6EDF3] font-mono text-[10px] font-medium opacity-0 group-hover:opacity-100 transition-opacity inline-flex items-center gap-1">
                      <Maximize2 className="w-3 h-3 text-[#10B981]" />
                      Büyüt
                    </span>
                  </button>
                </span>
              );
            },
          }}
        >
          {content}
        </ReactMarkdown>
      </div>

      {/* Tam Ekran Görsel Önizleme (Lightbox) Modalı */}
      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs cursor-zoom-out"
        >
          <div className="relative max-w-5xl max-h-[90vh] flex flex-col items-center">
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              className="absolute -top-10 right-0 p-2 rounded-md bg-[#15181E] hover:border-[#10B981] border border-[#232730] text-[#E6EDF3] transition-colors cursor-pointer"
              title="Kapat"
            >
              <X className="w-5 h-5" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightboxImage.src}
              alt={lightboxImage.alt}
              referrerPolicy="no-referrer"
              className="max-w-full max-h-[85vh] object-contain rounded-md border border-[#232730]"
            />
            {lightboxImage.alt && (
              <p className="mt-2 text-xs font-mono text-[#8B949E]">{lightboxImage.alt}</p>
            )}
          </div>
        </div>
      )}
    </>
  );
});
