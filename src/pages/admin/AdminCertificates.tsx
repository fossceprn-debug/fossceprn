import React, { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { Loader2, RefreshCw } from "lucide-react";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CertificateEditorPanel } from "@/components/execom/CertificateEditorPanel";
import { getAllEventsAdmin } from "@/lib/adminService";
import type { EventItem } from "@/types";

export const AdminCertificates: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialEventId = searchParams.get("event") || "";

  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedEventId, setSelectedEventId] = useState(initialEventId);

  const loadEvents = async () => {
    setLoading(true);
    try {
      const list = await getAllEventsAdmin("", "all");
      const sorted = [...list].sort(
        (a, b) => new Date(b.start_date).getTime() - new Date(a.start_date).getTime()
      );
      setEvents(sorted);
      if (sorted.length > 0) {
        const matched = sorted.find(
          (e) => e.id === initialEventId || e.slug === initialEventId
        );
        if (matched) {
          setSelectedEventId(matched.id);
        } else {
          setSelectedEventId((prev) => (prev && sorted.some((e) => e.id === prev) ? prev : sorted[0].id));
        }
      }
    } catch (err) {
      console.error("Failed to load events for Certificate Studio:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEvents();
  }, []);

  const handleSelectEventId = (eventId: string) => {
    setSelectedEventId(eventId);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (eventId) next.set("event", eventId);
      else next.delete("event");
      return next;
    });
  };

  return (
    <AdminLayout
      title="Certificate Studio"
      subtitle="Customize event certificate colors, preview live A4 PDF/PNG layouts, and push approved certificates to Public View."
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={loadEvents}
          disabled={loading}
          className="h-9 gap-1.5 text-xs font-semibold"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh Events</span>
        </Button>
      }
    >
      {loading ? (
        <Card className="p-14 border border-slate-200 bg-white rounded-2xl text-center space-y-2">
          <Loader2 className="w-7 h-7 animate-spin mx-auto text-emerald-600" />
          <p className="text-xs text-slate-500">Loading events for Certificate Studio...</p>
        </Card>
      ) : (
        <CertificateEditorPanel
          events={events}
          selectedEventId={selectedEventId}
          onSelectEventId={handleSelectEventId}
          releaseMode="admin"
          onEventUpdated={(updated) =>
            setEvents((prev) => prev.map((e) => (e.id === updated.id ? updated : e)))
          }
        />
      )}
    </AdminLayout>
  );
};

export default AdminCertificates;

