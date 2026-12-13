import React, { useState } from 'react';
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
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-[#E5E6DE] rounded-xl w-full max-w-md p-6 space-y-5">
        <div className="flex items-start justify-between gap-3 border-b border-[#E5E6DE] pb-3">
          <div>
            <h2 id="change-pw-title" className="text-base font-bold text-[#2A2222] flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#4B7A00]" />
              <span>เปลี่ยนรหัสผ่านผู้ใช้งาน</span>
            </h2>
            <p className="text-[11px] text-[#503B3B] mt-0.5">
              ระบบจะยกเลิกเซสชันอื่นทั้งหมดของคุณโดยอัตโนมัติหลังเปลี่ยนรหัสผ่านสำเร็จ
            </p>
          </div>
          <button
            type="button"
            aria-label="ปิดหน้าต่างเปลี่ยนรหัสผ่าน"
            onClick={onClose}
            className="p-1 text-[#503B3B] hover:text-[#2A2222]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div role="alert" className="bg-red-50 border border-red-200 text-red-800 text-xs px-3 py-2.5 rounded-lg">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <div>
            <label htmlFor="cp-current" className="block font-semibold text-[#2A2222] mb-1">
              รหัสผ่านปัจจุบัน
            </label>
            <input
              id="cp-current"
              type="password"
              required
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full px-3 py-2 border border-[#E5E6DE] rounded-lg"
            />
          </div>

          <div>
            <label htmlFor="cp-new" className="block font-semibold text-[#2A2222] mb-1">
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
              className="w-full px-3 py-2 border border-[#E5E6DE] rounded-lg"
            />
          </div>

          <div>
            <label htmlFor="cp-confirm" className="block font-semibold text-[#2A2222] mb-1">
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
              className="w-full px-3 py-2 border border-[#E5E6DE] rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 font-semibold text-[#503B3B] border border-[#E5E6DE] rounded-lg hover:bg-[#F8F9F4]"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 font-semibold text-white bg-[#4B7A00] hover:bg-[#3D6400] rounded-lg disabled:opacity-50"
            >
              {saving ? 'กำลังบันทึก...' : 'บันทึกรหัสผ่านใหม่'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
