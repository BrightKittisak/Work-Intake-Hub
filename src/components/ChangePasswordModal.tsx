import React, { useEffect, useState } from 'react';
import { KeyRound, X } from 'lucide-react';
import { api } from '../api/client';

interface ChangePasswordModalProps {
  onClose: () => void;
  onChanged: () => void;
}

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({
  onClose,
  onChanged,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword !== confirmPassword) {
      setError('รหัสผ่านใหม่และยืนยันรหัสผ่านไม่ตรงกัน');
      return;
    }
    setSaving(true);
    try {
      await api.changePassword({ currentPassword, newPassword });
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถเปลี่ยนรหัสผ่านได้');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="change-pw-title"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-[#262626]/45 flex items-end sm:items-center justify-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white border border-[#E7E9E1] rounded-t-2xl sm:rounded-2xl w-full max-w-md p-5 sm:p-6 space-y-5 shadow-[0_20px_50px_rgba(38,38,38,0.18)]"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#E7E9E1] pb-4">
          <div>
            <h2 id="change-pw-title" className="text-base font-semibold text-[#262626] flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#426B00]" />
              <span>เปลี่ยนรหัสผ่านผู้ใช้งาน</span>
            </h2>
            <p className="text-[13px] text-[#737373] mt-1">
              ระบบจะยกเลิกเซสชันอื่นทั้งหมดของคุณโดยอัตโนมัติหลังเปลี่ยนรหัสผ่านสำเร็จ
            </p>
          </div>
          <button
            type="button"
            aria-label="ปิดหน้าต่างเปลี่ยนรหัสผ่าน"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-[#737373] hover:text-[#262626] hover:bg-[#F5F6F0] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div role="alert" className="bg-[#FDF1F1] border border-[#F3C5C5] text-[#B33A3A] text-[13px] px-3.5 py-2.5 rounded-xl">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-[13px]">
          <div>
            <label htmlFor="cp-current" className="block font-semibold text-[#262626] mb-1.5">
              รหัสผ่านปัจจุบัน
            </label>
            <input
              id="cp-current"
              type="password"
              required
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 bg-[#F5F6F0] focus:bg-white border border-[#E7E9E1] rounded-xl text-[14px] text-[#262626] focus:outline-none focus:border-[#426B00] focus:ring-2 focus:ring-[#76B900]/20 transition-colors"
            />
          </div>

          <div>
            <label htmlFor="cp-new" className="block font-semibold text-[#262626] mb-1.5">
              รหัสผ่านใหม่ (10+ ตัวอักษร ครบพิมพ์ใหญ่/เล็ก/ตัวเลข/สัญลักษณ์)
            </label>
            <input
              id="cp-new"
              type="password"
              required
              minLength={10}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 bg-[#F5F6F0] focus:bg-white border border-[#E7E9E1] rounded-xl text-[14px] text-[#262626] focus:outline-none focus:border-[#426B00] focus:ring-2 focus:ring-[#76B900]/20 transition-colors"
            />
          </div>

          <div>
            <label htmlFor="cp-confirm" className="block font-semibold text-[#262626] mb-1.5">
              ยืนยันรหัสผ่านใหม่
            </label>
            <input
              id="cp-confirm"
              type="password"
              required
              minLength={10}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 bg-[#F5F6F0] focus:bg-white border border-[#E7E9E1] rounded-xl text-[14px] text-[#262626] focus:outline-none focus:border-[#426B00] focus:ring-2 focus:ring-[#76B900]/20 transition-colors"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 py-2 font-semibold text-[#5C6258] border border-[#E7E9E1] rounded-xl hover:bg-[#F5F6F0] transition-colors whitespace-nowrap shrink-0"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[42px] px-4 py-2 font-semibold text-white bg-[#426B00] hover:bg-[#355600] rounded-xl disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 shadow-xs"
            >
              {saving ? 'กำลังบันทึก...' : 'บันทึกรหัสผ่านใหม่'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
