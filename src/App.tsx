import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  Bell,
  BookOpen,
  ChevronRight,
  FilePlus2,
  Inbox,
  KeyRound,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  Sparkles,
  Workflow,
  X,
} from 'lucide-react';
import { api, setOnUnauthorizedHandler } from './api/client';
import { AdminAnalyticsView } from './components/AdminAnalyticsView';
import { AdminGovernanceView } from './components/AdminGovernanceView';
import { AuditLogView } from './components/AuditLogView';
import { AuthGate } from './components/AuthGate';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { CreateRequestView } from './components/CreateRequestView';
import { DashboardView } from './components/DashboardView';
import { NotificationCenterView } from './components/NotificationCenterView';
import { PdpaPrivacyCenter } from './components/PdpaPrivacyCenter';
import { PortfolioAboutView } from './components/PortfolioAboutView';
import { RequestDetailDrawer } from './components/RequestDetailDrawer';
import { RequestFormModal } from './components/RequestFormModal';
import { RequestTable, type RequestTableQuery } from './components/RequestTable';
import { SopKnowledgeView } from './components/SopKnowledgeView';
import type { OperationalInsights } from './lib/aiEngine';
import { readStorageJson, writeStorageJson } from './lib/storage';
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

type ActiveTab =
  | 'dashboard'
  | 'requests'
  | 'create'
  | 'analytics'
  | 'workflow'
  | 'sops'
  | 'notifications'
  | 'settings';

type SettingsSubTab = 'account' | 'pdpa' | 'governance' | 'audit';

interface PersistedUiState {
  activeTab: string;
  settingsSubTab?: SettingsSubTab;
  requestQuery: RequestTableQuery;
  selectedRequestId: string | null;
  auditFilters: { result?: string; resourceType?: string };
}

interface ToastMessage {
  id: number;
  tone: 'success' | 'warning' | 'info';
  text: string;
}

const DEFAULT_TABLE_QUERY: RequestTableQuery = {
  page: 1,
  pageSize: 10,
  search: '',
  status: 'ALL',
  category: 'ALL',
  priority: 'ALL',
  department: 'ALL',
  dateFrom: '',
  dateTo: '',
  sort: 'newest',
};

function getUiStorageKey(userId: string): string {
  return `rf_ui_state_${userId}`;
}

function getAllowedTabsForRole(role: AuthUser['role']): ActiveTab[] {
  if (role === 'ADMIN') {
    return [
      'dashboard',
      'requests',
      'create',
      'analytics',
      'workflow',
      'sops',
      'notifications',
      'settings',
    ];
  }
  if (role === 'EMPLOYEE') {
    return ['dashboard', 'requests', 'create', 'workflow', 'sops', 'notifications', 'settings'];
  }
  return ['dashboard', 'requests', 'workflow', 'sops', 'notifications', 'settings'];
}

function normalizePersistedTab(
  rawTab: string | undefined,
  role: AuthUser['role'],
): { tab: ActiveTab; subTab?: SettingsSubTab } {
  if (rawTab === 'about') return { tab: 'workflow' };
  if (rawTab === 'pdpa') return { tab: 'settings', subTab: 'pdpa' };
  if (rawTab === 'governance') {
    return role === 'ADMIN' ? { tab: 'settings', subTab: 'governance' } : { tab: 'dashboard' };
  }
  if (rawTab === 'audit') {
    return role === 'ADMIN' ? { tab: 'settings', subTab: 'audit' } : { tab: 'dashboard' };
  }
  const allowed = getAllowedTabsForRole(role);
  if (rawTab && allowed.includes(rawTab as ActiveTab)) {
    return { tab: rawTab as ActiveTab };
  }
  return { tab: 'dashboard' };
}

function getUserInitials(displayName: string): string {
  const parts = displayName.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toUpperCase();
  }
  return displayName.trim().slice(0, 2).toUpperCase() || 'RF';
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);
  const [workspaceInitialized, setWorkspaceInitialized] = useState(false);
  const [availableDepartments, setAvailableDepartments] = useState<string[]>([]);
  const [runtimeStatus, setRuntimeStatus] = useState<RuntimeStatus>({
    dbMode: 'memory',
    aiMode: 'demo',
  });
  const [user, setUser] = useState<AuthUser | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [settingsSubTab, setSettingsSubTab] = useState<SettingsSubTab>('account');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() =>
    readStorageJson<boolean>('rf_sidebar_collapsed', false),
  );
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showChangePasswordModal, setShowChangePasswordModal] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<EmployeeRequest | null>(null);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [globalSearchText, setGlobalSearchText] = useState('');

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

  // Full role-visible requests snapshot for Dashboard & Admin analytics
  const [dashboardRequests, setDashboardRequests] = useState<EmployeeRequest[]>([]);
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
  const [auditFilters, setAuditFilters] = useState<{ result?: string; resourceType?: string }>({});
  const [adminUsers, setAdminUsers] = useState<AuthUser[]>([]);
  const [authBannerNotice, setAuthBannerNotice] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const latestFetchIdRef = useRef(0);
  const headerActionsRef = useRef<HTMLDivElement | null>(null);
  const requestQueryRef = useRef<RequestTableQuery>(requestQuery);
  requestQueryRef.current = requestQuery;
  const auditFiltersRef = useRef(auditFilters);
  auditFiltersRef.current = auditFilters;
  const selectedRequestRef = useRef<EmployeeRequest | null>(selectedRequest);
  selectedRequestRef.current = selectedRequest;

  const pushToast = useCallback((text: string, tone: ToastMessage['tone'] = 'success') => {
    setToast({ id: Date.now(), tone, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    writeStorageJson<boolean>('rf_sidebar_collapsed', sidebarCollapsed);
  }, [sidebarCollapsed]);

  useEffect(() => {
    if (!showNotifications && !showUserMenu && !mobileNavOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        (showNotifications || showUserMenu) &&
        headerActionsRef.current &&
        !headerActionsRef.current.contains(event.target as Node)
      ) {
        setShowNotifications(false);
        setShowUserMenu(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowNotifications(false);
        setShowUserMenu(false);
        setMobileNavOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showNotifications, showUserMenu, mobileNavOpen]);

  useEffect(() => {
    const handleGlobalShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        const searchEl = document.getElementById('global-req-search') as HTMLInputElement | null;
        searchEl?.focus();
        searchEl?.select();
      }
    };
    window.addEventListener('keydown', handleGlobalShortcut);
    return () => window.removeEventListener('keydown', handleGlobalShortcut);
  }, []);

  const handleSessionExpired = useCallback(() => {
    setUser(null);
    setSelectedRequest(null);
    setAuthBannerNotice('เซสชันหมดอายุหรือถูกยกเลิก กรุณาเข้าสู่ระบบใหม่อีกครั้ง');
  }, []);

  useEffect(() => {
    setOnUnauthorizedHandler(handleSessionExpired);
  }, [handleSessionExpired]);

  const fetchPagedRequests = useCallback(async (query: RequestTableQuery) => {
    const fetchId = ++latestFetchIdRef.current;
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
        dateFrom: query.dateFrom || undefined,
        dateTo: query.dateTo || undefined,
        sort: query.sort,
      });
      if (fetchId !== latestFetchIdRef.current) return;
      setRequests(res.requests);
      setPaginationMeta({
        total: res.total,
        page: res.page,
        pageSize: res.pageSize,
        totalPages: res.totalPages,
        statusCounts: res.statusCounts ?? {},
      });
      if (res.page !== query.page) {
        setRequestQuery((prev) => ({ ...prev, page: res.page }));
      }
    } finally {
      if (fetchId === latestFetchIdRef.current) {
        setRequestsLoading(false);
      }
    }
  }, []);

  const loadWorkspaceData = useCallback(
    async (
      activeUser: AuthUser,
      queryOverride?: RequestTableQuery,
      auditFiltersOverride?: { result?: string; resourceType?: string },
    ) => {
      const targetQuery = queryOverride ?? requestQueryRef.current;
      const targetAuditFilters = auditFiltersOverride ?? auditFiltersRef.current;
      const [reqRes, fullReqRes, metaRes, notifRes, sopRes, healthRes] = await Promise.all([
        api.getRequests({
          page: targetQuery.page,
          pageSize: targetQuery.pageSize,
          search: targetQuery.search || undefined,
          status: targetQuery.status,
          category: targetQuery.category,
          priority: targetQuery.priority,
          department: targetQuery.department,
          dateFrom: targetQuery.dateFrom || undefined,
          dateTo: targetQuery.dateTo || undefined,
          sort: targetQuery.sort,
        }),
        api.getRequests(),
        api.getMetadata(),
        api.getNotifications(),
        api.getSops(),
        api.getHealth(),
      ]);

      setRuntimeStatus({ dbMode: healthRes.dbMode, aiMode: healthRes.aiMode });
      setRequests(reqRes.requests);
      setDashboardRequests(fullReqRes.requests);
      setPaginationMeta({
        total: reqRes.total,
        page: reqRes.page,
        pageSize: reqRes.pageSize,
        totalPages: reqRes.totalPages,
        statusCounts: reqRes.statusCounts ?? {},
      });
      if (reqRes.page !== targetQuery.page) {
        setRequestQuery((prev) => ({ ...prev, page: reqRes.page }));
      }
      setCategories(metaRes.categories);
      setDepartments(metaRes.departments);
      setAllDepartments(metaRes.allDepartments ?? metaRes.departments);
      setStaffDirectory(metaRes.staffDirectory ?? []);
      setNotifications(notifRes.notifications);
      setSops(sopRes.sops);

      const fullList: EmployeeRequest[] = fullReqRes.requests;
      if (activeUser.role === 'ADMIN') {
        const [analyticsRes, auditRes, usersRes] = await Promise.all([
          api.getAdminAnalytics(),
          api.getAuditLogs(targetAuditFilters),
          api.getAdminUsers(),
        ]);
        setInsights(analyticsRes.insights);
        setAuditLogs(auditRes.auditLogs);
        setAdminUsers(usersRes.users);
      } else {
        setInsights(null);
        setAuditLogs([]);
        setAdminUsers([]);
      }

      const activeSelected = selectedRequestRef.current;
      if (activeSelected) {
        const refreshed =
          reqRes.requests.find((r) => r.id === activeSelected.id) ??
          fullList.find((r) => r.id === activeSelected.id);
        if (
          refreshed &&
          (refreshed.updatedAt !== activeSelected.updatedAt ||
            refreshed.comments.length !== activeSelected.comments.length)
        ) {
          setSelectedRequest(refreshed);
        }
      }

      return { visibleRequests: reqRes.requests, allRequests: fullList };
    },
    [],
  );

  const restoreUiAndLoadWorkspace = useCallback(
    async (activeUser: AuthUser) => {
      const saved = readStorageJson<PersistedUiState>(getUiStorageKey(activeUser.id), {
        activeTab: 'dashboard',
        settingsSubTab: 'account',
        requestQuery: DEFAULT_TABLE_QUERY,
        selectedRequestId: null,
        auditFilters: {},
      });

      const { tab: restoredTab, subTab: mappedSubTab } = normalizePersistedTab(
        saved.activeTab,
        activeUser.role,
      );
      const validSubTabs: SettingsSubTab[] =
        activeUser.role === 'ADMIN'
          ? ['account', 'pdpa', 'governance', 'audit']
          : ['account', 'pdpa'];
      const candidateSubTab = mappedSubTab ?? saved.settingsSubTab ?? 'account';
      const restoredSubTab = validSubTabs.includes(candidateSubTab) ? candidateSubTab : 'account';

      const restoredQuery: RequestTableQuery = {
        ...DEFAULT_TABLE_QUERY,
        ...(saved.requestQuery ?? {}),
      };
      const restoredAuditFilters = saved.auditFilters ?? {};

      setActiveTab(restoredTab);
      setSettingsSubTab(restoredSubTab);
      setRequestQuery(restoredQuery);
      setGlobalSearchText(restoredQuery.search ?? '');
      setAuditFilters(restoredAuditFilters);

      const loaded = await loadWorkspaceData(activeUser, restoredQuery, restoredAuditFilters);

      if (saved.selectedRequestId) {
        const matched =
          loaded.visibleRequests.find((r) => r.id === saved.selectedRequestId) ??
          loaded.allRequests.find((r) => r.id === saved.selectedRequestId);
        if (matched) {
          setSelectedRequest(matched);
        } else {
          try {
            const res = await api.getRequest(saved.selectedRequestId);
            setSelectedRequest(res.request);
          } catch {
            // Ignore if ticket was deleted or inaccessible
          }
        }
      }
    },
    [loadWorkspaceData],
  );

  const initializeSession = useCallback(
    async (isCancelled?: () => boolean) => {
      setBootError(null);
      try {
        const status = await api.getAuthStatus();
        if (isCancelled?.()) return;
        setWorkspaceInitialized(status.workspaceInitialized);
        setAvailableDepartments(status.departments);
        if (status.runtimeStatus) {
          setRuntimeStatus(status.runtimeStatus);
        }
        if (status.authenticated && status.user) {
          setUser(status.user);
          await restoreUiAndLoadWorkspace(status.user);
        }
      } catch (err) {
        if (isCancelled?.()) return;
        setBootError(
          err instanceof Error
            ? err.message
            : 'ไม่สามารถเชื่อมต่อ Backend Server ได้ในขณะนี้',
        );
      } finally {
        if (!isCancelled?.()) setBooting(false);
      }
    },
    [restoreUiAndLoadWorkspace],
  );

  useEffect(() => {
    let active = true;
    void initializeSession(() => !active);
    return () => {
      active = false;
    };
  }, [initializeSession]);

  useEffect(() => {
    if (!user || booting) return;
    writeStorageJson<PersistedUiState>(getUiStorageKey(user.id), {
      activeTab,
      settingsSubTab,
      requestQuery,
      selectedRequestId: selectedRequest?.id ?? null,
      auditFilters,
    });
  }, [user, booting, activeTab, settingsSubTab, requestQuery, selectedRequest?.id, auditFilters]);

  // Background auto-sync across multi-user sessions when tab is active
  useEffect(() => {
    if (!user || booting) return;
    let disposed = false;
    let inFlight = false;

    const syncNow = async () => {
      if (disposed || inFlight || document.visibilityState !== 'visible') return;
      inFlight = true;
      try {
        await loadWorkspaceData(user);
      } catch {
        // Ignore transient background refresh errors cleanly
      } finally {
        inFlight = false;
      }
    };

    const intervalId = window.setInterval(() => {
      void syncNow();
    }, 15000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncNow();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      disposed = true;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [user, booting, loadWorkspaceData]);

  const handleQueryChange = (patch: Partial<RequestTableQuery>) => {
    const next = { ...requestQuery, ...patch };
    setRequestQuery(next);
    if (patch.search !== undefined) {
      setGlobalSearchText(patch.search);
    }
    void fetchPagedRequests(next);
  };

  const handleGlobalSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveTab('requests');
    handleQueryChange({ search: globalSearchText, page: 1 });
  };

  const handleTabChange = (nextTab: ActiveTab) => {
    setActiveTab(nextTab);
    setMobileNavOpen(false);
    setShowNotifications(false);
    setShowUserMenu(false);
    if (
      user &&
      (nextTab === 'dashboard' ||
        nextTab === 'requests' ||
        nextTab === 'analytics' ||
        nextTab === 'sops' ||
        nextTab === 'notifications' ||
        nextTab === 'settings')
    ) {
      void loadWorkspaceData(user);
    }
  };

  const handleAuthenticated = async (signedInUser: AuthUser) => {
    setWorkspaceInitialized(true);
    setUser(signedInUser);
    setAuthBannerNotice(null);
    setSelectedRequest(null);
    try {
      await restoreUiAndLoadWorkspace(signedInUser);
      pushToast(`เข้าสู่ระบบสำเร็จในฐานะ ${signedInUser.displayName}`);
    } catch (err) {
      pushToast(
        err instanceof Error
          ? err.message
          : 'เข้าสู่ระบบสำเร็จแล้ว แต่ไม่สามารถโหลดข้อมูลเริ่มต้นได้ กรุณารีเฟรชหน้าเว็บ',
        'warning',
      );
    }
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } finally {
      setUser(null);
      setSelectedRequest(null);
      setRequests([]);
      setDashboardRequests([]);
      setShowNotifications(false);
      setShowUserMenu(false);
    }
  };

  const handleRefreshAuditLogs = async (filters?: { result?: string; resourceType?: string }) => {
    const nextFilters = filters ?? {};
    setAuditFilters(nextFilters);
    const res = await api.getAuditLogs(nextFilters);
    setAuditLogs(res.auditLogs);
  };

  const handleRequestUpdated = async (updated: EmployeeRequest) => {
    setRequests((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    setDashboardRequests((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    setSelectedRequest(updated);
    pushToast(`อัปเดตคำร้อง ${updated.id} เรียบร้อยแล้ว`);
    if (user) {
      await loadWorkspaceData(user);
    }
  };

  const handleRequestCreated = async (
    created: EmployeeRequest,
    warning?: string,
    openDrawer = false,
  ) => {
    setShowCreateModal(false);
    if (openDrawer) {
      setSelectedRequest(created);
    }
    if (warning) {
      pushToast(warning, 'warning');
    } else {
      pushToast(`บันทึกคำร้อง ${created.id} และวิเคราะห์ AI เรียบร้อยแล้ว`);
    }
    const nextQuery = { ...requestQuery, page: 1 };
    setRequestQuery(nextQuery);
    if (user) {
      await loadWorkspaceData(user, nextQuery);
    }
  };

  const handleRequestDeleted = async (deletedId: string) => {
    setRequests((prev) => prev.filter((r) => r.id !== deletedId));
    setDashboardRequests((prev) => prev.filter((r) => r.id !== deletedId));
    setSelectedRequest(null);
    pushToast(`ลบคำร้อง ${deletedId} เรียบร้อยแล้ว`, 'info');
    if (user) {
      await loadWorkspaceData(user);
    }
  };

  const handleNotificationClick = async (notif: NotificationItem) => {
    if (!notif.read) {
      await api.markNotificationRead(notif.id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === notif.id ? { ...n, read: true } : n)),
      );
    }
    setShowNotifications(false);
    if (notif.requestId) {
      setActiveTab('requests');
      const localMatch =
        requests.find((r) => r.id === notif.requestId) ??
        dashboardRequests.find((r) => r.id === notif.requestId);
      if (localMatch) {
        setSelectedRequest(localMatch);
      } else {
        try {
          const res = await api.getRequest(notif.requestId);
          setSelectedRequest(res.request);
        } catch {
          // Ignore if request was removed or inaccessible
        }
      }
    }
  };

  const handleMarkAllNotifsRead = async () => {
    await api.markAllNotificationsRead();
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    pushToast('ทำเครื่องหมายอ่านแจ้งเตือนทั้งหมดแล้ว');
  };

  if (booting) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center text-sm text-[#475569]">
        กำลังตรวจสอบสถานะความปลอดภัยและเซสชัน...
      </div>
    );
  }

  if (bootError && !user) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-sm">
          <div className="space-y-1">
            <h1 className="text-base font-semibold text-slate-900">
              ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ Backend ได้
            </h1>
            <p className="text-[13px] text-slate-600 leading-relaxed">{bootError}</p>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">
            หากเพิ่ง Deploy แอปพลิเคชัน โปรดตรวจสอบว่าได้รันโหมด Full-Stack Server (ไม่ใช่ Static Hosting อย่างเดียว) และตั้งค่า Environment / Secrets ให้เรียบร้อย
          </p>
          <button
            type="button"
            onClick={() => {
              setBooting(true);
              void initializeSession();
            }}
            className="w-full min-h-[42px] px-4 py-2 text-[13px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors"
          >
            ลองเชื่อมต่อใหม่
          </button>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <MotionConfig reducedMotion="user">
        <div>
          {authBannerNotice && (
            <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 text-center text-[13px] font-medium text-amber-800">
              {authBannerNotice}
            </div>
          )}
          <AuthGate
            workspaceInitialized={workspaceInitialized}
            departments={availableDepartments}
            onAuthenticated={handleAuthenticated}
          />
        </div>
      </MotionConfig>
    );
  }

  const unreadCount = notifications.filter((n) => !n.read).length;
  const statusCounts = paginationMeta.statusCounts;
  const totalVisibleCount = statusCounts.ALL ?? paginationMeta.total;
  const completedCount = statusCounts['เสร็จสิ้น'] ?? 0;
  const cancelledCount = statusCounts['ยกเลิก'] ?? 0;
  const openRequestsCount = Math.max(0, totalVisibleCount - completedCount - cancelledCount);
  const deptFilterOptions = departments.map((d) => d.name);

  const navItems: Array<{
    id: ActiveTab;
    label: string;
    shortLabel: string;
    badge?: number;
    Icon: React.FC<{ className?: string }>;
  }> = [
    { id: 'dashboard', label: 'Dashboard', shortLabel: 'ภาพรวม', Icon: LayoutDashboard },
    {
      id: 'requests',
      label: 'คำร้องทั้งหมด',
      shortLabel: 'คำร้อง',
      badge: openRequestsCount > 0 ? openRequestsCount : undefined,
      Icon: Inbox,
    },
    ...(user.role === 'EMPLOYEE' || user.role === 'ADMIN'
      ? [{ id: 'create' as ActiveTab, label: 'สร้างคำร้องใหม่', shortLabel: 'สร้างใหม่', Icon: FilePlus2 }]
      : []),
    ...(user.role === 'ADMIN'
      ? [{ id: 'analytics' as ActiveTab, label: 'AI Insights', shortLabel: 'Insights', Icon: Sparkles }]
      : []),
    { id: 'workflow', label: 'Workflow', shortLabel: 'Workflow', Icon: Workflow },
    { id: 'sops', label: 'SOP & Knowledge Base', shortLabel: 'SOP', Icon: BookOpen },
    {
      id: 'notifications',
      label: 'Notifications',
      shortLabel: 'แจ้งเตือน',
      badge: unreadCount > 0 ? unreadCount : undefined,
      Icon: Bell,
    },
    { id: 'settings', label: 'Settings', shortLabel: 'ตั้งค่า', Icon: Settings },
  ];

  const mobilePrimaryItems = navItems.filter((n) =>
    n.id === 'dashboard' || n.id === 'requests' || n.id === 'notifications',
  );

  const activeNavLabel = navItems.find((n) => n.id === activeTab)?.label ?? 'Dashboard';

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex">
        {/* Desktop Obsidian Command Sidebar */}
        <aside
          className={`hidden lg:flex lg:flex-col lg:sticky lg:top-0 lg:h-screen shrink-0 bg-[#0B1120] text-slate-200 border-r border-slate-800/80 transition-[width] duration-200 ${
            sidebarCollapsed ? 'w-[76px]' : 'w-64'
          }`}
        >
          {/* Logo Header */}
          <div className="h-16 px-4 border-b border-slate-800/80 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 to-sky-500 flex items-center justify-center shrink-0 shadow-sm">
                <Layers className="w-4 h-4 text-white" />
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0 leading-tight">
                  <div className="text-[15px] font-semibold tracking-tight text-white truncate">
                    Work Intake Hub
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    Employee Operations
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Primary Navigation */}
          <nav aria-label="เมนูหลัก" className="flex-1 p-3 space-y-1 overflow-y-auto">
            {navItems.map(({ id, label, badge, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  title={sidebarCollapsed ? label : undefined}
                  onClick={() => handleTabChange(id)}
                  className={`relative w-full flex items-center justify-between gap-2.5 px-3 py-2.5 min-h-[42px] text-[13px] font-medium rounded-xl transition-colors text-left border ${
                    active
                      ? 'bg-indigo-500/15 text-white border-indigo-500/30 font-semibold'
                      : 'border-transparent text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
                  }`}
                >
                  <span className={`flex items-center gap-2.5 min-w-0 ${sidebarCollapsed ? 'mx-auto' : ''}`}>
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-indigo-400' : 'text-slate-400'}`} />
                    {!sidebarCollapsed && <span className="truncate">{label}</span>}
                  </span>
                  {sidebarCollapsed && badge !== undefined && id === 'notifications' && (
                    <span className="absolute top-1.5 right-2 font-mono tabular-nums text-[10px] font-bold text-indigo-400">
                      {badge}
                    </span>
                  )}
                  {!sidebarCollapsed && badge !== undefined && (
                    <span
                      className={`font-mono tabular-nums text-xs px-1.5 py-0.5 rounded-md shrink-0 ${
                        active
                          ? 'bg-indigo-500/30 text-indigo-100'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Bottom User & Collapse Controls */}
          <div className="p-3 border-t border-slate-800/80 space-y-2.5 text-xs">
            {!sidebarCollapsed && (
              <div className="px-2.5 py-2 rounded-xl bg-slate-900/90 border border-slate-800 space-y-0.5">
                <div className="text-[13px] font-semibold text-white truncate">{user.displayName}</div>
                <div className="text-[11px] text-slate-400 font-mono truncate">
                  {user.role} · {user.department.replace(/\s*\(.*?\)\s*/g, '')}
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={() => setSidebarCollapsed((v) => !v)}
              aria-label={sidebarCollapsed ? 'ขยายแถบเมนู' : 'ย่อแถบเมนู'}
              className="w-full min-h-[38px] inline-flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-xl transition-colors"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4 shrink-0" />
              ) : (
                <>
                  <PanelLeftClose className="w-4 h-4 shrink-0" />
                  <span>ย่อแถบเมนู</span>
                </>
              )}
            </button>
          </div>
        </aside>

        {/* Mobile Full Navigation Drawer */}
        <AnimatePresence>
          {mobileNavOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 z-50 lg:hidden bg-slate-950/50 backdrop-blur-xs flex"
            >
              <motion.aside
                initial={{ x: -280 }}
                animate={{ x: 0 }}
                exit={{ x: -280 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="w-72 bg-[#0B1120] text-slate-200 h-full border-r border-slate-800 flex flex-col"
              >
                <div className="h-14 px-4 border-b border-slate-800 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500 to-sky-500 flex items-center justify-center">
                      <Layers className="w-3.5 h-3.5 text-white" />
                    </div>
                    <span className="text-sm font-semibold text-white">Work Intake Hub</span>
                  </div>
                  <button
                    type="button"
                    aria-label="ปิดเมนู"
                    onClick={() => setMobileNavOpen(false)}
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-white rounded-lg"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
                  {navItems.map(({ id, label, badge, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleTabChange(id)}
                      className={`w-full flex items-center justify-between gap-2.5 px-3 min-h-[44px] py-2.5 text-[13px] font-semibold rounded-xl text-left transition-colors border ${
                        activeTab === id
                          ? 'bg-indigo-500/15 text-white border-indigo-500/30'
                          : 'border-transparent text-slate-400 hover:bg-slate-800/60 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className={`w-4 h-4 shrink-0 ${activeTab === id ? 'text-indigo-400' : 'text-slate-400'}`} />
                        <span>{label}</span>
                      </span>
                      {badge !== undefined && (
                        <span className="font-mono tabular-nums text-xs px-1.5 py-0.5 rounded bg-slate-800 text-slate-200">
                          {badge}
                        </span>
                      )}
                    </button>
                  ))}
                </nav>

                <div className="p-4 border-t border-slate-800 space-y-2.5 text-xs">
                  <div>
                    <div className="text-[13px] font-semibold text-white">{user.displayName}</div>
                    <div className="text-[11px] font-mono text-slate-400">
                      {user.role} · {user.department.replace(/\s*\(.*?\)\s*/g, '')}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileNavOpen(false);
                      setShowChangePasswordModal(true);
                    }}
                    className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[13px] font-semibold border border-slate-700 rounded-xl text-slate-200 hover:bg-slate-800"
                  >
                    <KeyRound className="w-4 h-4" />
                    <span>เปลี่ยนรหัสผ่าน</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-[13px] font-semibold border border-red-500/30 bg-red-500/10 rounded-xl text-red-300"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>ออกจากระบบ</span>
                  </button>
                </div>
              </motion.aside>
              <button
                type="button"
                aria-label="ปิดแถบเมนู"
                onClick={() => setMobileNavOpen(false)}
                className="flex-1"
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Frosted Glass Top Navigation Bar */}
          <header className="h-16 bg-white/85 backdrop-blur-md border-b border-slate-200 px-4 md:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
            {/* Left: Mobile Trigger + Breadcrumb */}
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                aria-label="เปิดเมนูนำทาง"
                onClick={() => setMobileNavOpen(true)}
                className="lg:hidden min-w-[40px] min-h-[40px] -ml-1 flex items-center justify-center text-slate-600 hover:text-slate-900 rounded-xl"
              >
                <Menu className="w-5 h-5" />
              </button>

              <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[13px] min-w-0">
                <button
                  type="button"
                  onClick={() => handleTabChange('dashboard')}
                  className="font-semibold text-slate-500 hover:text-slate-900 hidden sm:inline whitespace-nowrap transition-colors"
                >
                  Work Intake Hub
                </button>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 hidden sm:inline shrink-0" />
                <span className="font-semibold text-slate-900 truncate">{activeNavLabel}</span>
              </nav>
            </div>

            {/* Center/Right: Global Search with shortcut cue */}
            <form
              onSubmit={handleGlobalSearchSubmit}
              className="hidden md:flex items-center relative w-full max-w-xs lg:max-w-sm"
            >
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <label htmlFor="global-req-search" className="sr-only">
                ค้นหาคำร้องทั่วทั้งระบบ
              </label>
              <input
                id="global-req-search"
                type="search"
                placeholder="ค้นหาคำร้อง รหัส หรือชื่อพนักงาน..."
                value={globalSearchText}
                onChange={(e) => {
                  const val = e.target.value;
                  setGlobalSearchText(val);
                  if (activeTab === 'requests') {
                    handleQueryChange({ search: val, page: 1 });
                  }
                }}
                className="w-full min-h-[38px] pl-10 pr-14 py-1.5 text-[13px] bg-slate-100/80 focus:bg-white border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15 transition-all"
              />
              {!globalSearchText && (
                <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[10px] font-mono font-medium text-slate-400 bg-white border border-slate-200 rounded-md">
                  Ctrl K
                </kbd>
              )}
            </form>

            {/* Right: Mobile Search + Quick Create + Notifications + User Menu */}
            <div ref={headerActionsRef} className="flex items-center gap-2 shrink-0 relative">
              <button
                type="button"
                aria-label="ค้นหาคำร้อง"
                onClick={() => {
                  handleTabChange('requests');
                  setTimeout(() => {
                    document.getElementById('req-search')?.focus();
                  }, 60);
                }}
                className="md:hidden inline-flex items-center justify-center min-h-[38px] min-w-[38px] text-slate-600 hover:text-slate-900 border border-slate-200 rounded-xl bg-slate-50 hover:bg-white transition-colors shrink-0"
              >
                <Search className="w-4 h-4" />
              </button>

              {(user.role === 'EMPLOYEE' || user.role === 'ADMIN') && (
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="hidden sm:inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 text-[13px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>สร้างคำร้องด่วน</span>
                </button>
              )}

              {/* Notification Bell */}
              <button
                type="button"
                aria-label="ดูการแจ้งเตือน"
                onClick={() => {
                  setShowNotifications((v) => !v);
                  setShowUserMenu(false);
                }}
                className="relative inline-flex items-center justify-center gap-1.5 min-h-[38px] min-w-[38px] px-2.5 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-xl bg-slate-50 hover:bg-white transition-colors whitespace-nowrap shrink-0"
              >
                <Bell className="w-4 h-4 shrink-0" />
                {unreadCount > 0 && (
                  <span className="font-mono tabular-nums text-xs font-semibold text-indigo-600">
                    {unreadCount}
                  </span>
                )}
              </button>

              {/* User Avatar & Role Menu */}
              <button
                type="button"
                aria-label="เมนูผู้ใช้งาน"
                onClick={() => {
                  setShowUserMenu((v) => !v);
                  setShowNotifications(false);
                }}
                className="inline-flex items-center gap-2 min-h-[38px] pl-1.5 pr-2.5 py-1 border border-slate-200 rounded-xl bg-white hover:bg-slate-50 transition-colors shrink-0"
              >
                <span className="w-7 h-7 rounded-lg bg-slate-900 text-white font-mono text-[11px] font-semibold flex items-center justify-center shrink-0">
                  {getUserInitials(user.displayName)}
                </span>
                <div className="hidden sm:block text-left leading-tight">
                  <div className="text-xs font-semibold text-slate-900 max-w-[110px] truncate">
                    {user.displayName}
                  </div>
                  <div className="text-[10px] font-mono font-semibold text-slate-500">
                    {user.role}
                  </div>
                </div>
              </button>

              {/* Notification Dropdown */}
              <AnimatePresence>
                {showNotifications && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 top-12 z-40 w-[min(23rem,calc(100vw-2rem))] bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-lg"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                      <span className="text-[13px] font-semibold text-slate-900">การแจ้งเตือนล่าสุด</span>
                      <div className="flex items-center gap-3">
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={handleMarkAllNotifsRead}
                            className="text-xs font-semibold text-indigo-600 hover:underline"
                          >
                            อ่านทั้งหมด
                          </button>
                        )}
                        <button
                          type="button"
                          aria-label="ปิดการแจ้งเตือน"
                          onClick={() => setShowNotifications(false)}
                          className="text-slate-400 hover:text-slate-900"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {notifications.length === 0 ? (
                      <p className="text-[13px] text-slate-500 py-4 text-center">ไม่มีการแจ้งเตือนใหม่</p>
                    ) : (
                      <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                        {notifications.slice(0, 6).map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => handleNotificationClick(n)}
                            className={`w-full text-left py-2.5 px-2.5 rounded-xl text-[13px] transition-colors ${
                              n.read
                                ? 'bg-white text-slate-600 hover:bg-slate-50'
                                : 'bg-indigo-50/70 text-slate-900'
                            }`}
                          >
                            <div className="font-semibold">{n.title}</div>
                            <div className="text-xs text-slate-500 mt-0.5 leading-relaxed">{n.message}</div>
                          </button>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => handleTabChange('notifications')}
                      className="w-full min-h-[38px] text-center text-xs font-semibold text-indigo-600 hover:bg-indigo-50 border border-slate-200 rounded-xl transition-colors"
                    >
                      ดูทั้งหมดใน Notification Center
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* User Profile Dropdown */}
              <AnimatePresence>
                {showUserMenu && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 top-12 z-40 w-64 bg-white border border-slate-200 rounded-2xl p-2 space-y-1 shadow-lg text-[13px]"
                  >
                    <div className="px-3 py-2.5 border-b border-slate-100">
                      <div className="font-semibold text-slate-900 truncate">{user.displayName}</div>
                      <div className="text-xs text-slate-500 truncate">{user.email}</div>
                      <div className="text-[11px] font-mono text-indigo-600 mt-0.5">
                        {user.role} · {user.department.replace(/\s*\(.*?\)\s*/g, '')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowUserMenu(false);
                        setShowChangePasswordModal(true);
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-slate-800 hover:bg-slate-100 text-left"
                    >
                      <KeyRound className="w-4 h-4 text-indigo-600" />
                      <span>เปลี่ยนรหัสผ่าน</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSettingsSubTab('pdpa');
                        handleTabChange('settings');
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-slate-800 hover:bg-slate-100 text-left"
                    >
                      <Settings className="w-4 h-4 text-indigo-600" />
                      <span>ตั้งค่า & PDPA</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-red-600 hover:bg-red-50 text-left"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>ออกจากระบบ</span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </header>

          {/* Main Viewport */}
          <main className="flex-1 p-4 md:p-6 lg:p-8 pb-24 lg:pb-10 max-w-[1440px] w-full mx-auto space-y-6">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {activeTab === 'dashboard' && (
                <DashboardView
                  userRole={user.role}
                  userName={user.displayName}
                  requests={dashboardRequests}
                  adminInsights={insights}
                  loading={requestsLoading}
                  onSelectRequest={(req) => setSelectedRequest(req)}
                  onNavigateRequests={() => handleTabChange('requests')}
                  onNavigateCreate={
                    user.role === 'EMPLOYEE' || user.role === 'ADMIN'
                      ? () => handleTabChange('create')
                      : undefined
                  }
                  onNavigateAnalytics={
                    user.role === 'ADMIN' ? () => handleTabChange('analytics') : undefined
                  }
                  onNavigateSops={() => handleTabChange('sops')}
                />
              )}

              {activeTab === 'requests' && (
                <div className="space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                    <div>
                      <h1 className="text-[26px] sm:text-[30px] font-semibold tracking-tight text-slate-900">
                        {user.role === 'EMPLOYEE'
                          ? 'คำร้องของฉัน (My Requests)'
                          : user.role === 'STAFF'
                            ? 'งานที่ได้รับมอบหมาย (Assigned Queue)'
                            : 'คำร้องทั้งหมด (Request Management)'}
                      </h1>
                      <p className="text-sm text-slate-600 mt-1">
                        {user.role === 'EMPLOYEE'
                          ? 'ติดตามสถานะคำร้องที่คุณเป็นผู้ยื่นเรื่อง พร้อมดูคำแนะนำ AI และความคืบหน้า'
                          : user.role === 'STAFF'
                            ? 'จัดการคิวงานที่ผู้ดูแลมอบหมายให้คุณ อัปเดตผลดำเนินงาน และสื่อสารกับผู้แจ้ง'
                            : 'ค้นหา กรองตามวันที่ ตรวจสอบคำแนะนำ AI และมอบหมายงานให้เจ้าหน้าที่'}
                      </p>
                    </div>

                    <div className="flex items-center gap-5 text-[13px] shrink-0">
                      <div>
                        <span className="text-slate-500">กำลังดำเนินการ: </span>
                        <span className="font-mono tabular-nums font-semibold text-slate-900">
                          {openRequestsCount}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500">เสร็จสิ้นแล้ว: </span>
                        <span className="font-mono tabular-nums font-semibold text-indigo-600">
                          {completedCount}
                        </span>
                      </div>
                      {(user.role === 'EMPLOYEE' || user.role === 'ADMIN') && (
                        <button
                          type="button"
                          onClick={() => handleTabChange('create')}
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors whitespace-nowrap"
                        >
                          <Plus className="w-4 h-4" />
                          <span>สร้างคำร้องใหม่</span>
                        </button>
                      )}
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
                    onCreateNew={
                      user.role === 'EMPLOYEE' || user.role === 'ADMIN'
                        ? () => handleTabChange('create')
                        : undefined
                    }
                  />
                </div>
              )}

              {activeTab === 'create' && (user.role === 'EMPLOYEE' || user.role === 'ADMIN') && (
                <CreateRequestView
                  currentUser={user}
                  categories={categories}
                  departments={departments}
                  onCreated={(req, warn) => void handleRequestCreated(req, warn, false)}
                  onViewRequest={(req) => setSelectedRequest(req)}
                  onNavigateRequests={() => handleTabChange('requests')}
                />
              )}

              {activeTab === 'analytics' && user.role === 'ADMIN' && (
                <AdminAnalyticsView insights={insights} requests={dashboardRequests} />
              )}

              {activeTab === 'workflow' && (
                <PortfolioAboutView
                  currentUserRole={user.role}
                  onNavigateTab={(tab) => {
                    if (tab === 'pdpa') {
                      setSettingsSubTab('pdpa');
                      handleTabChange('settings');
                    } else {
                      handleTabChange(tab);
                    }
                  }}
                />
              )}

              {activeTab === 'sops' && (
                <SopKnowledgeView
                  userId={user.id}
                  sops={sops}
                  userRole={user.role}
                  onRefresh={async () => {
                    await loadWorkspaceData(user);
                  }}
                />
              )}

              {activeTab === 'notifications' && (
                <NotificationCenterView
                  notifications={notifications}
                  onNotificationClick={handleNotificationClick}
                  onMarkAllRead={handleMarkAllNotifsRead}
                />
              )}

              {activeTab === 'settings' && (
                <div className="space-y-6">
                  <div>
                    <h1 className="text-[26px] sm:text-[30px] font-semibold tracking-tight text-slate-900">
                      การตั้งค่าและความปลอดภัย (Settings)
                    </h1>
                    <p className="text-sm text-slate-600 mt-1">
                      จัดการบัญชีผู้ใช้ สิทธิ์ข้อมูลส่วนบุคคล (PDPA) โครงสร้างหน่วยงาน และประวัติ Audit Logs
                    </p>
                  </div>

                  {/* Settings Sub-tabs */}
                  <div className="inline-flex max-w-full items-center gap-1 overflow-x-auto p-1 bg-white border border-slate-200 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setSettingsSubTab('account')}
                      className={`min-h-[38px] px-3.5 py-1.5 text-[13px] font-semibold rounded-lg whitespace-nowrap shrink-0 transition-all ${
                        settingsSubTab === 'account'
                          ? 'bg-indigo-50 text-indigo-700'
                          : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      บัญชีและความปลอดภัย
                    </button>
                    <button
                      type="button"
                      onClick={() => setSettingsSubTab('pdpa')}
                      className={`min-h-[38px] px-3.5 py-1.5 text-[13px] font-semibold rounded-lg whitespace-nowrap shrink-0 transition-all ${
                        settingsSubTab === 'pdpa'
                          ? 'bg-indigo-50 text-indigo-700'
                          : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      ศูนย์ข้อมูลส่วนบุคคล (PDPA)
                    </button>
                    {user.role === 'ADMIN' && (
                      <>
                        <button
                          type="button"
                          onClick={() => setSettingsSubTab('governance')}
                          className={`min-h-[38px] px-3.5 py-1.5 text-[13px] font-semibold rounded-lg whitespace-nowrap shrink-0 transition-all ${
                            settingsSubTab === 'governance'
                              ? 'bg-indigo-50 text-indigo-700'
                              : 'text-slate-500 hover:text-slate-900'
                          }`}
                        >
                          แผนก บุคลากร และ SOP
                        </button>
                        <button
                          type="button"
                          onClick={() => setSettingsSubTab('audit')}
                          className={`min-h-[38px] px-3.5 py-1.5 text-[13px] font-semibold rounded-lg whitespace-nowrap shrink-0 transition-all ${
                            settingsSubTab === 'audit'
                              ? 'bg-indigo-50 text-indigo-700'
                              : 'text-slate-500 hover:text-slate-900'
                          }`}
                        >
                          Audit Logs
                        </button>
                      </>
                    )}
                  </div>

                  {settingsSubTab === 'account' && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                        <h2 className="text-base font-semibold text-slate-900">
                          ข้อมูลบัญชีผู้ใช้งานปัจจุบัน
                        </h2>
                        <div className="divide-y divide-slate-100 text-[13px]">
                          <div className="flex justify-between py-2.5">
                            <span className="text-slate-500">ชื่อ-นามสกุล</span>
                            <span className="font-semibold text-slate-900">{user.displayName}</span>
                          </div>
                          <div className="flex justify-between py-2.5">
                            <span className="text-slate-500">อีเมลองค์กร</span>
                            <span className="font-mono text-slate-900">{user.email}</span>
                          </div>
                          <div className="flex justify-between py-2.5">
                            <span className="text-slate-500">บทบาท (RBAC Role)</span>
                            <span className="font-mono font-semibold text-indigo-600">{user.role}</span>
                          </div>
                          <div className="flex justify-between py-2.5">
                            <span className="text-slate-500">หน่วยงาน</span>
                            <span className="font-medium text-slate-900">{user.department}</span>
                          </div>
                        </div>
                      </section>

                      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                        <h2 className="text-base font-semibold text-slate-900">
                          ความปลอดภัยและรหัสผ่าน
                        </h2>
                        <p className="text-[13px] text-slate-600 leading-relaxed">
                          โหมดระบบปัจจุบัน: {runtimeStatus.dbMode === 'mongodb' ? 'MongoDB' : 'In-Memory Workspace'} · AI Engine:{' '}
                          {runtimeStatus.aiMode === 'live' ? 'Live Gemini Proxy' : 'Demo Rule-Based AI'}
                        </p>
                        <div className="flex flex-wrap gap-3 pt-2">
                          <button
                            type="button"
                            onClick={() => setShowChangePasswordModal(true)}
                            className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-[13px] font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors whitespace-nowrap shrink-0"
                          >
                            <KeyRound className="w-4 h-4" />
                            <span>เปลี่ยนรหัสผ่าน</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleLogout}
                            className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-[13px] font-semibold text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 rounded-xl transition-colors whitespace-nowrap shrink-0"
                          >
                            <LogOut className="w-4 h-4" />
                            <span>ออกจากระบบ</span>
                          </button>
                        </div>
                      </section>
                    </div>
                  )}

                  {settingsSubTab === 'pdpa' && <PdpaPrivacyCenter currentUser={user} />}

                  {settingsSubTab === 'governance' && user.role === 'ADMIN' && (
                    <AdminGovernanceView
                      categories={categories}
                      departments={allDepartments}
                      users={adminUsers}
                      sops={sops}
                      onRefresh={async () => {
                        await loadWorkspaceData(user);
                      }}
                    />
                  )}

                  {settingsSubTab === 'audit' && user.role === 'ADMIN' && (
                    <AuditLogView
                      logs={auditLogs}
                      filters={auditFilters}
                      onRefresh={handleRefreshAuditLogs}
                    />
                  )}
                </div>
              )}
            </motion.div>
          </main>
        </div>

        {/* Mobile Bottom Thumb-Zone Navigation */}
        <nav
          aria-label="เมนูลัดมือถือ"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
        >
          <div className="grid grid-cols-4 h-14 items-center">
            {mobilePrimaryItems.map(({ id, shortLabel, badge, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleTabChange(id)}
                  className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-[11px] font-semibold transition-colors ${
                    active ? 'text-indigo-600' : 'text-slate-500'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate max-w-[72px]">{shortLabel}</span>
                  {badge !== undefined && id === 'notifications' && (
                    <span className="absolute top-1.5 right-4 text-[10px] font-mono font-bold text-indigo-600">
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] text-[11px] font-semibold transition-colors ${
                !mobilePrimaryItems.some((item) => item.id === activeTab)
                  ? 'text-indigo-600'
                  : 'text-slate-500'
              }`}
            >
              <MoreHorizontal className="w-4 h-4 shrink-0" />
              <span>เมนูอื่น</span>
            </button>
          </div>
        </nav>

        {/* Non-Intrusive Toast Notification */}
        <AnimatePresence>
          {toast && (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.16 }}
              role="status"
              className={`fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-50 max-w-sm border rounded-xl px-4 py-3 text-[13px] font-medium shadow-lg flex items-center gap-3 ${
                toast.tone === 'warning'
                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                  : toast.tone === 'info'
                    ? 'bg-white border-slate-200 text-slate-900'
                    : 'bg-slate-900 border-slate-800 text-white'
              }`}
            >
              <span className="leading-snug">{toast.text}</span>
              <button
                type="button"
                aria-label="ปิดการแจ้งเตือน"
                onClick={() => setToast(null)}
                className="shrink-0 opacity-75 hover:opacity-100"
              >
                <X className="w-4 h-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {showCreateModal && (
          <RequestFormModal
            userId={user.id}
            categories={categories}
            onClose={() => setShowCreateModal(false)}
            onCreated={(req, warn) => void handleRequestCreated(req, warn, true)}
          />
        )}

        {showChangePasswordModal && (
          <ChangePasswordModal
            onClose={() => setShowChangePasswordModal(false)}
            onChanged={() => {
              setShowChangePasswordModal(false);
              pushToast('เปลี่ยนรหัสผ่านเรียบร้อยแล้ว และยกเลิกเซสชันอื่นทั้งหมดเพื่อความปลอดภัย');
            }}
          />
        )}

        <AnimatePresence>
          {selectedRequest && (
            <RequestDetailDrawer
              key={selectedRequest.id}
              request={selectedRequest}
              currentUser={user}
              departments={departments}
              staffDirectory={staffDirectory}
              onClose={() => setSelectedRequest(null)}
              onUpdated={handleRequestUpdated}
              onDeleted={handleRequestDeleted}
            />
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
