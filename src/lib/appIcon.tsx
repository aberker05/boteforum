import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';

let cachedMonoFont:
  | Array<{
      name: string;
      data: ArrayBuffer;
      weight: 400;
      style: 'normal';
    }>
  | null = null;

function loadLocalIconFont() {
  if (cachedMonoFont) return cachedMonoFont;
  try {
    const monoBuf = readFileSync(
      join(process.cwd(), 'public', 'fonts', 'og-mono-400.woff')
    );
    const arrayBuffer = monoBuf.buffer.slice(
      monoBuf.byteOffset,
      monoBuf.byteOffset + monoBuf.byteLength
    ) as ArrayBuffer;
    cachedMonoFont = [
      {
        name: 'OgMono',
        data: arrayBuffer,
        weight: 400,
        style: 'normal',
      },
    ];
    return cachedMonoFont;
  } catch {
    return [];
  }
}

export function renderAppIconImage(
  dimension: number,
  options?: { rounded?: boolean; maskable?: boolean }
): ImageResponse {
  const rounded = Boolean(options?.rounded);
  const maskable = Boolean(options?.maskable);
  const fonts = loadLocalIconFont();

  if (dimension <= 64) {
    const radius = rounded ? Math.round(dimension * 0.22) : 0;
    const svgSize = Math.round(dimension * 0.72);
    return new ImageResponse(
      (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: '#0D0F12',
            borderRadius: radius,
            border: '1.5px solid #232730',
          }}
        >
          <svg
            width={svgSize}
            height={svgSize}
            viewBox="0 0 24 24"
            fill="none"
          >
            <path
              d="M5 7L11 12L5 17"
              stroke="#10B981"
              strokeWidth="2.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M12.5 17H19"
              stroke="#10B981"
              strokeWidth="2.75"
              strokeLinecap="round"
            />
          </svg>
        </div>
      ),
      {
        width: dimension,
        height: dimension,
        ...(fonts.length > 0 ? { fonts } : {}),
      }
    );
  }

  const tileRatio = maskable ? 0.64 : 0.78;
  const tileSize = Math.round(dimension * tileRatio);
  const tileRadius = Math.round(tileSize * 0.24);
  const borderWidth = Math.max(2, Math.round(dimension * 0.012));
  const svgSize = Math.round(tileSize * 0.62);

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#0D0F12',
          borderRadius: rounded ? Math.round(dimension * 0.22) : 0,
        }}
      >
        <div
          style={{
            width: tileSize,
            height: tileSize,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: '#15181E',
            borderRadius: tileRadius,
            border: `${borderWidth}px solid #232730`,
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.45)',
          }}
        >
          <svg
            width={svgSize}
            height={svgSize}
            viewBox="0 0 24 24"
            fill="none"
          >
            <path
              d="M5 7L11 12L5 17"
              stroke="#10B981"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M12.5 17H19"
              stroke="#10B981"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </div>
    ),
    {
      width: dimension,
      height: dimension,
      ...(fonts.length > 0 ? { fonts } : {}),
    }
  );
}
