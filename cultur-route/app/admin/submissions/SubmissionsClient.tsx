'use client'

import Image from 'next/image'
import { useState, useTransition, useEffect } from 'react'
import { rejectSubmission, getSubmissions } from './actions'
import { parseSubmissionComments } from '@/lib/eventUtils'
import { Loader2, CheckCircle, XCircle, Mail } from 'lucide-react'

type Submission = {
  id: string
  title: string
  raw_date: string | null
  start_date: string | null
  end_date: string | null
  location: string
  description: string
  image_url: string | null
  ticket_url: string | null
  comments: string | null
  created_at: string
  status: 'pending' | 'approved' | 'rejected'
}

type Filter = 'pending' | 'approved' | 'rejected' | 'all'

const FILTERS: { key: Filter; label: (n: number) => string; active: string; base: string }[] = [
  { key: 'pending',  label: n => `待處理 (${n})`, active: 'bg-indigo-600 text-white', base: 'bg-white text-indigo-600 border border-indigo-200' },
  { key: 'approved', label: () => '已核准',        active: 'bg-green-500 text-white',  base: 'bg-white text-green-600 border border-green-200' },
  { key: 'rejected', label: () => '已拒絕',        active: 'bg-red-400 text-white',    base: 'bg-white text-red-500 border border-red-200' },
  { key: 'all',      label: () => '全部',          active: 'bg-slate-700 text-white',  base: 'bg-white text-gray-500 border border-gray-200' },
]

export default function SubmissionsClient() {
  const [submissions, setSubmissions] = useState<Submission[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<Filter>('pending')
  const [loadingId, setLoadingId] = useState<string | null>(null)
  const [notifyOptOut, setNotifyOptOut] = useState<Record<string, boolean>>({})
  const [rejectingId, setRejectingId] = useState<string | null>(null)
  const [rejectNotes, setRejectNotes] = useState<Record<string, string>>({})
  const [emailStatus, setEmailStatus] = useState<Record<string, string>>({})
  const [isPending, startTransition] = useTransition()

  useEffect(() => {
    getSubmissions().then(({ data }) => {
      setSubmissions((data ?? []) as Submission[])
      setLoading(false)
    })
  }, [])

  const shouldSendEmail = (id: string, hasEmail: boolean) =>
    hasEmail && !notifyOptOut[id]

  const sendNotificationEmail = async (
    payload: { submission_id: string; type: 'approved' | 'rejected'; event_id?: string | null; note?: string },
  ) => {
    try {
      const res = await fetch('/api/submissions/notify-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok || data.error) {
        setEmailStatus(prev => ({
          ...prev,
          [payload.submission_id]: `⚠️ Email 寄送失敗：${data.error ?? '請檢查 Resend 設定'}`,
        }))
      } else if (data.skipped) {
        setEmailStatus(prev => ({ ...prev, [payload.submission_id]: '未寄信（無有效信箱）' }))
      } else {
        setEmailStatus(prev => ({ ...prev, [payload.submission_id]: '✉️ 已寄送 Email 通知投件者' }))
      }
    } catch {
      setEmailStatus(prev => ({ ...prev, [payload.submission_id]: '⚠️ Email 寄送失敗（網路錯誤）' }))
    }
  }

  const handleApprove = async (id: string, hasEmail: boolean) => {
    setLoadingId(id)
    try {
      const res = await fetch('/api/submissions/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ submission_id: id }),
      })
      const data = await res.json()
      if (!res.ok || data.error) {
        alert(`核准失敗：${data.error ?? '請稍後再試'}`)
      } else {
        setSubmissions(prev => prev.map(s => s.id === id ? { ...s, status: 'approved' } : s))
        if (shouldSendEmail(id, hasEmail)) {
          await sendNotificationEmail({
            submission_id: id,
            type: 'approved',
            event_id: data.event_id ?? null,
          })
        }
      }
    } catch {
      alert('網路錯誤，請重試')
    } finally {
      setLoadingId(null)
    }
  }

  const handleConfirmReject = (id: string, hasEmail: boolean) => {
    const note = (rejectNotes[id] ?? '').trim()
    startTransition(async () => {
      const res = await rejectSubmission(id)
      if (res.error) {
        alert(`退回失敗：${res.error}`)
      } else {
        setSubmissions(prev => prev.map(s => s.id === id ? { ...s, status: 'rejected' } : s))
        setRejectingId(null)
        if (shouldSendEmail(id, hasEmail)) {
          await sendNotificationEmail({
            submission_id: id,
            type: 'rejected',
            note,
          })
        }
      }
    })
  }

  const pendingCount = submissions.filter(s => s.status === 'pending').length
  const filtered = filter === 'all' ? submissions : submissions.filter(s => s.status === filter)

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16 text-gray-400 gap-2">
        <Loader2 size={16} className="animate-spin" /> 載入中...
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-bold text-gray-800">活動投稿審核</h2>
        <p className="text-xs text-gray-400 mt-0.5">
          待處理：{pendingCount} 件・共 {submissions.length} 件
        </p>
      </div>

      {/* Filter */}
      <div className="flex gap-2 flex-wrap">
        {FILTERS.map(({ key, label, active, base }) => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            className={`px-4 py-1.5 rounded-xl text-xs font-bold transition-colors ${filter === key ? active : base}`}
          >
            {label(pendingCount)}
          </button>
        ))}
      </div>

      {/* Cards */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-gray-400 border-2 border-dashed border-gray-200 rounded-2xl">
          <span className="text-4xl mb-3">📭</span>
          <p className="font-semibold text-sm">此分類沒有資料</p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map(item => {
            const parsed = parseSubmissionComments(item.comments)
            const hasEmail = Boolean(parsed.contactEmail)
            const checked = shouldSendEmail(item.id, hasEmail)
            const isRejectOpen = rejectingId === item.id

            return (
              <div key={item.id} className="bg-white rounded-2xl border shadow-sm flex flex-col overflow-hidden">
                <ImageCell src={item.image_url} alt={item.title} />

                <div className="p-4 flex flex-col gap-2 flex-1">
                  <h3 className="font-bold text-gray-900 text-base leading-snug">{item.title}</h3>
                  <div className="flex flex-wrap items-start gap-x-1 text-xs text-gray-500">
                    <span className="shrink-0">⏰</span>
                    <span className="break-words">{item.raw_date ?? '—'}</span>
                  </div>
                  {(item.start_date || item.end_date) && (
                    <div className="flex flex-wrap items-start gap-x-1 text-xs text-blue-500">
                      <span className="shrink-0">🗓</span>
                      <span className="break-words">
                        {item.start_date ?? '?'}{item.end_date && item.end_date !== item.start_date ? ` ～ ${item.end_date}` : ''}
                      </span>
                    </div>
                  )}
                  <p className="text-xs text-gray-500">📍 {item.location}</p>
                  <p className="text-sm text-gray-600 line-clamp-3 mt-1">{item.description}</p>
                  {item.ticket_url && (
                    <a href={item.ticket_url} target="_blank" rel="noopener noreferrer" className="text-xs text-teal-600 underline break-all">
                      🎟️ {item.ticket_url}
                    </a>
                  )}
                  {parsed.contactEmail && (
                    <div className="flex items-center gap-1.5 text-xs text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-lg mt-1 break-all">
                      <Mail size={12} className="shrink-0" />
                      <span>{parsed.contactEmail}</span>
                    </div>
                  )}
                  {parsed.creatorStory && (
                    <p className="text-xs text-gray-500 border-t border-gray-100 pt-2 mt-1">
                      <strong className="text-gray-700">這次是誰在做：</strong>{parsed.creatorStory}
                    </p>
                  )}
                  {parsed.communityNote && (
                    <p className="text-xs text-gray-500">
                      <strong className="text-gray-700">給同好的一句話：</strong>{parsed.communityNote}
                    </p>
                  )}
                  {parsed.comments && (
                    <p className="text-xs text-gray-400 italic border-t border-gray-100 pt-2 mt-1">💬 {parsed.comments}</p>
                  )}
                  <p className="text-[10px] text-gray-300 mt-auto pt-2" suppressHydrationWarning>
                    {new Date(item.created_at).toLocaleString('zh-TW')}
                  </p>
                </div>

                <div className="border-t p-3 space-y-2.5 bg-gray-50/60">
                  {item.status === 'approved' ? (
                    <div className="space-y-1">
                      <div className="w-full text-center text-sm font-semibold py-1.5 rounded-xl text-green-600 bg-green-50">
                        ✅ 已核准上架
                      </div>
                      {emailStatus[item.id] && (
                        <p className="text-xs text-center text-gray-500">{emailStatus[item.id]}</p>
                      )}
                    </div>
                  ) : item.status === 'rejected' ? (
                    <div className="space-y-1">
                      <div className="w-full text-center text-sm font-semibold py-1.5 rounded-xl text-red-500 bg-red-50">
                        ❌ 已退回／請補件
                      </div>
                      {emailStatus[item.id] && (
                        <p className="text-xs text-center text-gray-500">{emailStatus[item.id]}</p>
                      )}
                    </div>
                  ) : (
                    <>
                      <label className={`flex items-center gap-2 text-xs ${hasEmail ? 'text-gray-700 cursor-pointer' : 'text-gray-400 cursor-not-allowed'}`}>
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={!hasEmail}
                          onChange={e =>
                            setNotifyOptOut(prev => ({ ...prev, [item.id]: !e.target.checked }))
                          }
                          className="accent-indigo-600 w-4 h-4 rounded"
                        />
                        <span>
                          同時寄送 Email 通知投件者
                          {!hasEmail && '（未填聯絡信箱）'}
                        </span>
                      </label>

                      {isRejectOpen && (
                        <div className="space-y-2 pt-1">
                          <textarea
                            rows={2}
                            value={rejectNotes[item.id] ?? ''}
                            onChange={e =>
                              setRejectNotes(prev => ({ ...prev, [item.id]: e.target.value }))
                            }
                            placeholder="選填簡短備註或補件說明（例如：請補充活動確切時間或公開海報連結）"
                            className="w-full text-xs border border-red-200 rounded-xl p-2 bg-white text-gray-700 focus:outline-none focus:border-red-400"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleConfirmReject(item.id, hasEmail)}
                              disabled={isPending || loadingId === item.id}
                              className="flex-1 py-1.5 bg-red-500 text-white text-xs font-bold rounded-xl hover:bg-red-600 disabled:opacity-40"
                            >
                              {isPending ? '處理中…' : '確認退回'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setRejectingId(null)}
                              disabled={isPending}
                              className="px-3 py-1.5 bg-white border border-gray-200 text-gray-600 text-xs rounded-xl hover:bg-gray-100"
                            >
                              取消
                            </button>
                          </div>
                        </div>
                      )}

                      {!isRejectOpen && (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleApprove(item.id, hasEmail)}
                            disabled={loadingId === item.id || isPending}
                            className="flex-1 flex items-center justify-center gap-1.5 py-2 bg-green-500 text-white text-sm font-bold rounded-xl hover:bg-green-600 transition-colors disabled:opacity-40"
                          >
                            {loadingId === item.id ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle size={13} />}
                            核准上架
                          </button>
                          <button
                            type="button"
                            onClick={() => setRejectingId(item.id)}
                            disabled={isPending || loadingId === item.id}
                            className="flex-1 flex items-center justify-center gap-1.5 py-2 bg-red-100 text-red-600 text-sm font-bold rounded-xl hover:bg-red-200 transition-colors disabled:opacity-40"
                          >
                            <XCircle size={13} />
                            退回／請補件
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function ImageCell({ src, alt }: { src: string | null; alt: string }) {
  const [broken, setBroken] = useState(false)
  if (!src || broken) {
    return (
      <div className="h-40 bg-gray-100 flex items-center justify-center text-gray-300 text-3xl select-none">
        🖼️
      </div>
    )
  }
  return (
    <div className="relative h-40 bg-gray-100">
      <Image
        src={src}
        alt={alt}
        fill
        className="object-cover"
        onError={() => setBroken(true)}
        sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 33vw"
        unoptimized
      />
    </div>
  )
}
