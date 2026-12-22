import { redirect } from 'next/navigation';

export default async function EventsRedirectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/event/${id}`);
}
