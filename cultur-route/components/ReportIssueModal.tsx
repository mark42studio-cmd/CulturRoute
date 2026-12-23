'use client';

import { useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { X } from 'lucide-react';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

type FormState = {
  contact_email: string;
  event_name: string;
  description: string;
};

const INITIAL_FORM: FormState = {
  contact_email: '',
  event_name: '',
  description: '',
};

export default function ReportIssueModal() {
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [errors, setErrors] = useState<Partial<FormState & { _global: string }>>({});

  function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
    const { name, value } = e.target;
    setForm(prev => ({ ...prev, [name]: value }));
    setErrors(prev => ({ ...prev, [name]: '' }));
  }

  function validate(): Partial<FormState & { _global: string }> {
    const e: Partial<FormState & { _global: string }> = {};
    if (!form.description.trim()) e.description = '請描述問題內容';
    return e;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length > 0) { setErrors(errs); return; }

    setLoading(true);
    const { error } = await supabase.from('issue_reports').insert([{
      contact_email: form.contact_email.trim() || null,
      event_name:    form.event_name.trim()    || null,
      description:   form.description.trim(),
    }]);
    setLoading(false);

    if (error) {
      setErrors({ _global: `送出失敗：${error.message}` });
    } else {
      fetch('/api/telegram-notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'repair',
          title: form.event_name.trim() || null,
          description: form.description.trim(),
        }),
      }).catch(() => {});
      setSubmitted(true);
      setTimeout(() => {
        setIsOpen(false);
        setSubmitted(false);
        setForm(INITIAL_FORM);
      }, 2000);
    }
  }

  function handleClose() {
    if (loading) return;
    setIsOpen(false);
    setSubmitted(false);
    setForm(INITIAL_FORM);
    setErrors({});
  }

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="cr-btn min-h-[44px] text-sm text-[#6E6A63] hover:text-[#1E1D1A] border-b border-[rgba(0,0,0,0.08)] pb-0.5 transition-colors"
      >
        資料勘誤回報
      </button>

      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center px-4 bg-[#1E1D1A]/50"
          onClick={(e) => { if (e.target === e.currentTarget) handleClose(); }}
        >
          <div className="bg-[#FAF8F4] border border-[rgba(30,29,26,0.15)] rounded-[2px] w-full max-w-md max-h-[90vh] overflow-y-auto">

            {/* Modal Header */}
            <div className="flex items-center justify-between p-6 border-b border-[rgba(0,0,0,0.08)]">
              <div>
                <h2 className="font-semibold text-[#1E1D1A] text-lg">資料勘誤回報</h2>
                <p className="text-xs text-[#6E6A63] mt-0.5">告訴我們哪裡有問題，我們會盡快修正</p>
              </div>
              <button
                onClick={handleClose}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#6E6A63] hover:text-[#1E1D1A] transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Success State */}
            {submitted ? (
              <div className="flex flex-col items-center justify-center py-14 px-6 text-center">
                <p className="font-semibold text-[#1E1D1A] text-lg">感謝您的回報</p>
                <p className="text-sm text-[#6E6A63] mt-1">我們收到了，會盡快處理</p>
              </div>
            ) : (

              /* Form */
              <form onSubmit={handleSubmit} className="p-6 space-y-5">
                {errors._global && (
                  <div className="border border-[#B85035] text-[#B85035] rounded-[2px] px-4 py-3 text-sm">
                    {errors._global}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="block text-sm font-semibold text-[#1E1D1A]">
                    聯絡信箱
                    <span className="text-xs font-normal text-[#6E6A63] ml-1">（選填，方便我們回覆您）</span>
                  </label>
                  <input
                    type="email"
                    name="contact_email"
                    value={form.contact_email}
                    onChange={handleChange}
                    placeholder="your@email.com"
                    className="w-full rounded-[2px] border border-[rgba(0,0,0,0.16)] bg-transparent px-4 py-2.5 text-[#1E1D1A] text-sm outline-none focus:border-[#B85035] transition-colors"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-sm font-semibold text-[#1E1D1A]">
                    有問題的活動名稱
                    <span className="text-xs font-normal text-[#6E6A63] ml-1">（選填）</span>
                  </label>
                  <input
                    type="text"
                    name="event_name"
                    value={form.event_name}
                    onChange={handleChange}
                    placeholder="例：2026 臺東藝穗節"
                    className="w-full rounded-[2px] border border-[rgba(0,0,0,0.16)] bg-transparent px-4 py-2.5 text-[#1E1D1A] text-sm outline-none focus:border-[#B85035] transition-colors"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-sm font-semibold text-[#1E1D1A]">
                    問題描述
                    <span className="text-[#B85035] ml-0.5">*</span>
                  </label>
                  <textarea
                    name="description"
                    value={form.description}
                    onChange={handleChange}
                    rows={4}
                    placeholder="例：活動時間標示錯誤、地點與實際不符、活動已取消但仍顯示…"
                    className={[
                      'w-full rounded-[2px] border px-4 py-2.5 text-[#1E1D1A] text-sm outline-none transition-colors focus:border-[#B85035]',
                      errors.description
                        ? 'border-[#B85035]'
                        : 'border-[rgba(0,0,0,0.16)]',
                    ].join(' ')}
                  />
                  {errors.description && (
                    <p className="text-xs text-[#B85035]">{errors.description}</p>
                  )}
                </div>

                <div className="flex gap-3 pt-1">
                  <button
                    type="button"
                    onClick={handleClose}
                    className="flex-1 min-h-[44px] border border-[rgba(0,0,0,0.18)] text-sm text-[#6E6A63] hover:text-[#1E1D1A] transition-colors"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="cr-plain-btn flex-1"
                  >
                    {loading ? '送出中…' : '送出報修'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
