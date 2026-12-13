import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bell,
  CheckCheck,
  CheckCircle2,
  ClipboardCheck,
  HelpCircle,
  Inbox,
  RefreshCw,
} from 'lucide-react';
import type { NotificationItem } from '../types/request';

interface NotificationCenterViewProps {
  notifications: NotificationItem[];
  onNotificationClick: (notif: NotificationItem) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
}

type TypeFilter = 'ALL' | NotificationItem['type'];

const TYPE_META: Record<
  NotificationItem['type'],
  { label: string; Icon: React.FC<{ className?: string }>; colorClass: string }
> = {
  new_request: { label: 'คำร้องใหม่', Icon: Inbox, colorClass: 'text-sky-600' },
  assigned: { label: 'มอบหมายงาน', Icon: ClipboardCheck, colorClass: 'text-indigo-600' },
  status_changed: { label: 'เปลี่ยนสถานะ', Icon: RefreshCw, colorClass: 'text-slate-700' },
  info_requested: { label: 'ขอข้อมูลเพิ่มเติม', Icon: HelpCircle, colorClass: 'text-amber-600' },
  completed: { label: 'ปิดงานสำเร็จ', Icon: CheckCircle2, colorClass: 'text-emerald-600' },
};

export const NotificationCenterView: React.FC<NotificationCenterViewProps> = ({
  notifications,
  onNotificationClick,
  onMarkAllRead,
}) => {
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('ALL');
  const [unreadOnly, setUnreadOnly] = useState(false);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications],
  );

  const filtered = useMemo(
    () =>
      notifications.filter((n) => {
        if (unreadOnly && n.read) return false;
        if (typeFilter !== 'ALL' && n.type !== typeFilter) return false;
        return true;
      }),
    [notifications, typeFilter, unreadOnly],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] sm:text-[28px] font-semibold tracking-tight text-slate-900 leading-tight">
            ศูนย์การแจ้งเตือน (Notifications)
          </h1>
          <p className="text-[14px] text-slate-600 mt-1">
            ติดตามอัปเดตสถานะคำร้อง การมอบหมายงาน และคำขอข้อมูลเพิ่มเติมทั้งหมดในที่เดียว
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setUnreadOnly((v) => !v)}
            className={`min-h-[40px] px-3.5 py-1.5 text-[13px] font-semibold rounded-xl border transition-colors whitespace-nowrap ${
              unreadOnly
                ? 'bg-indigo-50 border-indigo-200 text-indigo-700'
                : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
            }`}
          >
            ยังไม่อ่าน ({unreadCount})
          </button>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[13px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors whitespace-nowrap shadow-xs"
            >
              <CheckCheck className="w-4 h-4" />
              <span>ทำเครื่องหมายว่าอ่านทั้งหมด</span>
            </button>
          )}
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto p-1 bg-slate-100 border border-slate-200 rounded-xl">
        <button
          type="button"
          onClick={() => setTypeFilter('ALL')}
          className={`min-h-[36px] px-3.5 py-1.5 text-[13px] font-semibold rounded-lg whitespace-nowrap shrink-0 transition-all border ${
            typeFilter === 'ALL'
              ? 'bg-white text-indigo-700 border-indigo-200 shadow-xs'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          ทั้งหมด ({notifications.length})
        </button>
        {(Object.keys(TYPE_META) as NotificationItem['type'][]).map((typeKey) => {
          const count = notifications.filter((n) => n.type === typeKey).length;
          return (
            <button
              key={typeKey}
              type="button"
              onClick={() => setTypeFilter(typeKey)}
              className={`min-h-[36px] px-3.5 py-1.5 text-[13px] font-semibold rounded-lg whitespace-nowrap shrink-0 transition-all border ${
                typeFilter === typeKey
                  ? 'bg-white text-indigo-700 border-indigo-200 shadow-xs'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              {TYPE_META[typeKey].label} ({count})
            </button>
          );
        })}
      </div>

      {/* Notifications List */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden divide-y divide-slate-200">
        {filtered.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Bell className="w-7 h-7 text-slate-400 mx-auto" />
            <p className="text-[15px] font-semibold text-slate-900">ไม่มีการแจ้งเตือนในหมวดหมู่นี้</p>
            <p className="text-[13px] text-slate-500">
              เมื่อมีการสร้าง มอบหมาย หรืออัปเดตสถานะคำร้อง ระบบจะแสดงแจ้งเตือนที่นี่
            </p>
          </div>
        ) : (
          filtered.map((notif) => {
            const meta = TYPE_META[notif.type] ?? TYPE_META.status_changed;
            const Icon = meta.Icon;
            return (
              <button
                key={notif.id}
                type="button"
                onClick={() => onNotificationClick(notif)}
                className={`w-full text-left p-4 sm:p-5 flex items-start justify-between gap-4 transition-colors ${
                  notif.read
                    ? 'bg-white hover:bg-slate-50'
                    : 'bg-indigo-50/55 hover:bg-indigo-50/90'
                }`}
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                      notif.read ? 'bg-slate-50 border border-slate-200' : 'bg-white border border-indigo-200'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${meta.colorClass}`} />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-[13px]">
                      {!notif.read && (
                        <>
                          <span className="text-xs font-semibold text-indigo-700 shrink-0">
                            ยังไม่อ่าน
                          </span>
                          <span className="text-slate-400" aria-hidden="true">·</span>
                        </>
                      )}
                      <span className="font-semibold text-slate-900">{notif.title}</span>
                      <span className="text-slate-400" aria-hidden="true">·</span>
                      <span className="text-xs font-medium text-slate-600">{meta.label}</span>
                    </div>
                    <p className="text-[13px] text-slate-600 leading-relaxed">{notif.message}</p>
                    <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-mono tabular-nums text-slate-500">
                      <span>
                        {new Date(notif.createdAt).toLocaleString('th-TH', {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })}
                      </span>
                      {notif.requestId && (
                        <span className="text-indigo-700 font-semibold">
                          รหัสคำร้อง: {notif.requestId}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-indigo-700 whitespace-nowrap shrink-0 mt-1">
                  <span className="hidden sm:inline">เปิดดู</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};
