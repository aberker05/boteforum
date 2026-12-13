'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Shield,
  Users,
  Layers,
  MessageSquare,
  CheckCircle2,
  Plus,
  Trash2,
  Edit2,
  Check,
  X,
  Search,
  Award,
  Flag,
  ExternalLink,
  AlertOctagon,
  Palette,
  Upload,
  RotateCcw,
  Ban,
  UserCheck,
  Clock,
  ScrollText,
  VolumeX,
} from 'lucide-react';
import {
  CategoryIcon,
  CATEGORY_ICON_OPTIONS,
  RICH_COLOR_PALETTE,
} from './CategoryIcon';
import { BrandLogo, BRAND_LOGO_ICONS, renderBrandIcon } from './BrandLogo';
import { UserAvatar } from './UserAvatar';
import {
  AdminContentManager,
  type AdminThreadRecord,
  type AdminCommentRecord,
} from './AdminContentManager';
import { DEFAULT_SITE_SETTINGS, type SiteSettings } from '@/lib/siteSettings';
import type { ContentReportItem } from '@/lib/reports';
import {
  SUPPORT_CATEGORIES,
  type SupportTicketItem,
  type SupportTicketStatus,
} from '@/lib/support';
import type {
  TechNewsItem,
  AdminTechNewsCommentItem,
} from '@/lib/techNews';
import type {
  ModerationLogItem,
  ActiveMutedUserRecord,
} from '@/lib/moderationLog';
import { formatRelativeTime } from '@/lib/utils';

const ICONS = CATEGORY_ICON_OPTIONS.map((i) => i.name);

const COLORS = RICH_COLOR_PALETTE.map((c) => c.hex);

export interface AdminUserItem {
  id: string;
  username: string;
  email: string;
  displayName: string;
  avatarColor: string;
  role: string;
  reputation: number;
  createdAt: string | Date;
  _count: {
    threads: number;
    comments: number;
  };
}

export interface AdminCategoryItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  icon: string;
  color: string;
  order: number;
  _count: {
    threads: number;
  };
}

interface AdminDashboardProps {
  currentAdminId: string;
  viewerRole?: 'ADMIN' | 'MODERATOR';
  stats: {
    totalUsers: number;
    totalThreads: number;
    solvedThreads: number;
    totalComments: number;
    totalCategories: number;
  };
  users: AdminUserItem[];
  categories: AdminCategoryItem[];
  threads?: AdminThreadRecord[];
  comments?: AdminCommentRecord[];
  techNews?: TechNewsItem[];
  techNewsComments?: AdminTechNewsCommentItem[];
  reports: ContentReportItem[];
  supportTickets?: SupportTicketItem[];
  initialModerationLogs?: ModerationLogItem[];
  initialActiveMutes?: ActiveMutedUserRecord[];
  initialSiteSettings?: SiteSettings;
}

export function AdminDashboard({
  currentAdminId,
  viewerRole = 'ADMIN',
  stats,
  users: initialUsers,
  categories: initialCategories,
  threads = [],
  comments = [],
  techNews = [],
  techNewsComments = [],
  reports: initialReports,
  supportTickets: initialSupportTickets = [],
  initialModerationLogs = [],
  initialActiveMutes = [],
  initialSiteSettings = DEFAULT_SITE_SETTINGS,
}: AdminDashboardProps) {
  const router = useRouter();
  const isAdmin = viewerRole === 'ADMIN';
  const [activeTab, setActiveTab] = useState<
    'branding' | 'content' | 'users' | 'categories' | 'reports' | 'support' | 'logs'
  >('content');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const tab = params.get('sekme');
    if (tab === 'raporlar') {
      setActiveTab('reports');
    } else if (tab === 'destek' && isAdmin) {
      setActiveTab('support');
    } else if (tab === 'denetim') {
      setActiveTab('logs');
    }
  }, [isAdmin]);
  const [users, setUsers] = useState<AdminUserItem[]>(initialUsers);
  const [categories, setCategories] = useState<AdminCategoryItem[]>(initialCategories);
  const [reports, setReports] = useState<ContentReportItem[]>(initialReports);
  const [tickets, setTickets] = useState<SupportTicketItem[]>(initialSupportTickets);
  const [modLogs, setModLogs] = useState<ModerationLogItem[]>(initialModerationLogs);
  const [activeMutes, setActiveMutes] = useState<ActiveMutedUserRecord[]>(initialActiveMutes);
  const [muteUsername, setMuteUsername] = useState('');
  const [muteDurationHours, setMuteDurationHours] = useState<number>(24);
  const [muteReason, setMuteReason] = useState('');
  const [mutingSubmitting, setMutingSubmitting] = useState(false);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const pendingReportsCount = reports.filter((r) => r.status === 'PENDING').length;
  const openTicketsCount = tickets.filter((t) => t.status === 'OPEN').length;
  const [userSearch, setUserSearch] = useState('');
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Site Kimliği & Logo Ayarları State
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(initialSiteSettings);
  const [savingSettings, setSavingSettings] = useState(false);

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) {
      setError('Lütfen 1.5 MB boyutundan küçük bir logo görseli (.png, .svg, .jpg, .webp) seçin.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSiteSettings((prev) => ({
          ...prev,
          logoType: 'image',
          logoImageUrl: reader.result as string,
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveSiteSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setSavingSettings(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(siteSettings),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Site ayarları kaydedilemedi.');
      } else {
        setSiteSettings(data.settings);
        setSuccessMsg('Site adı ve logo ayarları başarıyla güncellendi!');
        router.refresh();
        setTimeout(() => setSuccessMsg(''), 3500);
      }
    } catch {
      setError('Bağlantı hatası oluştu.');
    } finally {
      setSavingSettings(false);
    }
  };

  // Yeni Kullanıcı Ekleme Modal State
  const [newUserOpen, setNewUserOpen] = useState(false);
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState('MEMBER');
  const [savingUser, setSavingUser] = useState(false);

  // Kategori Form State
  const [editingCategory, setEditingCategory] = useState<AdminCategoryItem | null>(null);
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catIcon, setCatIcon] = useState('MessageSquare');
  const [catColor, setCatColor] = useState('#6366f1');
  const [catOrder, setCatOrder] = useState(categories.length + 1);
  const [savingCat, setSavingCat] = useState(false);

  const filteredUsers = users.filter(
    (u) =>
      u.username.toLowerCase().includes(userSearch.toLowerCase()) ||
      u.displayName.toLowerCase().includes(userSearch.toLowerCase()) ||
      u.email.toLowerCase().includes(userSearch.toLowerCase())
  );

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSavingUser(true);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: newDisplayName,
          username: newUsername,
          email: newEmail,
          password: newPassword,
          role: newRole,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Kullanıcı oluşturulamadı.');
      } else {
        if (data.user) {
          setUsers((prev) => [
            {
              ...data.user,
              avatarColor: '#6366f1',
              createdAt: new Date().toISOString(),
              _count: { threads: 0, comments: 0 },
            },
            ...prev,
          ]);
        }
        setNewUserOpen(false);
        setNewDisplayName('');
        setNewUsername('');
        setNewEmail('');
        setNewPassword('');
        setNewRole('MEMBER');
      }
    } catch {
      setError('Bağlantı hatası oluştu.');
    } finally {
      setSavingUser(false);
    }
  };

  const handleRoleChange = async (userId: string, newRole: string) => {
    setError('');
    const prevUsers = users;
    // 0ms Anlık (Optimistic) rol değişimi
    setUsers((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, role: newRole } : u))
    );
    try {
      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, role: newRole }),
      });
      const data = await res.json();
      if (!res.ok) {
        setUsers(prevUsers);
        setError(data.error || 'Rol güncellenemedi.');
      }
    } catch {
      setUsers(prevUsers);
      setError('Bağlantı hatası oluştu.');
    }
  };

  const handleDeleteUser = async (userId: string, username: string) => {
    if (
      !confirm(
        `@${username} kullanıcısını ve tüm konu/yorumlarını kalıcı olarak silmek istediğinize emin misiniz?`
      )
    )
      return;

    setError('');
    const prevUsers = users;
    // 0ms Anlık listeden kaldır
    setUsers((prev) => prev.filter((u) => u.id !== userId));
    try {
      const res = await fetch(`/api/admin/users?id=${userId}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        setUsers(prevUsers);
        setError(data.error || 'Kullanıcı silinemedi.');
      }
    } catch {
      setUsers(prevUsers);
      setError('Bağlantı hatası oluştu.');
    }
  };

  const resetCategoryForm = () => {
    setEditingCategory(null);
    setCatName('');
    setCatDesc('');
    setCatIcon('MessageSquare');
    setCatColor('#6366f1');
    setCatOrder(categories.length + 1);
  };

  const startEditCategory = (cat: AdminCategoryItem) => {
    setEditingCategory(cat);
    setCatName(cat.name);
    setCatDesc(cat.description);
    setCatIcon(cat.icon);
    setCatColor(cat.color);
    setCatOrder(cat.order);
  };

  const handleCategorySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim() || !catDesc.trim()) return;

    setError('');
    setSavingCat(true);
    try {
      const method = editingCategory ? 'PATCH' : 'POST';
      const payload = editingCategory
        ? {
            id: editingCategory.id,
            name: catName,
            description: catDesc,
            icon: catIcon,
            color: catColor,
            order: Number(catOrder),
          }
        : {
            name: catName,
            description: catDesc,
            icon: catIcon,
            color: catColor,
            order: Number(catOrder),
          };

      const res = await fetch('/api/admin/categories', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Kategori kaydedilemedi.');
      } else {
        if (editingCategory && data.category) {
          setCategories((prev) =>
            prev.map((c) =>
              c.id === editingCategory.id
                ? { ...c, ...data.category, _count: c._count }
                : c
            )
          );
        } else if (data.category) {
          setCategories((prev) => [
            ...prev,
            { ...data.category, _count: { threads: 0 } },
          ]);
        }
        resetCategoryForm();
      }
    } catch {
      setError('Bağlantı hatası oluştu.');
    } finally {
      setSavingCat(false);
    }
  };

  const handleDeleteCategory = async (cat: AdminCategoryItem) => {
    if (
      !confirm(
        `"${cat.name}" kategorisini ve içindeki ${cat._count.threads} konuyu silmek istediğinize emin misiniz?`
      )
    )
      return;

    setError('');
    const prevCategories = categories;
    setCategories((prev) => prev.filter((c) => c.id !== cat.id));
    try {
      const res = await fetch(`/api/admin/categories?id=${cat.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        setCategories(prevCategories);
        setError(data.error || 'Kategori silinemedi.');
      }
    } catch {
      setCategories(prevCategories);
      setError('Bağlantı hatası oluştu.');
    }
  };

  const handleReportAction = async (
    reportId: string,
    action: 'dismiss' | 'deleteContent'
  ) => {
    if (
      action === 'deleteContent' &&
      !confirm(
        'Raporlanan içeriği kalıcı olarak silmek ve şikayeti çözüldü olarak işaretlemek istediğinize emin misiniz?'
      )
    ) {
      return;
    }

    setError('');
    const prevReports = reports;
    setReports((prev) =>
      prev.map((r) =>
        r.id === reportId
          ? { ...r, status: action === 'dismiss' ? 'DISMISSED' : 'RESOLVED' }
          : r
      )
    );
    try {
      const res = await fetch('/api/reports', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reportId, action }),
      });
      const data = await res.json();
      if (!res.ok) {
        setReports(prevReports);
        setError(data.error || 'İşlem başarısız.');
      }
    } catch {
      setReports(prevReports);
      setError('Bağlantı hatası oluştu.');
    }
  };

  const handleDeleteReportRecord = async (reportId: string) => {
    setError('');
    const prevReports = reports;
    setReports((prev) => prev.filter((r) => r.id !== reportId));
    try {
      const res = await fetch(`/api/reports?id=${reportId}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        setReports(prevReports);
      }
    } catch {
      setReports(prevReports);
      setError('Bağlantı hatası oluştu.');
    }
  };

  const handleUpdateTicket = async (
    ticketId: string,
    status?: SupportTicketStatus,
    adminReply?: string
  ) => {
    setError('');
    const prevTickets = tickets;
    const nowIso = new Date().toISOString();

    // 0ms Anlık (Optimistic) UI Güncellemesi
    setTickets((prev) =>
      prev.map((t) => {
        if (t.id !== ticketId) return t;
        const nextReply =
          adminReply !== undefined ? adminReply.trim() : t.adminReply;
        const nextStatus =
          status || (nextReply && t.status === 'OPEN' ? 'ANSWERED' : t.status);
        return {
          ...t,
          status: nextStatus,
          adminReply: nextReply,
          repliedAt: adminReply !== undefined ? nowIso : t.repliedAt,
        };
      })
    );
    setSuccessMsg('Destek/talep kaydı güncellendi ve kullanıcıya bildirim gönderildi.');
    setTimeout(() => setSuccessMsg(''), 3000);

    try {
      const res = await fetch('/api/support', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticketId, status, adminReply }),
      });
      if (!res.ok) {
        setTickets(prevTickets);
        setError('Talep güncellenemedi.');
      }
    } catch {
      setTickets(prevTickets);
      setError('Bağlantı hatası oluştu.');
    }
  };

  const handleDeleteTicketRecord = async (ticketId: string) => {
    if (!confirm('Bu destek/talep kaydını kalıcı olarak silmek istediğinize emin misiniz?')) {
      return;
    }
    setError('');
    const prevTickets = tickets;
    setTickets((prev) => prev.filter((t) => t.id !== ticketId));
    try {
      const res = await fetch(`/api/support?id=${ticketId}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        setTickets(prevTickets);
      }
    } catch {
      setTickets(prevTickets);
      setError('Bağlantı hatası oluştu.');
    }
  };

  const handleMuteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTarget = muteUsername.trim().replace(/^@/, '');
    if (!cleanTarget) {
      setError('Susturulacak kullanıcı adını (@kullanici_adi) girin.');
      return;
    }
    setError('');
    setSuccessMsg('');
    setMutingSubmitting(true);
    try {
      const res = await fetch('/api/admin/moderation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'mute',
          username: cleanTarget,
          durationHours: muteDurationHours,
          reason: muteReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Susturma işlemi başarısız.');
      } else {
        if (Array.isArray(data.logs)) setModLogs(data.logs);
        if (Array.isArray(data.activeMutes)) setActiveMutes(data.activeMutes);
        setMuteUsername('');
        setMuteReason('');
        setSuccessMsg(
          `@${cleanTarget} kullanıcısına ${muteDurationHours} saat süreli yazma kısıtlaması uygulandı.`
        );
      }
    } catch {
      setError('Bağlantı hatası oluştu.');
    } finally {
      setMutingSubmitting(false);
    }
  };

  const handleUnmuteUser = async (userId: string, username: string) => {
    setError('');
    setSuccessMsg('');
    try {
      const res = await fetch('/api/admin/moderation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'unmute', userId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Susturma kaldırılamadı.');
      } else {
        if (Array.isArray(data.logs)) setModLogs(data.logs);
        if (Array.isArray(data.activeMutes)) setActiveMutes(data.activeMutes);
        setSuccessMsg(`@${username} kullanıcısının yazma kısıtlaması kaldırıldı.`);
      }
    } catch {
      setError('Bağlantı hatası oluştu.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Üst Başlık */}
      <div className="rounded-md bg-[#15181E] border border-[#232730] p-5 sm:p-6 text-[#E6EDF3] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-md bg-[#0D0F12] border border-[#232730] flex items-center justify-center text-[#10B981] shrink-0">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm bg-[#10B981]/10 border border-[#10B981]/30 text-[#10B981] font-mono text-[10px] font-semibold mb-1">
              ADMIN.CONSOLE // YÖNETİM MERKEZİ
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-[#E6EDF3]">
              {siteSettings.siteNamePrimary}
              {siteSettings.siteNameAccent}{' '}
              {isAdmin ? 'Yönetim Paneli' : 'Moderasyon Paneli'}
            </h1>
            <p className="text-xs text-[#8B949E] mt-0.5">
              {isAdmin
                ? 'İçerikleri, üye yetkilerini, kategorileri, raporları ve destek/şikayet taleplerini yönetin.'
                : 'Topluluk konularını, yorumları ve üye içerik şikayet raporlarını denetleyin.'}
            </p>
          </div>
        </div>
        <Link
          href="/"
          className="px-3.5 py-2 rounded-md text-xs font-mono font-semibold bg-[#0D0F12] hover:border-[#10B981]/50 border border-[#232730] text-[#E6EDF3] transition-colors self-start sm:self-auto shrink-0"
        >
          ← Foruma Dön
        </Link>
      </div>

      {/* İstatistik Kartları */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="rounded-md border border-[#232730] bg-[#15181E] p-3.5">
          <div className="flex items-center justify-between text-[#8B949E] mb-1">
            <span className="text-[11px] font-mono font-semibold">TOPLAM ÜYE</span>
            <Users className="w-3.5 h-3.5 text-[#10B981]" />
          </div>
          <p className="text-xl font-mono font-bold text-[#E6EDF3]">
            {stats.totalUsers}
          </p>
        </div>

        <div className="rounded-md border border-[#232730] bg-[#15181E] p-3.5">
          <div className="flex items-center justify-between text-[#8B949E] mb-1">
            <span className="text-[11px] font-mono font-semibold">TOPLAM KONU</span>
            <MessageSquare className="w-3.5 h-3.5 text-[#3B82F6]" />
          </div>
          <p className="text-xl font-mono font-bold text-[#E6EDF3]">
            {stats.totalThreads}
          </p>
        </div>

        <div className="rounded-md border border-[#232730] bg-[#15181E] p-3.5">
          <div className="flex items-center justify-between text-[#8B949E] mb-1">
            <span className="text-[11px] font-mono font-semibold">ÇÖZÜLEN KONU</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" />
          </div>
          <p className="text-xl font-mono font-bold text-[#E6EDF3]">
            {stats.solvedThreads}
          </p>
        </div>

        <div className="rounded-md border border-[#232730] bg-[#15181E] p-3.5">
          <div className="flex items-center justify-between text-[#8B949E] mb-1">
            <span className="text-[11px] font-mono font-semibold">TOPLAM YORUM</span>
            <MessageSquare className="w-3.5 h-3.5 text-[#F59E0B]" />
          </div>
          <p className="text-xl font-mono font-bold text-[#E6EDF3]">
            {stats.totalComments}
          </p>
        </div>

        <div className="rounded-md border border-[#232730] bg-[#15181E] p-3.5 col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between text-[#8B949E] mb-1">
            <span className="text-[11px] font-mono font-semibold">KATEGORİ</span>
            <Layers className="w-3.5 h-3.5 text-[#10B981]" />
          </div>
          <p className="text-xl font-mono font-bold text-[#E6EDF3]">
            {stats.totalCategories}
          </p>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-md bg-rose-500/10 border border-rose-500/30 text-xs font-medium text-rose-400">
          {error}
        </div>
      )}

      {successMsg && (
        <div className="p-3.5 rounded-md bg-[#10B981]/10 border border-[#10B981]/30 text-xs font-semibold text-[#10B981] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {successMsg}
        </div>
      )}

      {/* Ekrana Tam Sığan Duyarlı Yönetim / Moderasyon Sekme Seçici */}
      <div
        className={`rounded-md border border-[#232730] bg-[#15181E] p-1.5 grid gap-1.5 ${
          isAdmin
            ? 'grid-cols-2 sm:grid-cols-4 xl:grid-cols-7'
            : 'grid-cols-1 sm:grid-cols-3'
        }`}
      >
        <button
          type="button"
          onClick={() => setActiveTab('content')}
          className={`flex items-center justify-between gap-1.5 px-3 py-2 rounded-md text-xs font-semibold border transition-colors cursor-pointer min-w-0 ${
            activeTab === 'content'
              ? 'bg-[#10B981] text-[#0D0F12] border-[#10B981]'
              : 'bg-[#0D0F12] border-[#232730] text-[#8B949E] hover:text-[#E6EDF3] hover:border-[#343B48]'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 min-w-0">
            <MessageSquare className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">İçerik &amp; Yorum</span>
          </span>
          <span
            className={`font-mono text-[10px] px-1.5 py-0.5 rounded-sm font-bold shrink-0 tabular-nums ${
              activeTab === 'content'
                ? 'bg-[#0D0F12]/20 text-[#0D0F12]'
                : 'bg-[#15181E] text-[#8B949E]'
            }`}
          >
            {threads.length + comments.length}
          </span>
        </button>

        {isAdmin && (
          <>
            <button
              type="button"
              onClick={() => setActiveTab('branding')}
              className={`flex items-center justify-between gap-1.5 px-3 py-2 rounded-md text-xs font-semibold border transition-colors cursor-pointer min-w-0 ${
                activeTab === 'branding'
                  ? 'bg-[#10B981] text-[#0D0F12] border-[#10B981]'
                  : 'bg-[#0D0F12] border-[#232730] text-[#8B949E] hover:text-[#E6EDF3] hover:border-[#343B48]'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <Palette className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Site &amp; Logo</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('users')}
              className={`flex items-center justify-between gap-1.5 px-3 py-2 rounded-md text-xs font-semibold border transition-colors cursor-pointer min-w-0 ${
                activeTab === 'users'
                  ? 'bg-[#10B981] text-[#0D0F12] border-[#10B981]'
                  : 'bg-[#0D0F12] border-[#232730] text-[#8B949E] hover:text-[#E6EDF3] hover:border-[#343B48]'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <Users className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Kullanıcılar</span>
              </span>
              <span
                className={`font-mono text-[10px] px-1.5 py-0.5 rounded-sm font-bold shrink-0 tabular-nums ${
                  activeTab === 'users'
                    ? 'bg-[#0D0F12]/20 text-[#0D0F12]'
                    : 'bg-[#15181E] text-[#8B949E]'
                }`}
              >
                {users.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('categories')}
              className={`flex items-center justify-between gap-1.5 px-3 py-2 rounded-md text-xs font-semibold border transition-colors cursor-pointer min-w-0 ${
                activeTab === 'categories'
                  ? 'bg-[#10B981] text-[#0D0F12] border-[#10B981]'
                  : 'bg-[#0D0F12] border-[#232730] text-[#8B949E] hover:text-[#E6EDF3] hover:border-[#343B48]'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <Layers className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Kategoriler</span>
              </span>
              <span
                className={`font-mono text-[10px] px-1.5 py-0.5 rounded-sm font-bold shrink-0 tabular-nums ${
                  activeTab === 'categories'
                    ? 'bg-[#0D0F12]/20 text-[#0D0F12]'
                    : 'bg-[#15181E] text-[#8B949E]'
                }`}
              >
                {categories.length}
              </span>
            </button>
          </>
        )}

        <button
          type="button"
          onClick={() => setActiveTab('reports')}
          className={`flex items-center justify-between gap-1.5 px-3 py-2 rounded-md text-xs font-semibold border transition-colors cursor-pointer min-w-0 ${
            activeTab === 'reports'
              ? 'bg-rose-500 text-white border-rose-500'
              : 'bg-[#0D0F12] border-[#232730] text-[#8B949E] hover:text-[#E6EDF3] hover:border-rose-500/40'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 min-w-0">
            <Flag className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Raporlar</span>
          </span>
          <span
            className={`font-mono text-[10px] px-1.5 py-0.5 rounded-sm font-bold shrink-0 tabular-nums ${
              pendingReportsCount > 0
                ? 'bg-rose-500 text-white'
                : activeTab === 'reports'
                ? 'bg-black/25 text-white'
                : 'bg-[#15181E] text-[#8B949E]'
            }`}
          >
            {pendingReportsCount > 0 ? `${pendingReportsCount} Yeni` : reports.length}
          </span>
        </button>

        {isAdmin && (
          <button
            type="button"
            onClick={() => setActiveTab('support')}
            className={`flex items-center justify-between gap-1.5 px-3 py-2 rounded-md text-xs font-semibold border transition-colors cursor-pointer min-w-0 ${
              activeTab === 'support'
                ? 'bg-[#F59E0B] text-[#0D0F12] border-[#F59E0B]'
                : 'bg-[#0D0F12] border-[#232730] text-[#8B949E] hover:text-[#E6EDF3] hover:border-[#F59E0B]/40'
            }`}
          >
            <span className="inline-flex items-center gap-1.5 min-w-0">
              <MessageSquare className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Destek &amp; Talep</span>
            </span>
            <span
              className={`font-mono text-[10px] px-1.5 py-0.5 rounded-sm font-bold shrink-0 tabular-nums ${
                openTicketsCount > 0
                  ? 'bg-[#F59E0B] text-[#0D0F12]'
                  : activeTab === 'support'
                  ? 'bg-[#0D0F12]/20 text-[#0D0F12]'
                  : 'bg-[#15181E] text-[#8B949E]'
              }`}
            >
              {openTicketsCount > 0 ? `${openTicketsCount} Açık` : tickets.length}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setActiveTab('logs')}
          className={`flex items-center justify-between gap-1.5 px-3 py-2 rounded-md text-xs font-semibold border transition-colors cursor-pointer min-w-0 ${
            activeTab === 'logs'
              ? 'bg-[#10B981] text-[#0D0F12] border-[#10B981]'
              : 'bg-[#0D0F12] border-[#232730] text-[#8B949E] hover:text-[#E6EDF3] hover:border-[#10B981]/40'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 min-w-0">
            <ScrollText className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Denetim &amp; Susturma</span>
          </span>
          <span
            className={`font-mono text-[10px] px-1.5 py-0.5 rounded-sm font-bold shrink-0 tabular-nums ${
              activeMutes.length > 0
                ? 'bg-[#F59E0B] text-[#0D0F12]'
                : activeTab === 'logs'
                ? 'bg-[#0D0F12]/20 text-[#0D0F12]'
                : 'bg-[#15181E] text-[#8B949E]'
            }`}
          >
            {activeMutes.length > 0 ? `${activeMutes.length} Sust.` : modLogs.length}
          </span>
        </button>
      </div>

      {/* İÇERİK & YORUM YÖNETİMİ SEKMESİ */}
      {activeTab === 'content' && (
        <AdminContentManager
          initialThreads={threads}
          initialComments={comments}
          initialTechNews={techNews}
          initialTechNewsComments={techNewsComments}
          canCreateNews={isAdmin}
          categories={categories.map((c) => ({
            id: c.id,
            name: c.name,
            color: c.color,
          }))}
        />
      )}

      {/* SİTE & LOGO AYARLARI SEKMESİ */}
      {isAdmin && activeTab === 'branding' && (
        <form
          onSubmit={handleSaveSiteSettings}
          className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
        >
          {/* Sol: Düzenleme Formu */}
          <div className="lg:col-span-7 rounded-md border border-[#232730] bg-[#15181E] p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-[#232730] pb-4">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-[#E6EDF3] flex items-center gap-2">
                  <Palette className="w-4 h-4 text-[#10B981]" />
                  Site Kimliği, İsim ve Logo Özelleştirme
                </h2>
                <p className="text-xs text-[#8B949E] mt-0.5">
                  Sitenizin üst menüde, tarayıcı sekmesinde ve alt bilgi (footer) alanında görünen adını ve logosunu buradan değiştirebilirsiniz.
                </p>
              </div>
            </div>

            {/* 1. Site İsmi ve Slogan */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-mono font-semibold text-[#E6EDF3] mb-1.5">
                  Site Ana Adı (1. Kısım) *
                </label>
                <input
                  type="text"
                  required
                  maxLength={24}
                  value={siteSettings.siteNamePrimary}
                  onChange={(e) =>
                    setSiteSettings({
                      ...siteSettings,
                      siteNamePrimary: e.target.value,
                    })
                  }
                  placeholder="Örn: BÖTE veya Tekno"
                  className="w-full px-3 py-2 rounded-md text-sm bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981]"
                />
              </div>

              <div>
                <label className="block text-xs font-mono font-semibold text-[#E6EDF3] mb-1.5">
                  Vurgulu İsim (2. Kısım - Renkli)
                </label>
                <input
                  type="text"
                  maxLength={24}
                  value={siteSettings.siteNameAccent}
                  onChange={(e) =>
                    setSiteSettings({
                      ...siteSettings,
                      siteNameAccent: e.target.value,
                    })
                  }
                  placeholder="Örn: Forum, Hub, Meydan (boş bırakılabilir)"
                  className="w-full px-3 py-2 rounded-md text-sm bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-mono font-semibold text-[#E6EDF3] mb-1.5">
                Alt Başlık / Slogan (Logo Altında Görünür)
              </label>
              <input
                type="text"
                maxLength={50}
                value={siteSettings.siteTagline}
                onChange={(e) =>
                  setSiteSettings({
                    ...siteSettings,
                    siteTagline: e.target.value,
                  })
                }
                placeholder="Örn: Geliştirici & Teknoloji Forumu"
                className="w-full px-3 py-2 rounded-md text-sm bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981]"
              />
            </div>

            {/* 2. Logo Türü Seçimi */}
            <div className="space-y-3 pt-2 border-t border-[#232730]">
              <label className="block text-xs font-mono font-semibold text-[#E6EDF3]">
                Logo Türü Seçin
              </label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setSiteSettings({ ...siteSettings, logoType: 'icon' })
                  }
                  className={`p-2.5 rounded-md border text-xs font-mono font-semibold text-center transition-colors cursor-pointer ${
                    siteSettings.logoType === 'icon'
                      ? 'border-[#10B981] bg-[#10B981]/15 text-[#10B981]'
                      : 'border-[#232730] bg-[#0D0F12] text-[#8B949E] hover:text-[#E6EDF3]'
                  }`}
                >
                  Hazır İkon Logo
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSiteSettings({ ...siteSettings, logoType: 'text' })
                  }
                  className={`p-2.5 rounded-md border text-xs font-mono font-semibold text-center transition-colors cursor-pointer ${
                    siteSettings.logoType === 'text'
                      ? 'border-[#10B981] bg-[#10B981]/15 text-[#10B981]'
                      : 'border-[#232730] bg-[#0D0F12] text-[#8B949E] hover:text-[#E6EDF3]'
                  }`}
                >
                  Harf / Monogram
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSiteSettings({ ...siteSettings, logoType: 'image' })
                  }
                  className={`p-2.5 rounded-md border text-xs font-mono font-semibold text-center transition-colors cursor-pointer ${
                    siteSettings.logoType === 'image'
                      ? 'border-[#10B981] bg-[#10B981]/15 text-[#10B981]'
                      : 'border-[#232730] bg-[#0D0F12] text-[#8B949E] hover:text-[#E6EDF3]'
                  }`}
                >
                  Kendi Görselim (Resim)
                </button>
              </div>

              {/* İkon Seçici */}
              {siteSettings.logoType === 'icon' && (
                <div className="p-3.5 rounded-md bg-[#0D0F12] border border-[#232730] space-y-2">
                  <span className="block text-[11px] font-mono font-semibold text-[#8B949E]">
                    Logo İkonu Seçin:
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {BRAND_LOGO_ICONS.map((item) => (
                      <button
                        key={item.name}
                        type="button"
                        onClick={() =>
                          setSiteSettings({
                            ...siteSettings,
                            logoIcon: item.name,
                          })
                        }
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-semibold transition-colors cursor-pointer ${
                          siteSettings.logoIcon === item.name
                            ? 'border-[#10B981] bg-[#10B981] text-[#0D0F12]'
                            : 'border-[#232730] bg-[#15181E] text-[#8B949E] hover:text-[#E6EDF3]'
                        }`}
                      >
                        {renderBrandIcon(item.name, 'w-4 h-4')}
                        <span>{item.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Harf / Monogram Girişi */}
              {siteSettings.logoType === 'text' && (
                <div className="p-3.5 rounded-md bg-[#0D0F12] border border-[#232730] space-y-1.5">
                  <label className="block text-xs font-mono font-semibold text-[#E6EDF3]">
                    Logo Harfleri (1-3 Karakter, Örn: BF, TR, DEV)
                  </label>
                  <input
                    type="text"
                    maxLength={3}
                    value={siteSettings.logoText}
                    onChange={(e) =>
                      setSiteSettings({
                        ...siteSettings,
                        logoText: e.target.value.toUpperCase(),
                      })
                    }
                    placeholder="BF"
                    className="w-32 px-3 py-2 rounded-md text-sm font-mono font-bold uppercase bg-[#15181E] border border-[#232730] text-[#E6EDF3] focus:outline-none focus:border-[#10B981]"
                  />
                </div>
              )}

              {/* Resim / Görsel Logo Yükleme veya URL */}
              {siteSettings.logoType === 'image' && (
                <div className="p-4 rounded-md bg-[#0D0F12] border border-[#232730] space-y-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-semibold bg-[#10B981] hover:bg-[#059669] text-[#0D0F12] cursor-pointer transition-colors">
                      <Upload className="w-4 h-4" />
                      Bilgisayardan Logo Seç (.png, .jpg, .webp)
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleLogoFileChange}
                        className="hidden"
                      />
                    </label>
                    {siteSettings.logoImageUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setSiteSettings({ ...siteSettings, logoImageUrl: '' })
                        }
                        className="text-xs font-mono font-semibold text-rose-400 hover:underline cursor-pointer"
                      >
                        Görseli Kaldır
                      </button>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] font-mono font-semibold text-[#8B949E] mb-1">
                      veya doğrudan Logo Görsel URL&apos;si girin:
                    </label>
                    <input
                      type="text"
                      value={
                        siteSettings.logoImageUrl.startsWith('data:')
                          ? ''
                          : siteSettings.logoImageUrl
                      }
                      onChange={(e) =>
                        setSiteSettings({
                          ...siteSettings,
                          logoImageUrl: e.target.value,
                        })
                      }
                      placeholder="Örn: /logo.png veya https://ornek.com/logo.png"
                      className="w-full px-3 py-2 rounded-md text-xs font-mono bg-[#15181E] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981]"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* 3. Marka ve Logo Ana Rengi */}
            <div className="space-y-2 pt-2 border-t border-[#232730]">
              <label className="block text-xs font-mono font-semibold text-[#E6EDF3]">
                Marka ve Vurgu Rengi
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() =>
                      setSiteSettings({ ...siteSettings, brandColor: color })
                    }
                    className="w-8 h-8 rounded-md flex items-center justify-center text-white border border-[#232730] transition-transform hover:scale-105 cursor-pointer"
                    style={{ backgroundColor: color }}
                  >
                    {siteSettings.brandColor === color && (
                      <Check className="w-4 h-4" />
                    )}
                  </button>
                ))}
                <input
                  type="color"
                  value={siteSettings.brandColor}
                  onChange={(e) =>
                    setSiteSettings({
                      ...siteSettings,
                      brandColor: e.target.value,
                    })
                  }
                  className="w-9 h-9 rounded-md cursor-pointer border border-[#232730] bg-transparent"
                  title="Özel Renk Seç"
                />
              </div>
            </div>

            {/* 4. Footer Açıklaması ve Telif Metni */}
            <div className="space-y-3 pt-2 border-t border-[#232730]">
              <div>
                <label className="block text-xs font-mono font-semibold text-[#E6EDF3] mb-1">
                  Alt Bilgi (Footer) Tanıtım Yazısı
                </label>
                <textarea
                  rows={2}
                  maxLength={350}
                  value={siteSettings.footerDescription}
                  onChange={(e) =>
                    setSiteSettings({
                      ...siteSettings,
                      footerDescription: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-md text-xs bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] focus:outline-none focus:border-[#10B981]"
                />
              </div>

              <div>
                <label className="block text-xs font-mono font-semibold text-[#E6EDF3] mb-1">
                  Telif Hakkı (Copyright) Metni
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={siteSettings.copyrightText}
                  onChange={(e) =>
                    setSiteSettings({
                      ...siteSettings,
                      copyrightText: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-md text-xs bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] focus:outline-none focus:border-[#10B981]"
                />
              </div>
            </div>

            <div className="pt-3 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setSiteSettings(DEFAULT_SITE_SETTINGS)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-mono font-semibold border border-[#232730] bg-[#0D0F12] text-[#8B949E] hover:text-[#E6EDF3] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Varsayılana Dön
              </button>

              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md text-xs sm:text-sm font-semibold bg-[#10B981] hover:bg-[#059669] text-[#0D0F12] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Check className="w-4 h-4" />
                {savingSettings ? 'Kaydediliyor...' : 'Site & Logo Ayarlarını Kaydet'}
              </button>
            </div>
          </div>

          {/* Sağ: Canlı Önizleme Kartı */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-md border border-[#232730] bg-[#15181E] p-5 sm:p-6 space-y-4">
              <h3 className="text-xs font-mono font-semibold uppercase tracking-wider text-[#8B949E]">
                Canlı Görünüm Önizlemesi (Üst Menü)
              </h3>
              <div className="p-4 rounded-md border border-[#232730] bg-[#0D0F12] flex items-center justify-between">
                <BrandLogo settings={siteSettings} size="md" showTagline={true} />
                <span className="px-2 py-0.5 rounded-sm font-mono text-[10px] font-semibold bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30">
                  Navbar
                </span>
              </div>

              <h3 className="text-xs font-mono font-semibold uppercase tracking-wider text-[#8B949E] pt-2">
                Alt Bilgi (Footer) Önizlemesi
              </h3>
              <div className="p-4 rounded-md border border-[#232730] bg-[#0D0F12] space-y-2.5">
                <BrandLogo settings={siteSettings} size="sm" showTagline={false} />
                <p className="text-xs text-[#8B949E] leading-relaxed">
                  {siteSettings.footerDescription}
                </p>
                <p className="text-[11px] font-mono text-[#8B949E] pt-2 border-t border-[#232730]">
                  {siteSettings.copyrightText}
                </p>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* KULLANICI YÖNETİMİ SEKMESİ */}
      {activeTab === 'users' && (
        <div className="rounded-md border border-[#232730] bg-[#15181E] p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-base font-bold text-[#E6EDF3]">
              Kayıtlı Kullanıcılar ve Yetkileri
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-[#8B949E] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="İsim, @kullanıcı veya e-posta ara..."
                  className="w-full pl-9 pr-3 py-2 rounded-md text-xs font-mono bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981]"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setNewUserOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold bg-[#10B981] hover:bg-[#059669] text-[#0D0F12] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Yeni Kullanıcı Ekle
              </button>
            </div>
          </div>

          {newUserOpen && (
            <form
              onSubmit={handleCreateUser}
              className="rounded-md border border-[#10B981]/35 bg-[#0D0F12] p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-mono font-semibold uppercase tracking-wider text-[#10B981]">
                  Yeni Kullanıcı Oluştur
                </h3>
                <button
                  type="button"
                  onClick={() => setNewUserOpen(false)}
                  className="text-[#8B949E] hover:text-[#E6EDF3] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2.5">
                <input
                  type="text"
                  required
                  value={newDisplayName}
                  onChange={(e) => setNewDisplayName(e.target.value)}
                  placeholder="Ad Soyad"
                  className="px-3 py-2 rounded-md text-xs bg-[#15181E] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981]"
                />
                <input
                  type="text"
                  required
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  placeholder="kullanici_adi"
                  className="px-3 py-2 rounded-md text-xs font-mono bg-[#15181E] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981]"
                />
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="eposta@ornek.com"
                  className="px-3 py-2 rounded-md text-xs font-mono bg-[#15181E] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981]"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Şifre (min 8 krk)"
                  className="px-3 py-2 rounded-md text-xs font-mono bg-[#15181E] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981]"
                />
                <div className="flex gap-2">
                  <select
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value)}
                    className="flex-1 px-2.5 py-2 rounded-md text-xs font-mono font-semibold bg-[#15181E] border border-[#232730] text-[#E6EDF3]"
                  >
                    <option value="MEMBER">ÜYE</option>
                    <option value="MODERATOR">MOD</option>
                    <option value="ADMIN">ADMIN</option>
                  </select>
                  <button
                    type="submit"
                    disabled={savingUser}
                    className="px-3.5 py-2 rounded-md text-xs font-semibold bg-[#10B981] hover:bg-[#059669] text-[#0D0F12] cursor-pointer"
                  >
                    {savingUser ? '...' : 'Ekle'}
                  </button>
                </div>
              </div>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#232730] text-[11px] font-mono font-semibold uppercase text-[#8B949E]">
                  <th className="py-3 px-3">Kullanıcı</th>
                  <th className="py-3 px-3">E-posta</th>
                  <th className="py-3 px-3">İstatistik</th>
                  <th className="py-3 px-3">Rol / Yetki</th>
                  <th className="py-3 px-3 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#232730] text-sm">
                {filteredUsers.map((u) => {
                  const isSelf = u.id === currentAdminId;
                  const isBanned = u.role === 'BANNED';
                  return (
                    <tr
                      key={u.id}
                      className={`hover:bg-[#0D0F12]/60 ${
                        isBanned ? 'bg-rose-500/5' : ''
                      }`}
                    >
                      <td className="py-3.5 px-3">
                        <Link
                          href={`/kullanici/${u.username}`}
                          className="flex items-center gap-2.5 group"
                        >
                          <UserAvatar
                            name={u.displayName}
                            avatar={u.avatarColor}
                            className={`w-8 h-8 rounded-md text-xs border border-[#232730] ${
                              isBanned ? 'opacity-60 grayscale' : ''
                            }`}
                          />
                          <div>
                            <p className="font-semibold text-[#E6EDF3] group-hover:text-[#10B981] transition-colors flex items-center gap-1.5 flex-wrap">
                              <span className={isBanned ? 'line-through text-[#8B949E]' : ''}>
                                {u.displayName}
                              </span>
                              {isSelf && (
                                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-sm bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/30">
                                  Siz
                                </span>
                              )}
                              {isBanned && (
                                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-sm bg-rose-500/15 text-rose-400 border border-rose-500/30 font-semibold">
                                  ASKIYA ALINDI
                                </span>
                              )}
                            </p>
                            <p className="text-xs font-mono text-[#8B949E]">@{u.username}</p>
                          </div>
                        </Link>
                      </td>
                      <td className="py-3.5 px-3 text-xs font-mono text-[#8B949E]">
                        {u.email}
                      </td>
                      <td className="py-3.5 px-3 text-xs font-mono text-[#8B949E]">
                        <div className="flex items-center gap-2.5">
                          <span>{u._count.threads} konu</span>
                          <span>•</span>
                          <span>{u._count.comments} yorum</span>
                          <span>•</span>
                          <span className="inline-flex items-center gap-0.5 font-semibold text-[#F59E0B]">
                            <Award className="w-3.5 h-3.5" /> {u.reputation}p
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3">
                        <select
                          disabled={isSelf || loadingId === u.id}
                          value={u.role}
                          onChange={(e) => handleRoleChange(u.id, e.target.value)}
                          className={`px-2.5 py-1.5 rounded-md text-xs font-mono font-semibold border disabled:opacity-50 ${
                            isBanned
                              ? 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                              : 'bg-[#0D0F12] border-[#232730] text-[#E6EDF3]'
                          }`}
                        >
                          <option value="MEMBER">ÜYE (MEMBER)</option>
                          <option value="MODERATOR">MODERATÖR</option>
                          <option value="ADMIN">YÖNETİCİ (ADMIN)</option>
                          <option value="BANNED">YASAKLI (BANNED)</option>
                        </select>
                      </td>
                      <td className="py-3.5 px-3 text-right">
                        {!isSelf && (
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              disabled={loadingId === u.id}
                              onClick={() =>
                                handleRoleChange(u.id, isBanned ? 'MEMBER' : 'BANNED')
                              }
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                                isBanned
                                  ? 'bg-[#10B981]/15 border-[#10B981]/35 text-[#10B981] hover:bg-[#10B981]/25'
                                  : 'bg-[#F59E0B]/15 border-[#F59E0B]/35 text-[#F59E0B] hover:bg-[#F59E0B]/25'
                              }`}
                              title={
                                isBanned
                                  ? 'Kullanıcının yasağını kaldır ve normal üye yap'
                                  : 'Kullanıcıyı askıya al (giriş ve paylaşım yetkisini kapat)'
                              }
                            >
                              {isBanned ? (
                                <>
                                  <UserCheck className="w-3.5 h-3.5" />
                                  <span>Yasağı Kaldır</span>
                                </>
                              ) : (
                                <>
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>Askıya Al</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              disabled={loadingId === u.id}
                              onClick={() => handleDeleteUser(u.id, u.username)}
                              className="p-2 rounded-md text-[#8B949E] hover:text-rose-400 hover:bg-[#0D0F12] transition-colors cursor-pointer"
                              title="Kullanıcıyı Kalıcı Olarak Sil"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* KATEGORİ YÖNETİMİ SEKMESİ */}
      {activeTab === 'categories' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Sol: Yeni Kategori / Düzenleme Formu */}
          <form
            onSubmit={handleCategorySubmit}
            className="lg:col-span-5 rounded-md border border-[#232730] bg-[#15181E] p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#E6EDF3] flex items-center gap-2">
                {editingCategory ? (
                  <>
                    <Edit2 className="w-4 h-4 text-[#10B981]" />
                    Kategoriyi Düzenle
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4 text-[#10B981]" />
                    Yeni Kategori Ekle
                  </>
                )}
              </h3>
              {editingCategory && (
                <button
                  type="button"
                  onClick={resetCategoryForm}
                  className="text-xs font-mono text-[#8B949E] hover:text-[#E6EDF3] inline-flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" /> İptal
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-mono font-semibold text-[#E6EDF3] mb-1">
                Kategori Adı
              </label>
              <input
                type="text"
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="Örn: Siber Güvenlik & DevOps"
                className="w-full px-3 py-2 rounded-md text-sm bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981]"
              />
            </div>

            <div>
              <label className="block text-xs font-mono font-semibold text-[#E6EDF3] mb-1">
                Açıklama
              </label>
              <textarea
                rows={2}
                required
                value={catDesc}
                onChange={(e) => setCatDesc(e.target.value)}
                placeholder="Kategori içeriği hakkında kısa açıklama..."
                className="w-full px-3 py-2 rounded-md text-sm bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-mono font-semibold text-[#E6EDF3]">
                  İkon Seçimi ({CATEGORY_ICON_OPTIONS.length} İkon)
                </label>
                <span className="text-[11px] font-mono font-semibold text-[#10B981]">
                  {CATEGORY_ICON_OPTIONS.find((i) => i.name === catIcon)?.label || catIcon}
                </span>
              </div>
              <div className="grid grid-cols-7 sm:grid-cols-8 gap-1.5 p-2.5 rounded-md bg-[#0D0F12] border border-[#232730] max-h-48 overflow-y-auto custom-scrollbar">
                {CATEGORY_ICON_OPTIONS.map((item) => (
                  <button
                    key={item.name}
                    type="button"
                    title={`${item.label} (${item.group})`}
                    onClick={() => setCatIcon(item.name)}
                    className={`h-9 rounded-md flex items-center justify-center border transition-colors cursor-pointer ${
                      catIcon === item.name
                        ? 'border-[#10B981] bg-[#10B981] text-[#0D0F12]'
                        : 'border-[#232730] bg-[#15181E] text-[#8B949E] hover:border-[#10B981]/50 hover:text-[#E6EDF3]'
                    }`}
                  >
                    <CategoryIcon name={item.name} className="w-4 h-4" />
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-mono font-semibold text-[#E6EDF3] mb-1.5">
                  Kategori Rengi ({RICH_COLOR_PALETTE.length} Hazır Ton + Özel Renk Seçici)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {RICH_COLOR_PALETTE.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      title={c.label}
                      onClick={() => setCatColor(c.hex)}
                      className="w-7 h-7 rounded-md flex items-center justify-center text-white border border-[#232730] transition-transform hover:scale-105 cursor-pointer"
                      style={{ backgroundColor: c.hex }}
                    >
                      {catColor.toLowerCase() === c.hex.toLowerCase() && (
                        <Check className="w-3.5 h-3.5" />
                      )}
                    </button>
                  ))}
                  <input
                    type="color"
                    value={catColor}
                    onChange={(e) => setCatColor(e.target.value)}
                    className="w-8 h-8 rounded-md cursor-pointer border border-[#232730] bg-transparent"
                    title="Özel Renk Seç"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-mono font-semibold text-[#E6EDF3] mb-1">
                  Sıralama (Order)
                </label>
                <input
                  type="number"
                  value={catOrder}
                  onChange={(e) => setCatOrder(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-md text-sm font-mono bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] focus:outline-none focus:border-[#10B981]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingCat}
              className="w-full py-2.5 rounded-md text-xs sm:text-sm font-semibold bg-[#10B981] hover:bg-[#059669] text-[#0D0F12] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {savingCat
                ? 'Kaydediliyor...'
                : editingCategory
                ? 'Kategoriyi Güncelle'
                : 'Kategori Oluştur'}
            </button>
          </form>

          {/* Sağ: Mevcut Kategoriler Listesi */}
          <div className="lg:col-span-7 space-y-2.5">
            {categories.map((cat) => (
              <div
                key={cat.id}
                className="rounded-md border border-[#232730] bg-[#15181E] p-4 flex items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3.5">
                  <div
                    className="w-9 h-9 rounded-md flex items-center justify-center shrink-0 bg-[#0D0F12] border border-[#232730]"
                    style={{ color: cat.color }}
                  >
                    <CategoryIcon
                      name={cat.icon}
                      className="w-4 h-4"
                      color={cat.color}
                    />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-bold text-[#E6EDF3]">
                        {cat.name}
                      </h4>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-sm bg-[#0D0F12] border border-[#232730] text-[#8B949E]">
                        {cat._count.threads} konu
                      </span>
                    </div>
                    <p className="text-xs text-[#8B949E] mt-0.5">
                      {cat.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEditCategory(cat)}
                    className="p-2 rounded-md text-[#8B949E] hover:text-[#10B981] hover:bg-[#0D0F12] transition-colors cursor-pointer"
                    title="Düzenle"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={loadingId === cat.id}
                    onClick={() => handleDeleteCategory(cat)}
                    className="p-2 rounded-md text-[#8B949E] hover:text-rose-400 hover:bg-[#0D0F12] transition-colors cursor-pointer"
                    title="Sil"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* RAPORLANAN İÇERİKLER SEKMESİ */}
      {activeTab === 'reports' && (
        <div className="rounded-md border border-[#232730] bg-[#15181E] p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#E6EDF3] flex items-center gap-2">
                <AlertOctagon className="w-4 h-4 text-rose-400" />
                Kullanıcı Şikayetleri ve Raporlanan İçerikler
              </h2>
              <p className="text-xs text-[#8B949E] mt-0.5">
                Topluluk üyeleri tarafından bildirilen konu ve yorumları inceleyip tek tıkla işlem yapabilirsiniz.
              </p>
            </div>
          </div>

          {reports.length === 0 ? (
            <div className="rounded-md border border-[#232730] bg-[#0D0F12] p-10 text-center space-y-2">
              <CheckCircle2 className="w-7 h-7 text-[#10B981] mx-auto" />
              <p className="text-sm font-semibold text-[#E6EDF3]">
                Şu anda raporlanmış herhangi bir içerik bulunmuyor.
              </p>
              <p className="text-xs text-[#8B949E]">
                Kullanıcılar konu veya yorumlardaki &quot;Rapor Et&quot; butonunu kullandığında burada listelenir.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {reports.map((report) => {
                const isPending = report.status === 'PENDING';
                return (
                  <div
                    key={report.id}
                    className={`rounded-md border p-4 sm:p-5 transition-colors ${
                      isPending
                        ? 'border-rose-500/45 bg-rose-500/5'
                        : 'border-[#232730] bg-[#0D0F12] opacity-80'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3 font-mono">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-sm text-[10px] font-semibold uppercase border ${
                            report.targetType === 'THREAD'
                              ? 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30'
                              : report.targetType === 'NEWS_COMMENT'
                              ? 'bg-[#3B82F6]/15 text-[#60A5FA] border-[#3B82F6]/35'
                              : 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30'
                          }`}
                        >
                          {report.targetType === 'THREAD'
                            ? 'KONU ŞİKAYETİ'
                            : report.targetType === 'NEWS_COMMENT'
                            ? 'HABER YORUM ŞİKAYETİ'
                            : 'YORUM ŞİKAYETİ'}
                        </span>

                        <span
                          className={`px-2 py-0.5 rounded-sm text-[10px] font-semibold border ${
                            report.status === 'PENDING'
                              ? 'bg-rose-500/20 text-rose-400 border-rose-500/40'
                              : report.status === 'RESOLVED'
                              ? 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/30'
                              : 'bg-[#15181E] text-[#8B949E] border-[#232730]'
                          }`}
                        >
                          {report.status === 'PENDING'
                            ? 'İnceleme Bekliyor'
                            : report.status === 'RESOLVED'
                            ? 'İçerik Silindi / Çözüldü'
                            : 'Yoksayıldı'}
                        </span>

                        <span className="text-xs font-sans font-semibold text-rose-400">
                          Sebep: {report.reason}
                        </span>
                      </div>

                      <span className="text-xs text-[#8B949E]">
                        {formatRelativeTime(report.createdAt)}
                      </span>
                    </div>

                    {/* Raporlanan İçerik Özeti */}
                    <div className="rounded-md bg-[#15181E] border border-[#232730] p-3.5 mb-3">
                      <p className="text-[11px] font-mono font-semibold text-[#8B949E] uppercase mb-1">
                        Raporlanan İçerik Önizlemesi:
                      </p>
                      <p className="text-xs sm:text-sm text-[#E6EDF3] line-clamp-3">
                        {report.targetPreview}
                      </p>
                    </div>

                    {report.details && (
                      <p className="text-xs text-[#E6EDF3] mb-3 bg-[#15181E] border border-[#232730] px-3 py-2 rounded-md">
                        <strong className="font-semibold text-[#F59E0B]">Raporlayan Notu:</strong> {report.details}
                      </p>
                    )}

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2.5 border-t border-[#232730]">
                      <div className="text-xs text-[#8B949E]">
                        Bildiren Üye:{' '}
                        <Link
                          href={`/kullanici/${report.reporterUsername}`}
                          className="font-mono font-semibold text-[#10B981] hover:underline"
                        >
                          {report.reporterDisplayName} (@{report.reporterUsername})
                        </Link>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {report.threadSlug && (
                          <Link
                            href={
                              report.targetType === 'NEWS_COMMENT'
                                ? `/haberler/${report.threadSlug}#yorum-${report.targetId}`
                                : report.targetType === 'COMMENT'
                                ? `/konu/${report.threadSlug}#yorum-${report.targetId}`
                                : `/konu/${report.threadSlug}`
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold border border-[#232730] bg-[#15181E] text-[#E6EDF3] hover:border-[#10B981]/50 transition-colors"
                          >
                            <ExternalLink className="w-3.5 h-3.5 text-[#10B981]" />
                            {report.targetType === 'NEWS_COMMENT'
                              ? 'Habere Git'
                              : 'Konuya Git'}
                          </Link>
                        )}

                        {isPending && (
                          <>
                            <button
                              type="button"
                              disabled={loadingId === report.id}
                              onClick={() => handleReportAction(report.id, 'dismiss')}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-[#15181E] border border-[#232730] text-[#8B949E] hover:text-[#E6EDF3] transition-colors cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Sorun Yok (Yoksay)
                            </button>

                            <button
                              type="button"
                              disabled={loadingId === report.id}
                              onClick={() => handleReportAction(report.id, 'deleteContent')}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              İçeriği Sil ve Çöz
                            </button>
                          </>
                        )}

                        {isAdmin && (
                          <button
                            type="button"
                            disabled={loadingId === report.id}
                            onClick={() => handleDeleteReportRecord(report.id)}
                            className="p-1.5 rounded-md text-[#8B949E] hover:text-rose-400 hover:bg-[#15181E] transition-colors cursor-pointer"
                            title="Rapor Kaydını Sil"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* DESTEK, TALEP & ŞİKAYET MERKEZİ SEKMESİ */}
      {activeTab === 'support' && (
        <div className="rounded-md border border-[#232730] bg-[#15181E] p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#E6EDF3] flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[#10B981]" />
                Kullanıcı Destek, Talep ve Şikayet Bildirimleri
              </h2>
              <p className="text-xs text-[#8B949E] mt-0.5">
                Üyelerin `/destek` sayfasından gönderdiği teknik destek, özellik/kategori önerisi ve şikayetleri yanıtlayıp durumunu güncelleyebilirsiniz.
              </p>
            </div>
            <Link
              href="/destek"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-mono font-semibold bg-[#10B981]/15 text-[#10B981] border border-[#10B981]/35 hover:bg-[#10B981]/25 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Destek Sayfasını Gör
            </Link>
          </div>

          {tickets.length === 0 ? (
            <div className="rounded-md border border-[#232730] bg-[#0D0F12] p-10 text-center space-y-2">
              <CheckCircle2 className="w-7 h-7 text-[#10B981] mx-auto" />
              <p className="text-sm font-semibold text-[#E6EDF3]">
                Şu anda gönderilmiş herhangi bir destek veya talep bildirimi bulunmuyor.
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {tickets.map((t) => {
                const catInfo =
                  SUPPORT_CATEGORIES.find((c) => c.id === t.category) ||
                  SUPPORT_CATEGORIES[0];
                const draftVal =
                  replyDrafts[t.id] !== undefined
                    ? replyDrafts[t.id]
                    : t.adminReply || '';
                return (
                  <div
                    key={t.id}
                    className={`rounded-md border p-4 sm:p-5 space-y-3.5 transition-colors ${
                      t.status === 'OPEN'
                        ? 'border-[#F59E0B]/45 bg-[#F59E0B]/5'
                        : 'border-[#232730] bg-[#0D0F12]'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 font-mono">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm text-[11px] font-semibold bg-[#15181E] border border-[#232730]"
                          style={{ color: catInfo.color }}
                        >
                          <CategoryIcon
                            name={catInfo.icon}
                            className="w-3 h-3"
                            color={catInfo.color}
                          />
                          {catInfo.label}
                        </span>

                        {t.priority === 'HIGH' && (
                          <span className="px-2 py-0.5 rounded-sm text-[10px] font-semibold bg-rose-500/20 text-rose-400 border border-rose-500/40">
                            ⚡ ACİL
                          </span>
                        )}

                        <span
                          className={`px-2 py-0.5 rounded-sm text-[10px] font-semibold border ${
                            t.status === 'OPEN'
                              ? 'bg-[#F59E0B]/20 text-[#F59E0B] border-[#F59E0B]/40'
                              : t.status === 'ANSWERED'
                              ? 'bg-[#3B82F6]/15 text-[#60A5FA] border-[#3B82F6]/35'
                              : t.status === 'RESOLVED'
                              ? 'bg-[#10B981]/15 text-[#10B981] border-[#10B981]/35'
                              : 'bg-[#15181E] text-[#8B949E] border-[#232730]'
                          }`}
                        >
                          {t.status === 'OPEN'
                            ? 'İnceleme Bekliyor'
                            : t.status === 'ANSWERED'
                            ? 'Yanıtlandı'
                            : t.status === 'RESOLVED'
                            ? 'Çözüldü'
                            : 'Kapatıldı'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-xs text-[#8B949E]">
                        <span>{formatRelativeTime(t.createdAt)}</span>
                        <button
                          type="button"
                          onClick={() => handleDeleteTicketRecord(t.id)}
                          title="Talebi Kalıcı Olarak Sil"
                          className="p-1.5 rounded-md text-[#8B949E] hover:text-rose-400 hover:bg-[#15181E] transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Gönderen Üye Bilgisi */}
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#8B949E]">
                      <span>Gönderen:</span>
                      <Link
                        href={`/kullanici/${t.userUsername}`}
                        className="inline-flex items-center gap-1.5 font-mono font-semibold text-[#10B981] hover:underline"
                      >
                        <UserAvatar
                          name={t.userDisplayName || 'Üye'}
                          avatar={t.userAvatarColor || '#10B981'}
                          className="w-5 h-5 rounded-sm text-[10px]"
                        />
                        {t.userDisplayName} (@{t.userUsername})
                      </Link>
                      {t.userEmail && (
                        <span className="font-mono text-[#8B949E]">• {t.userEmail}</span>
                      )}
                    </div>

                    {/* Talep Başlığı ve Mesajı */}
                    <div className="rounded-md bg-[#15181E] border border-[#232730] p-3.5 space-y-1.5">
                      <h4 className="text-sm font-bold text-[#E6EDF3]">
                        {t.subject}
                      </h4>
                      <p className="text-xs sm:text-sm text-[#8B949E] whitespace-pre-wrap leading-relaxed">
                        {t.message}
                      </p>
                    </div>

                    {/* Yönetici Yanıtı ve Hızlı Durum Aksiyonları */}
                    <div className="space-y-2.5 pt-1">
                      <textarea
                        rows={2}
                        value={draftVal}
                        onChange={(e) =>
                          setReplyDrafts((prev) => ({
                            ...prev,
                            [t.id]: e.target.value,
                          }))
                        }
                        placeholder="Kullanıcıya iletilecek resmi yönetim yanıtınızı buraya yazın..."
                        className="w-full px-3 py-2 rounded-md text-xs sm:text-sm bg-[#15181E] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981]"
                      />

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateTicket(t.id, 'ANSWERED', draftVal)
                            }
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-semibold bg-[#10B981] hover:bg-[#059669] text-[#0D0F12] transition-colors cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Yanıtı Kaydet &amp; Bildir
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleUpdateTicket(
                                t.id,
                                'RESOLVED',
                                draftVal || t.adminReply
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-[#10B981]/15 border border-[#10B981]/35 text-[#10B981] hover:bg-[#10B981]/25 transition-colors cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Çözüldü İşaretle
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5 font-mono">
                          {t.status !== 'OPEN' && (
                            <button
                              type="button"
                              onClick={() => handleUpdateTicket(t.id, 'OPEN')}
                              className="px-2.5 py-1.5 rounded-md text-xs font-semibold bg-[#F59E0B]/15 border border-[#F59E0B]/35 text-[#F59E0B] hover:bg-[#F59E0B]/25 transition-colors cursor-pointer"
                            >
                              Tekrar Aç
                            </button>
                          )}
                          {t.status !== 'CLOSED' && (
                            <button
                              type="button"
                              onClick={() => handleUpdateTicket(t.id, 'CLOSED')}
                              className="px-2.5 py-1.5 rounded-md text-xs font-semibold bg-[#15181E] border border-[#232730] text-[#8B949E] hover:text-[#E6EDF3] transition-colors cursor-pointer"
                            >
                              Kapat
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* DENETİM KAYDI & SÜRELİ SUSTURMA (TIMEOUT) SEKMESİ */}
      {activeTab === 'logs' && (
        <div className="space-y-5">
          {/* Hızlı Süreli Susturma (Timeout) Formu */}
          <form
            onSubmit={handleMuteSubmit}
            className="rounded-md border border-[#232730] bg-[#15181E] p-4 sm:p-5 space-y-3.5"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-md bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[#F59E0B] flex items-center justify-center shrink-0">
                <VolumeX className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[#E6EDF3]">
                  Süreli Yazma Kısıtlaması (Timeout / Susturma)
                </h2>
                <p className="text-xs text-[#8B949E]">
                  Üyeyi kalıcı yasaklamak yerine belirli bir süre konu açma, yorum yazma ve anket oylamasından kısıtlayın.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input
                type="text"
                required
                value={muteUsername}
                onChange={(e) => setMuteUsername(e.target.value)}
                placeholder="@kullanici_adi"
                className="sm:col-span-3 px-3 py-2 rounded-md text-xs font-mono bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981]"
              />
              <select
                value={muteDurationHours}
                onChange={(e) => setMuteDurationHours(Number(e.target.value))}
                className="sm:col-span-3 px-3 py-2 rounded-md text-xs font-mono bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] focus:outline-none focus:border-[#10B981]"
              >
                <option value={1}>1 Saat Sustur</option>
                <option value={6}>6 Saat Sustur</option>
                <option value={24}>24 Saat (1 Gün)</option>
                <option value={72}>72 Saat (3 Gün)</option>
                <option value={168}>7 Gün (1 Hafta)</option>
                <option value={720}>30 Gün (1 Ay)</option>
              </select>
              <input
                type="text"
                value={muteReason}
                onChange={(e) => setMuteReason(e.target.value)}
                placeholder="Sebep (ör. spam, üslup uyarısı...)"
                className="sm:col-span-4 px-3 py-2 rounded-md text-xs bg-[#0D0F12] border border-[#232730] text-[#E6EDF3] placeholder-[#8B949E] focus:outline-none focus:border-[#10B981]"
              />
              <button
                type="submit"
                disabled={mutingSubmitting}
                className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-mono font-semibold bg-[#F59E0B] hover:bg-[#D97706] text-[#0D0F12] disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Clock className="w-3.5 h-3.5" />
                {mutingSubmitting ? '...' : 'Sustur'}
              </button>
            </div>
          </form>

          {/* Aktif Susturulmuş Üyeler */}
          <div className="rounded-md border border-[#232730] bg-[#15181E] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[#E6EDF3] flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#F59E0B]" />
                Aktif Susturulmuş Üyeler ({activeMutes.length})
              </h3>
            </div>

            {activeMutes.length === 0 ? (
              <p className="text-xs text-[#8B949E] py-3">
                Şu anda aktif yazma kısıtlaması bulunan üye yok.
              </p>
            ) : (
              <div className="space-y-2">
                {activeMutes.map((m) => (
                  <div
                    key={m.userId}
                    className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-md border border-[#232730] bg-[#0D0F12]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <UserAvatar
                        name={m.displayName}
                        avatar={m.avatarColor}
                        className="w-8 h-8 rounded-md text-xs border border-[#232730] shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <Link
                            href={`/kullanici/${m.username}`}
                            className="font-bold text-[#E6EDF3] hover:text-[#10B981]"
                          >
                            {m.displayName}
                          </Link>
                          <span className="font-mono text-[#8B949E]">
                            @{m.username}
                          </span>
                          <span className="px-1.5 py-0.5 rounded-xs font-mono text-[10px] font-semibold bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[#F59E0B]">
                            {m.remainingLabel} kaldı
                          </span>
                        </div>
                        <p className="text-[11px] text-[#8B949E] mt-0.5">
                          Uygulayan: @{m.mutedByUsername}
                          {m.reason ? ` • Sebep: ${m.reason}` : ''}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleUnmuteUser(m.userId, m.username)}
                      className="px-3 py-1.5 rounded-md text-xs font-mono font-semibold bg-[#10B981]/15 border border-[#10B981]/35 text-[#10B981] hover:bg-[#10B981]/25 transition-colors cursor-pointer"
                    >
                      Kısıtlamayı Kaldır
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Kronolojik Moderasyon Denetim Kayıtları */}
          <div className="rounded-md border border-[#232730] bg-[#15181E] p-4 sm:p-5 space-y-3">
            <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-[#E6EDF3] flex items-center gap-1.5">
              <ScrollText className="w-3.5 h-3.5 text-[#10B981]" />
              Moderasyon Denetim Kaydı (Son {modLogs.length} İşlem)
            </h3>

            {modLogs.length === 0 ? (
              <p className="text-xs text-[#8B949E] py-6 text-center">
                Henüz kaydedilmiş bir moderasyon işlemi bulunmuyor.
              </p>
            ) : (
              <div className="divide-y divide-[#232730] border border-[#232730] rounded-md bg-[#0D0F12]">
                {modLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 font-mono">
                        <span className="px-1.5 py-0.5 rounded-xs text-[10px] font-bold bg-[#15181E] border border-[#232730] text-[#10B981]">
                          {log.action}
                        </span>
                        <span className="text-[#E6EDF3] font-semibold">
                          @{log.actorUsername}
                        </span>
                        <span className="text-[#8B949E]">•</span>
                        <span className="text-[#8B949E] text-[11px]">
                          {log.targetType}
                        </span>
                      </div>
                      <p className="text-[#E6EDF3] break-words">
                        {log.targetSummary}
                      </p>
                      {log.reason && (
                        <p className="text-[11px] text-[#8B949E]">
                          Sebep: {log.reason}
                        </p>
                      )}
                    </div>
                    <span className="text-[11px] font-mono text-[#8B949E] shrink-0">
                      {formatRelativeTime(log.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

