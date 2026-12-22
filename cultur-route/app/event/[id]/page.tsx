import { notFound } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import { EditorialEventDetail } from '@/components/EditorialEventDetail';
import {
  formatDateMono,
  getEventDateStatus,
  isValidPosterUrl,
} from '@/lib/eventUtils';

export const dynamic = 'force-dynamic';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
);

interface EventPageProps {
  params: Promise<{ id: string }>;
}

export default async function EventDetailPage({ params }: EventPageProps) {
  const { id } = await params;

  const { data: event, error } = await supabase
    .from('events')
    .select('*')
    .eq('id', id)
    .eq('is_published', true)
    .single();

  if (error || !event) {
    notFound();
  }

  const todayStr = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' });
  const ds = getEventDateStatus(event, todayStr);
  const dateRange = ds.isInvalid
    ? '日期待確認'
    : ds.endDate && ds.endDate !== ds.startDate
      ? `${formatDateMono(ds.startDate)} – ${formatDateMono(ds.endDate)}`
      : formatDateMono(ds.startDate);

  const rawImg = event.image_captured || event.engagement_metrics?.image_captured;
  const imageUrl = isValidPosterUrl(rawImg) && rawImg ? encodeURI(rawImg) : null;
  const shortTitle = (event.title.replace(/【[^】]*】/g, '').trim() || event.title).slice(0, 14);
  const mapUrl =
    typeof event.latitude === 'number' && typeof event.longitude === 'number'
      ? `https://www.google.com/maps/search/?api=1&query=${event.latitude},${event.longitude}`
      : event.venue_name
        ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`台東 ${event.venue_name}`)}`
        : undefined;

  const isArchived = Boolean(!ds.isInvalid && ds.endDate && ds.endDate < todayStr);

  return (
    <EditorialEventDetail
      event={{
        no: '01',
        title: event.title,
        shortTitle,
        region: event.region || '臺東',
        kind: event.category || '藝文活動',
        feeLabel: event.is_free === true ? '免費參加' : event.is_free === false ? '售票／付費' : undefined,
        dateRange,
        venue: event.venue_name || '臺東',
        address: event.address || undefined,
        description: event.long_description || event.description || '目前暫無詳細介紹。',
        officialUrl: event.ticket_url?.startsWith('http')
          ? event.ticket_url
          : event.source_url || undefined,
        mapUrl,
        imageUrl,
        creatorStory: event.creator_story || event.engagement_metrics?.creator_story || undefined,
        communityNote: event.community_note || event.engagement_metrics?.community_note || undefined,
        isArchived,
      }}
    />
  );
}
