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
    contact_email: '',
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
    if (form.contact_email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.contact_email.trim()))
      e.contact_email = '請輸入正確的 Email 格式';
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
      contactEmail: form.contact_email,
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
      <div className="py-12 text-center border-t border-[#D8D3C8]">
        <h2 className="font-serif text-2xl font-bold text-[#161614] mb-3">投稿已送出</h2>
        <p className="text-[#5A5852] text-[15px] leading-relaxed mb-8">
          經確認後就會免費刊登。有任何問題，歡迎來信：{' '}
          <a
            href="mailto:mark42studio@gmail.com"
            className="text-[#1E4D5C] border-b border-[#1E4D5C] pb-0.5 break-all"
          >
            mark42studio@gmail.com
          </a>
        </p>
        <button
          type="button"
          onClick={onSuccess}
          className="cr-stamp-btn"
        >
          {successButtonLabel}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-7">
      {errors._global && (
        <div className="border border-[#C84B31] text-[#C84B31] px-4 py-3 text-sm">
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
                className="accent-[#1E4D5C] w-4 h-4"
              />
              {opt.label}
            </label>
          ))}
        </div>
        {form.time_type === '單日活動' && (
          <p className="text-xs text-[#C84B31] mt-1">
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

      <Field label="購票連結" error={errors.ticket_url} hint="選填，需為 https:// 開頭，若無售票頁面可略過">
        <input
          name="ticket_url"
          value={form.ticket_url}
          onChange={handleChange}
          placeholder="https://kktix.com/events/..."
          className={inputClass(errors.ticket_url)}
        />
      </Field>

      <Field
        label="聯絡信箱（Email）"
        error={errors.contact_email}
        hint="僅供審核上架通知使用，不會公開顯示"
      >
        <input
          type="email"
          name="contact_email"
          value={form.contact_email}
          onChange={handleChange}
          placeholder="you@example.com"
          className={inputClass(errors.contact_email)}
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

      <p className="text-sm text-[#5A5852] pt-2">送出後經確認即刊登，免費。</p>

      <div className="flex gap-4">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 min-h-[44px] py-3 border border-[#D8D3C8] text-sm text-[#5A5852] hover:text-[#161614] transition-colors"
          >
            取消
          </button>
        )}
        <button
          type="submit"
          disabled={loading}
          className={onCancel ? 'cr-stamp-btn flex-1' : 'cr-stamp-btn w-full sm:w-auto sm:min-w-[200px]'}
        >
          {loading ? '送出中…' : '送出投稿'}
        </button>
      </div>
    </form>
  );
}

function inputClass(error?: string) {
  return [
    'w-full border-b bg-transparent px-0 py-2.5 text-[#161614] text-[15px] placeholder:text-[#5A5852]/55 outline-none transition-colors rounded-none',
    error ? 'border-[#C84B31]' : 'border-[#D8D3C8] focus:border-[#1E4D5C]',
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
        <label className="block text-[15px] font-medium text-[#161614]">
          {label}
        </label>
        <span
          className={`text-[11px] ${required ? 'text-[#C84B31]' : 'text-[#5A5852]'}`}
        >
          {required ? '必填' : '選填'}
        </span>
      </div>
      {hint && <p className="text-xs text-[#5A5852] leading-relaxed">{hint}</p>}
      {children}
      {error && <p className="text-xs text-[#C84B31]">{error}</p>}
    </div>
  );
}
