import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  FileText,
  Inbox,
  KeyRound,
  LogOut,
  Menu,
  Plus,
  Settings,
  Shield,
  ShieldCheck,
  X,
} from 'lucide-react';
import { api, setOnUnauthorizedHandler } from './api/client';
import { AdminAnalyticsView } from './components/AdminAnalyticsView';
import { AdminGovernanceView } from './components/AdminGovernanceView';
import { AuditLogView } from './components/AuditLogView';
import { AuthGate } from './components/AuthGate';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { PdpaPrivacyCenter } from './components/PdpaPrivacyCenter';
import { PortfolioAboutView } from './components/PortfolioAboutView';
import { RequestDetailDrawer } from './components/RequestDetailDrawer';
import { RequestFormModal } from './components/RequestFormModal';
import { RequestTable, type RequestTableQuery } from './components/RequestTable';
import { SopKnowledgeView } from './components/SopKnowledgeView';
import type { OperationalInsights } from './lib/aiEngine';
import type {
  AuditLogEntry,
  AuthUser,
  CategoryDefinition,
  DepartmentDefinition,
  EmployeeRequest,
  NotificationItem,
  RuntimeStatus,
  SOPItem,
} from './types/request';

type ActiveTab = 'requests' | 'sops' | 'analytics' | 'governance' | 'audit' | 'pdpa' | 'about';

const DEFAULT_TABLE_QUERY: RequestTableQuery = {
  page: 1,
  pageSize: 10,
  search: '',
  status: 'ALL',
  category: 'ALL',
  priority: 'ALL',
  department: 'ALL',
  sort: 'newest',
};

export default function App() {
  const [booting, setBooting] = useState(true);
  const [workspaceInitialized, setWorkspaceInitialized] = useState(false);
  const [availableDepartments, setAvailableDepartments] = useState<string[]>([]);
  const [runtimeStatus, setRuntimeStatus] = useState<RuntimeStatus>({
    dbMode: 'memory',
    aiMode: 'demo',
  });
  const [user, setUser] = useState<AuthUser | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('requests');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showChangePasswordModal, setShowChangePasswordModal] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<EmployeeRequest | null>(null);
  const [showNotifications, setShowNotifications] = useState(false);

  // Server-side paginated request state
  const [requestQuery, setRequestQuery] = useState<RequestTableQuery>(DEFAULT_TABLE_QUERY);
  const [requests, setRequests] = useState<EmployeeRequest[]>([]);
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [paginationMeta, setPaginationMeta] = useState({
    total: 0,
    page: 1,
    pageSize: 10,
    totalPages: 1,
    statusCounts: {} as Record<string, number>,
  });

  // Full requests snapshot for Admin analytics
  const [analyticsRequests, setAnalyticsRequests] = useState<EmployeeRequest[]>([]);
  const [categories, setCategories] = useState<CategoryDefinition[]>([]);
  const [departments, setDepartments] = useState<DepartmentDefinition[]>([]);
  const [allDepartments, setAllDepartments] = useState<DepartmentDefinition[]>([]);
  const [staffDirectory, setStaffDirectory] = useState<
    Array<{ id: string; displayName: string; department: string }>
  >([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [sops, setSops] = useState<SOPItem[]>([]);
  const [insights, setInsights] = useState<OperationalInsights | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [adminUsers, setAdminUsers] = useState<AuthUser[]>([]);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);

  const handleSessionExpired = useCallback(() => {
    setUser(null);
    setSelectedRequest(null);
    setBannerNotice('เซสชันหมดอายุหรือถูกยกเลิก กรุณาเข้าสู่ระบบใหม่อีกครั้ง');
  }, []);

  useEffect(() => {
    setOnUnauthorizedHandler(handleSessionExpired);
  }, [handleSessionExpired]);

  const fetchPagedRequests = useCallback(async (query: RequestTableQuery) => {
    setRequestsLoading(true);
    try {
      const res = await api.getRequests({
        page: query.page,
        pageSize: query.pageSize,
        search: query.search || undefined,
        status: query.status,
        category: query.category,
        priority: query.priority,
        department: query.department,
        sort: query.sort,
      });
      setRequests(res.requests);
      setPaginationMeta({
        total: res.total,
        page: res.page,
        pageSize: res.pageSize,
        totalPages: res.totalPages,
        statusCounts: res.statusCounts ?? {},
      });
    } finally {
      setRequestsLoading(false);
    }
  }, []);

  const loadWorkspaceData = useCallback(
    async (activeUser: AuthUser, queryOverride?: RequestTableQuery) => {
      const targetQuery = queryOverride ?? requestQuery;
      const [reqRes, metaRes, notifRes, sopRes] = await Promise.all([
        api.getRequests({
          page: targetQuery.page,
          pageSize: targetQuery.pageSize,
          search: targetQuery.search || undefined,
          status: targetQuery.status,
          category: targetQuery.category,
          priority: targetQuery.priority,
          department: targetQuery.department,
          sort: targetQuery.sort,
        }),
        api.getMetadata(),
        api.getNotifications(),
        api.getSops(),
      ]);

      setRequests(reqRes.requests);
      setPaginationMeta({
        total: reqRes.total,
        page: reqRes.page,
        pageSize: reqRes.pageSize,
        totalPages: reqRes.totalPages,
        statusCounts: reqRes.statusCounts ?? {},
      });
      setCategories(metaRes.categories);
      setDepartments(metaRes.departments);
      setAllDepartments(metaRes.allDepartments ?? metaRes.departments);
      setStaffDirectory(metaRes.staffDirectory ?? []);
      setNotifications(notifRes.notifications);
      setSops(sopRes.sops);

      if (activeUser.role === 'ADMIN') {
        const [fullReqRes, analyticsRes, auditRes, usersRes] = await Promise.all([
          api.getRequests(),
          api.getAdminAnalytics(),
          api.getAuditLogs(),
          api.getAdminUsers(),
        ]);
        setAnalyticsRequests(fullReqRes.requests);
        setInsights(analyticsRes.insights);
        setAuditLogs(auditRes.auditLogs);
        setAdminUsers(usersRes.users);
      } else {
        setAnalyticsRequests([]);
        setInsights(null);
        setAuditLogs([]);
        setAdminUsers([]);
      }
    },
    [requestQuery],
  );

  useEffect(() => {
    let active = true;
    api
      .getAuthStatus()
      .then(async (status) => {
        if (!active) return;
        setWorkspaceInitialized(status.workspaceInitialized);
        setAvailableDepartments(status.departments);
        if (status.runtimeStatus) {
          setRuntimeStatus(status.runtimeStatus);
        }
        if (status.authenticated && status.user) {
          setUser(status.user);
          await loadWorkspaceData(status.user, DEFAULT_TABLE_QUERY);
        }
      })
      .finally(() => {
        if (active) setBooting(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleQueryChange = (patch: Partial<RequestTableQuery>) => {
    const next = { ...requestQuery, ...patch };
    setRequestQuery(next);
    void fetchPagedRequests(next);
  };

  const handleAuthenticated = async (signedInUser: AuthUser) => {
    setWorkspaceInitialized(true);
    setUser(signedInUser);
    setBannerNotice(null);
    setActiveTab('requests');
    setRequestQuery(DEFAULT_TABLE_QUERY);
    await loadWorkspaceData(signedInUser, DEFAULT_TABLE_QUERY);
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } finally {
      setUser(null);
      setSelectedRequest(null);
      setRequests([]);
      setShowNotifications(false);
    }
  };

  const handleRefreshAuditLogs = async (filters?: { result?: string; resourceType?: string }) => {
    const res = await api.getAuditLogs(filters);
    setAuditLogs(res.auditLogs);
  };

  const handleRequestUpdated = async (updated: EmployeeRequest) => {
    setRequests((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    setSelectedRequest(updated);
    if (user) {
      await loadWorkspaceData(user);
    }
  };

  const handleRequestCreated = async (created: EmployeeRequest, warning?: string) => {
    setShowCreateModal(false);
    setSelectedRequest(created);
    if (warning) {
      setBannerNotice(warning);
    }
    const nextQuery = { ...requestQuery, page: 1 };
    setRequestQuery(nextQuery);
    if (user) {
      await loadWorkspaceData(user, nextQuery);
    }
  };

  const handleRequestDeleted = async (deletedId: string) => {
    setRequests((prev) => prev.filter((r) => r.id !== deletedId));
    setSelectedRequest(null);
    setBannerNotice(`ลบคำขอ ${deletedId} เรียบร้อยแล้ว`);
    if (user) {
      await loadWorkspaceData(user);
    }
  };

  const handleMarkNotifRead = async (id: string) => {
    await api.markNotificationRead(id);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  };

  if (booting) {
    return (
      <div className="min-h-screen bg-[#F8F9F4] flex items-center justify-center text-sm text-[#503B3B]">
        กำลังตรวจสอบสถานะความปลอดภัยและเซสชัน...
      </div>
    );
  }

  if (!user) {
    return (
      <div>
        {bannerNotice && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 text-center text-xs text-amber-900">
            {bannerNotice}
          </div>
        )}
        <AuthGate
          workspaceInitialized={workspaceInitialized}
          departments={availableDepartments}
          onAuthenticated={handleAuthenticated}
        />
      </div>
    );
  }

  const unreadCount = notifications.filter((n) => !n.read).length;

  const navItems: Array<{ id: ActiveTab; label: string; Icon: React.FC<{ className?: string }> }> = [
    {
      id: 'requests',
      label:
        user.role === 'EMPLOYEE'
          ? 'คำขอของฉัน'
          : user.role === 'STAFF'
            ? 'งานที่ได้รับมอบหมาย'
            : 'จัดการคำขอทั้งหมด',
      Icon: Inbox,
    },
    ...(user.role === 'ADMIN'
      ? [
          { id: 'analytics' as ActiveTab, label: 'สถิติและวิเคราะห์', Icon: BarChart3 },
          { id: 'governance' as ActiveTab, label: 'แผนก หมวดหมู่ และ SOP', Icon: Settings },
          { id: 'audit' as ActiveTab, label: 'Audit Logs', Icon: FileText },
        ]
      : []),
    { id: 'sops', label: 'คู่มือ SOP และความรู้', Icon: BookOpen },
    { id: 'pdpa', label: 'ความเป็นส่วนตัว (PDPA)', Icon: Shield },
    { id: 'about', label: 'เกี่ยวกับโครงการ', Icon: Briefcase },
  ];

  const activeNavLabel = navItems.find((n) => n.id === activeTab)?.label ?? 'คำขอ';

  const statusCounts = paginationMeta.statusCounts;
  const totalVisibleCount = statusCounts.ALL ?? paginationMeta.total;
  const completedCount = statusCounts['เสร็จสิ้น'] ?? 0;
  const cancelledCount = statusCounts['ยกเลิก'] ?? 0;
  const openRequestsCount = Math.max(0, totalVisibleCount - completedCount - cancelledCount);
  const deptFilterOptions = departments.map((d) => d.name);

  return (
    <div className="min-h-screen bg-[#F8F9F4] text-[#2A2222] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:sticky lg:top-0 lg:h-screen w-64 shrink-0 bg-white border-r border-[#E5E6DE]">
        <div className="h-16 px-5 border-b border-[#E5E6DE] flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-[#4B7A00] shrink-0" />
          <span className="text-sm font-bold tracking-tight text-[#2A2222] whitespace-nowrap">
            RequestFlow Secure
          </span>
        </div>

        <nav aria-label="เมนูหลัก" className="flex-1 p-3 space-y-1">
          {navItems.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold rounded-lg transition-colors text-left ${
                  active
                    ? 'bg-[#75B900]/12 text-[#2A2222] border border-[#75B900]/40'
                    : 'text-[#503B3B] hover:bg-[#F8F9F4] hover:text-[#2A2222]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#E5E6DE] space-y-2 text-xs">
          <div className="font-semibold text-[#2A2222] truncate">{user.displayName}</div>
          <div className="text-[11px] text-[#503B3B] font-mono">
            {user.role} · {user.department}
          </div>
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowChangePasswordModal(true)}
              className="inline-flex items-center justify-center gap-1 px-2.5 py-2 text-[11px] font-semibold text-[#2A2222] bg-[#F8F9F4] hover:bg-[#E5E6DE]/50 border border-[#E5E6DE] rounded-lg whitespace-nowrap"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>รหัสผ่าน</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center justify-center gap-1 px-2.5 py-2 text-[11px] font-semibold text-[#2A2222] bg-[#F8F9F4] hover:bg-[#E5E6DE]/50 border border-[#E5E6DE] rounded-lg whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>ออกจากระบบ</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden bg-black/40 flex">
          <aside className="w-72 bg-white h-full border-r border-[#E5E6DE] flex flex-col">
            <div className="h-14 px-4 border-b border-[#E5E6DE] flex items-center justify-between">
              <span className="text-sm font-bold text-[#2A2222]">RequestFlow Secure</span>
              <button
                type="button"
                aria-label="ปิดเมนู"
                onClick={() => setMobileNavOpen(false)}
                className="p-1.5 text-[#503B3B]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setActiveTab(id);
                    setMobileNavOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold rounded-lg text-left ${
                    activeTab === id
                      ? 'bg-[#75B900]/12 text-[#2A2222] border border-[#75B900]/40'
                      : 'text-[#503B3B]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </button>
              ))}
            </nav>
            <div className="p-4 border-t border-[#E5E6DE] space-y-2">
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  setShowChangePasswordModal(true);
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold border border-[#E5E6DE] rounded-lg"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>เปลี่ยนรหัสผ่าน</span>
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold border border-[#E5E6DE] rounded-lg"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>ออกจากระบบ</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-16 bg-white border-b border-[#E5E6DE] px-4 md:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="เปิดเมนูนำทาง"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#503B3B] hover:text-[#2A2222]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs text-[#503B3B] flex items-center gap-2 truncate">
              <span className="font-mono font-semibold text-[#4B7A00]">{user.role}</span>
              <span aria-hidden="true">/</span>
              <span className="font-semibold text-[#2A2222] truncate">{activeNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 relative">
            <div className="hidden md:flex items-center gap-2 text-[11px] font-mono text-[#503B3B] border border-[#E5E6DE] bg-[#F8F9F4] px-2.5 py-1.5 rounded-lg whitespace-nowrap">
              <span>{runtimeStatus.dbMode === 'mongodb' ? 'DB: MongoDB' : 'DB: Memory Demo'}</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#4B7A00] font-semibold">
                {runtimeStatus.aiMode === 'live' ? 'AI: Live Gemini' : 'AI: Demo AI'}
              </span>
            </div>

            <button
              type="button"
              aria-label="ดูการแจ้งเตือน"
              onClick={() => setShowNotifications((v) => !v)}
              className="relative inline-flex items-center gap-1.5 h-9 px-2.5 text-[#503B3B] hover:text-[#2A2222] border border-[#E5E6DE] rounded-lg bg-[#F8F9F4] whitespace-nowrap shrink-0"
            >
              <Bell className="w-4 h-4 shrink-0" />
              {unreadCount > 0 && (
                <span className="font-mono tabular-nums text-[11px] font-bold text-[#4B7A00]">
                  {unreadCount}
                </span>
              )}
            </button>

            {(user.role === 'EMPLOYEE' || user.role === 'ADMIN') && (
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#4B7A00] hover:bg-[#3D6400] rounded-lg whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>สร้างคำขอใหม่</span>
              </button>
            )}

            {showNotifications && (
              <div className="absolute right-0 top-12 z-40 w-80 bg-white border border-[#E5E6DE] rounded-xl p-4 space-y-3 shadow-sm">
                <div className="flex items-center justify-between border-b border-[#E5E6DE] pb-2">
                  <span className="text-xs font-semibold text-[#2A2222]">การแจ้งเตือนของคุณ</span>
                  <button
                    type="button"
                    aria-label="ปิดการแจ้งเตือน"
                    onClick={() => setShowNotifications(false)}
                    className="text-[#503B3B] hover:text-[#2A2222]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {notifications.length === 0 ? (
                  <p className="text-xs text-[#503B3B]">ไม่มีการแจ้งเตือนใหม่</p>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {notifications.slice(0, 8).map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => handleMarkNotifRead(n.id)}
                        className={`w-full text-left p-2.5 rounded-lg border text-xs transition-colors ${
                          n.read
                            ? 'bg-white border-[#E5E6DE] text-[#503B3B]'
                            : 'bg-[#75B900]/10 border-[#75B900]/40 text-[#2A2222]'
                        }`}
                      >
                        <div className="font-semibold">{n.title}</div>
                        <div className="text-[11px] mt-0.5">{n.message}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 md:p-6 max-w-7xl w-full mx-auto space-y-6">
          {bannerNotice && (
            <div className="bg-amber-50 border border-amber-200 text-amber-900 text-xs px-4 py-3 rounded-lg flex items-center justify-between gap-3">
              <span>{bannerNotice}</span>
              <button
                type="button"
                onClick={() => setBannerNotice(null)}
                className="font-semibold underline shrink-0"
              >
                ปิด
              </button>
            </div>
          )}

          {activeTab === 'requests' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <h1 className="text-xl font-bold text-[#2A2222]">
                    {user.role === 'EMPLOYEE'
                      ? 'รายการคำขอของฉัน'
                      : user.role === 'STAFF'
                        ? 'คิวงานที่ได้รับมอบหมาย'
                        : 'ศูนย์บริหารจัดการคำขอพนักงาน'}
                  </h1>
                  <p className="text-xs text-[#503B3B] mt-1">
                    {user.role === 'EMPLOYEE'
                      ? 'แสดงเฉพาะคำขอที่คุณเป็นผู้ยื่นเรื่อง (ป้องกันการเข้าถึงข้อมูลพนักงานอื่น)'
                      : user.role === 'STAFF'
                        ? 'แสดงเฉพาะคำขอที่ผู้ดูแลมอบหมายให้คุณรับผิดชอบดำเนินการ'
                        : 'ตรวจสอบคำแนะนำ AI มอบหมายงานให้เจ้าหน้าที่ และติดตามสถานะทั้งองค์กร'}
                  </p>
                </div>

                <div className="flex items-center gap-6 text-xs">
                  <div>
                    <span className="text-[#503B3B]">กำลังดำเนินการ: </span>
                    <span className="font-mono tabular-nums font-bold text-[#2A2222]">
                      {openRequestsCount}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#503B3B]">เสร็จสิ้นแล้ว: </span>
                    <span className="font-mono tabular-nums font-bold text-[#4B7A00]">
                      {completedCount}
                    </span>
                  </div>
                </div>
              </div>

              <RequestTable
                requests={requests}
                total={paginationMeta.total}
                page={paginationMeta.page}
                pageSize={paginationMeta.pageSize}
                totalPages={paginationMeta.totalPages}
                statusCounts={paginationMeta.statusCounts}
                departments={deptFilterOptions}
                query={requestQuery}
                loading={requestsLoading}
                userRole={user.role}
                selectedId={selectedRequest?.id}
                onQueryChange={handleQueryChange}
                onSelect={(req) => setSelectedRequest(req)}
              />
            </div>
          )}

          {activeTab === 'analytics' && user.role === 'ADMIN' && (
            <AdminAnalyticsView insights={insights} requests={analyticsRequests} />
          )}

          {activeTab === 'governance' && user.role === 'ADMIN' && (
            <AdminGovernanceView
              categories={categories}
              departments={allDepartments}
              users={adminUsers}
              sops={sops}
              onRefresh={() => loadWorkspaceData(user)}
            />
          )}

          {activeTab === 'audit' && user.role === 'ADMIN' && (
            <AuditLogView logs={auditLogs} onRefresh={handleRefreshAuditLogs} />
          )}

          {activeTab === 'sops' && (
            <SopKnowledgeView
              sops={sops}
              userRole={user.role}
              onRefresh={() => loadWorkspaceData(user)}
            />
          )}

          {activeTab === 'pdpa' && <PdpaPrivacyCenter currentUser={user} />}

          {activeTab === 'about' && (
            <PortfolioAboutView
              currentUserRole={user.role}
              onNavigateTab={(tab) => setActiveTab(tab)}
            />
          )}
        </main>
      </div>

      {showCreateModal && (
        <RequestFormModal
          categories={categories}
          onClose={() => setShowCreateModal(false)}
          onCreated={handleRequestCreated}
        />
      )}

      {showChangePasswordModal && (
        <ChangePasswordModal
          onClose={() => setShowChangePasswordModal(false)}
          onChanged={() => {
            setShowChangePasswordModal(false);
            setBannerNotice('เปลี่ยนรหัสผ่านเรียบร้อยแล้ว และยกเลิกเซสชันอื่นทั้งหมดเพื่อความปลอดภัย');
          }}
        />
      )}

      {selectedRequest && (
        <RequestDetailDrawer
          request={selectedRequest}
          currentUser={user}
          departments={departments}
          staffDirectory={staffDirectory}
          onClose={() => setSelectedRequest(null)}
          onUpdated={handleRequestUpdated}
          onDeleted={handleRequestDeleted}
        />
      )}
    </div>
  );
}
