'use client';

import { useState, useRef, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';
import { formatSubmissionComments } from '@/lib/eventUtils';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

function isValidHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

interface Props {
  onSuccess: () => void;
  onCancel?: () => void;
  successButtonLabel?: string;
}

export default function SubmitEventFormContent({
  onSuccess,
  onCancel,
  successButtonLabel = '確認，返回首頁',
}: Props) {
  const mounted = useRef(true);
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [form, setForm] = useState({
    title: '',
    event_time: '',
    location: '',
    description: '',
    creator_story: '',
    community_note: '',
    image_url: '',
    ticket_url: '',
    comments: '',
    category: '',
    time_type: '',
  });

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const validate = () => {
    const e: Record<string, string> = {};
    if (!form.title.trim()) e.title = '請填寫活動名稱';
    if (!form.category) e.category = '請選擇活動類型';
    if (!form.time_type) e.time_type = '請選擇活動時間類型';
    if (!form.event_time.trim()) e.event_time = '請填寫活動時間';
    if (!form.location.trim()) e.location = '請填寫活動地點';
    if (!form.description.trim()) e.description = '請填寫活動介紹';
    if (form.image_url.trim() && !isValidHttpsUrl(form.image_url.trim()))
      e.image_url = '圖片連結必須以 https:// 開頭';
    if (form.ticket_url.trim() && !isValidHttpsUrl(form.ticket_url.trim()))
      e.ticket_url = '購票連結必須以 https:// 開頭';
    return e;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setForm(prev => ({ ...prev, [e.target.name]: e.target.value }));
    setErrors(prev => ({ ...prev, [e.target.name]: '' }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length > 0) { setErrors(errs); return; }

    setLoading(true);

    let start_date: string | null = null;
    let end_date: string | null = null;
    try {
      const res = await fetch('/api/parse-date', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rawDate: form.event_time.trim() }),
      });
      const parsed = await res.json();
      start_date = parsed.start_date || null;
      end_date = parsed.end_date || null;
    } catch {
      // silent fail, raw_date still written
    }

    const packedComments = formatSubmissionComments({
      creatorStory: form.creator_story,
      communityNote: form.community_note,
      comments: form.comments,
    });

    const { error } = await supabase.from('submissions').insert([{
      title: form.title.trim(),
      raw_date: form.event_time.trim(),
      start_date,
      end_date,
      location: form.location.trim(),
      description: form.description.trim(),
      image_url: form.image_url.trim() || null,
      ticket_url: form.ticket_url.trim() || null,
      comments: packedComments,
      category: form.category || null,
      time_type: form.time_type || null,
    }]);

    if (!mounted.current) return;
    setLoading(false);

    if (error) {
      const isSchemaError = error.message?.includes('schema cache') || error.message?.includes('column');
      const friendlyMsg = isSchemaError
        ? '投稿暫時無法送出，請稍後再試或聯繫平台方。'
        : `投稿失敗，請確認填寫內容後重試。`;
      setErrors({ _global: friendlyMsg });
    } else {
      const payload = {
        type: 'submission',
        title: form.title.trim(),
        location: form.location.trim(),
        raw_date: form.event_time.trim(),
        comments: packedComments,
      };
      fetch('/api/telegram-notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
        .then(res => console.log('🟢 [前端] Telegram API 路由回傳:', res.status))
        .catch(err => console.error('🔴 [前端] 呼叫 Telegram API 失敗:', err));
      setSubmitted(true);
    }
  };

  if (submitted) {
    return (
      <div className="py-12 text-center border-t border-[rgba(0,0,0,0.08)]">
        <p className="font-editorial-mono text-xs tracking-[0.2em] text-[#B85035] uppercase mb-2">
          SUBMISSION RECEIVED
        </p>
        <h2 className="font-serif text-2xl font-semibold text-[#1E1D1A] mb-3">投稿已送出</h2>
        <p className="text-[#6E6A63] text-[15px] leading-relaxed mb-8">
          我們會盡快完成審核並刊登。若隔天尚未上架，歡迎來信聯繫：{' '}
          <a
            href="mailto:mark42studio@gmail.com"
            className="text-[#B85035] border-b border-[#B85035] pb-0.5 break-all"
          >
            mark42studio@gmail.com
          </a>
        </p>
        <button
          type="button"
          onClick={onSuccess}
          className="min-h-[44px] px-6 bg-[#B85035] hover:bg-[#9e422b] text-[#FAF8F4] text-sm font-medium transition-colors"
        >
          {successButtonLabel}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-7">
      {errors._global && (
        <div className="border border-[#B85035] text-[#B85035] px-4 py-3 text-sm">
          {errors._global}
        </div>
      )}

      <Field label="活動名稱" required error={errors.title}>
        <input
          name="title"
          value={form.title}
          onChange={handleChange}
          placeholder="例：2026 臺東藝穗節"
          className={inputClass(errors.title)}
        />
      </Field>

      <Field label="活動類型" required error={errors.category}>
        <select
          name="category"
          value={form.category}
          onChange={handleChange}
          className={inputClass(errors.category)}
        >
          <option value="">請選擇活動類型…</option>
          {['展覽', '演出', '講座', '工作坊', '節慶活動', '其他'].map(c => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </Field>

      <Field label="時間類型" required error={errors.time_type}>
        <div className="flex flex-wrap gap-5 pt-1">
          {[
            { value: '單日活動', label: '單日活動（演出、講座等）' },
            { value: '期間限定', label: '期間限定（展覽、節慶等）' },
          ].map(opt => (
            <label key={opt.value} className="flex items-center gap-2 cursor-pointer text-[15px] text-[#1E1D1A] min-h-[44px]">
              <input
                type="radio"
                name="time_type"
                value={opt.value}
                checked={form.time_type === opt.value}
                onChange={handleChange}
                className="accent-[#B85035] w-4 h-4"
              />
              {opt.label}
            </label>
          ))}
        </div>
        {form.time_type === '單日活動' && (
          <p className="text-xs text-[#B85035] mt-1">
            單日活動請填寫精確起迄時間（如 14:00–17:00）。
          </p>
        )}
      </Field>

      <Field label="活動時間" required error={errors.event_time} hint="格式不限，例：2026/06/01 14:00–17:00；展覽請填寫完整展期區間">
        <input
          name="event_time"
          value={form.event_time}
          onChange={handleChange}
          placeholder="例：2026/06/01 14:00 – 17:00"
          className={inputClass(errors.event_time)}
        />
      </Field>

      <Field label="活動地點" required error={errors.location}>
        <input
          name="location"
          value={form.location}
          onChange={handleChange}
          placeholder="例：天空之鏡"
          className={inputClass(errors.location)}
        />
      </Field>

      <Field label="活動介紹" required error={errors.description}>
        <textarea
          name="description"
          value={form.description}
          onChange={handleChange}
          rows={5}
          placeholder="請簡單描述活動內容、特色與對象…"
          className={inputClass(errors.description)}
        />
      </Field>

      <Field
        label="這次是誰在做？"
        hint="選填（鼓勵填寫）｜讓大家認識創作者與團隊背後的初衷"
      >
        <textarea
          name="creator_story"
          value={form.creator_story}
          onChange={handleChange}
          rows={3}
          placeholder="用兩句話聊聊你是誰，以及為什麼想在臺東做這件事。"
          className={inputClass()}
        />
      </Field>

      <Field
        label="給臺東同好的一句話／開放連結"
        hint="選填（鼓勵填寫）｜歡迎留下交流邀請、社群連結或合作方式"
      >
        <textarea
          name="community_note"
          value={form.community_note}
          onChange={handleChange}
          rows={3}
          placeholder="例如：歡迎排練探班、演後交流、場地合作詢問，或想認識哪些創作者。"
          className={inputClass()}
        />
      </Field>

      <Field label="圖片連結" error={errors.image_url} hint="選填，需為 https:// 開頭的公開網址，請事先壓縮圖片">
        <input
          name="image_url"
          value={form.image_url}
          onChange={handleChange}
          placeholder="https://example.com/poster.jpg"
          className={inputClass(errors.image_url)}
        />
      </Field>

      <Field label="購票連結 (Ticket URL)" error={errors.ticket_url} hint="選填，需為 https:// 開頭，若無售票頁面可略過">
        <input
          name="ticket_url"
          value={form.ticket_url}
          onChange={handleChange}
          placeholder="https://kktix.com/events/..."
          className={inputClass(errors.ticket_url)}
        />
      </Field>

      <Field label="其他建議" hint="選填，有任何補充或備註都歡迎告訴我們">
        <textarea
          name="comments"
          value={form.comments}
          onChange={handleChange}
          rows={3}
          placeholder="例：有售票連結、合作洽詢方式…"
          className={inputClass()}
        />
      </Field>

      <div className={onCancel ? 'flex gap-4 pt-2' : 'pt-2'}>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 min-h-[44px] py-3 border border-[rgba(0,0,0,0.18)] text-sm text-[#6E6A63] hover:text-[#1E1D1A] transition-colors"
          >
            取消
          </button>
        )}
        <button
          type="submit"
          disabled={loading}
          className={`${onCancel ? 'flex-1' : 'w-full'} min-h-[44px] bg-[#B85035] hover:bg-[#9e422b] disabled:opacity-50 text-[#FAF8F4] font-medium py-3 transition-colors text-[15px]`}
        >
          {loading ? '送出中…' : '送出投稿'}
        </button>
      </div>
    </form>
  );
}

function inputClass(error?: string) {
  return [
    'w-full border-b bg-transparent px-0 py-2.5 text-[#1E1D1A] text-[15px] placeholder:text-[#6E6A63]/50 outline-none transition-colors rounded-none',
    error ? 'border-[#B85035]' : 'border-[rgba(0,0,0,0.16)] focus:border-[#B85035]',
  ].join(' ');
}

function Field({
  label, required, hint, error, children,
}: {
  label: string; required?: boolean; hint?: string; error?: string; children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5 pb-1">
      <div className="flex items-baseline justify-between gap-2">
        <label className="block text-[15px] font-medium text-[#1E1D1A]">
          {label}
        </label>
        <span
          className={`font-editorial-mono text-[11px] ${required ? 'text-[#B85035]' : 'text-[#6E6A63]'}`}
        >
          {required ? '必填' : '選填'}
        </span>
      </div>
      {hint && <p className="text-xs text-[#6E6A63] leading-relaxed">{hint}</p>}
      {children}
      {error && <p className="text-xs text-[#B85035]">{error}</p>}
    </div>
  );
}
