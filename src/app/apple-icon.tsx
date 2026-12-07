import { renderAppIconImage } from '@/lib/appIcon';

export const runtime = 'nodejs';
export const size = {
  width: 180,
  height: 180,
};
export const contentType = 'image/png';

export default function AppleIcon() {
  return renderAppIconImage(180, { rounded: false });
}
