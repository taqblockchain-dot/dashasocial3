import React, { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { StudioLayout } from './layouts/StudioLayout';
import { apiFetch } from './services/api';
import { GeoLocation } from './types/studio';
import { LoginPage } from './pages/LoginPage';
import { OverviewPage } from './pages/OverviewPage';
import { PanchangPage } from './pages/PanchangPage';
import { RashifalPage } from './pages/RashifalPage';
import { NumerologyPage } from './pages/NumerologyPage';
import { ScriptStudioPage } from './pages/ScriptStudioPage';
import { VideoStudioPage } from './pages/VideoStudioPage';
import { VoiceStudioPage } from './pages/VoiceStudioPage';
import { CreativeStudioPage } from './pages/CreativeStudioPage';
import { CarouselStudioPage } from './pages/CarouselStudioPage';
import { CalendarPage } from './pages/CalendarPage';
import { PhraseBankPage } from './pages/PhraseBankPage';
import { SettingsPage } from './pages/SettingsPage';
import { SocialAutomationPage } from './pages/SocialAutomationPage';
import { TestLabPage } from './pages/TestLabPage';
import { DataBankPage } from './pages/DataBankPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: 1,
    },
  },
});

function getDefaultIndiaDate(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const d = parts.find((p) => p.type === 'day')?.value;
  return `${y}-${m}-${d}`;
}

const StudioShell: React.FC = () => {
  const { user, loading } = useAuth();
  const [selectedDate, setSelectedDate] = useState<string>(getDefaultIndiaDate);
  const [selectedLocationId, setSelectedLocationId] = useState<string>('ludhiana-in');

  const { data: locData } = useQuery({
    queryKey: ['locations'],
    enabled: Boolean(user),
    queryFn: () => apiFetch<{ locations: GeoLocation[] }>('/locations'),
  });

  useEffect(() => {
    if (locData?.locations?.length) {
      const def = locData.locations.find((l) => l.is_default === 1) || locData.locations[0];
      if (def && !locData.locations.some((l) => l.id === selectedLocationId)) {
        setSelectedLocationId(def.id);
      }
    }
  }, [locData, selectedLocationId]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4EFE4] text-sm text-[#9A7225]">
        Initializing Dashamarg Studio...
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  return (
    <StudioLayout
      selectedDate={selectedDate}
      onDateChange={setSelectedDate}
      selectedLocationId={selectedLocationId}
      onLocationChange={setSelectedLocationId}
      locations={locData?.locations || []}
    >
      <Routes>
        <Route path="/" element={<OverviewPage selectedDate={selectedDate} selectedLocationId={selectedLocationId} />} />
        <Route path="/panchang" element={<PanchangPage selectedDate={selectedDate} selectedLocationId={selectedLocationId} />} />
        <Route path="/rashifal" element={<RashifalPage selectedDate={selectedDate} selectedLocationId={selectedLocationId} />} />
        <Route path="/numerology" element={<NumerologyPage selectedDate={selectedDate} selectedLocationId={selectedLocationId} />} />
        <Route path="/scripts" element={<ScriptStudioPage selectedDate={selectedDate} selectedLocationId={selectedLocationId} />} />
        <Route path="/design-studio" element={<Navigate to="/videos" replace />} />
        <Route path="/videos" element={<VideoStudioPage selectedDate={selectedDate} selectedLocationId={selectedLocationId} />} />
        <Route path="/carousel-studio" element={<CarouselStudioPage selectedDate={selectedDate} selectedLocationId={selectedLocationId} />} />
        <Route path="/social" element={<SocialAutomationPage />} />
        <Route path="/voice" element={<VoiceStudioPage />} />
        <Route path="/creatives" element={<CreativeStudioPage selectedDate={selectedDate} selectedLocationId={selectedLocationId} />} />
        <Route path="/data-bank" element={<DataBankPage />} />
        <Route path="/test-lab" element={<TestLabPage />} />
        <Route path="/calendar" element={<CalendarPage onSelectDate={setSelectedDate} selectedLocationId={selectedLocationId} />} />
        <Route path="/phrases" element={<PhraseBankPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </StudioLayout>
  );
};

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <StudioShell />
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
