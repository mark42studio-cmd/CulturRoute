"use client";
import dynamic from 'next/dynamic';

const PWAInstallModal = dynamic(() => import('./PWAInstallModal'), { ssr: false });
const TourGuide = dynamic(() => import('./TourGuide'), { ssr: false });

export default function ClientUIWrapper() {
  return (
    <>
      <PWAInstallModal />
      <TourGuide />
    </>
  );
}
